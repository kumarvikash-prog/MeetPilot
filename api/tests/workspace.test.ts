import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/index.js';
import { db, users, workspaces, workspaceMemberships, workspaceInvitations } from '../src/db/index.js';
import { JwtService } from '../src/services/jwt.service.js';
import { PasswordService } from '../src/services/password.service.js';
import { InvitationService } from '../src/services/invitation.service.js';
import { eq, inArray, like } from 'drizzle-orm';

describe('Workspace Backend & Tenant Authorization (Step 2, Order 3)', () => {
  const testRunId = `test-ws-${Date.now()}`;
  let userA: { id: string; email: string; token: string }; // Owner
  let userB: { id: string; email: string; token: string }; // Member / Invitee
  let userC: { id: string; email: string; token: string }; // Outsider (non-member)

  const createdWorkspaceIds: string[] = [];

  beforeAll(async () => {
    const passwordHash = await PasswordService.hash('SecurePassword123!');

    // Create 3 isolated test users
    const [uA] = await db
      .insert(users)
      .values({
        email: `${testRunId}-owner@example.com`,
        displayName: 'Owner User',
        passwordHash,
      })
      .returning();

    const [uB] = await db
      .insert(users)
      .values({
        email: `${testRunId}-member@example.com`,
        displayName: 'Member User',
        passwordHash,
      })
      .returning();

    const [uC] = await db
      .insert(users)
      .values({
        email: `${testRunId}-outsider@example.com`,
        displayName: 'Outsider User',
        passwordHash,
      })
      .returning();

    userA = {
      id: uA.id,
      email: uA.email,
      token: await JwtService.signAccessToken(uA.id),
    };

    userB = {
      id: uB.id,
      email: uB.email,
      token: await JwtService.signAccessToken(uB.id),
    };

    userC = {
      id: uC.id,
      email: uC.email,
      token: await JwtService.signAccessToken(uC.id),
    };
  });

  afterAll(async () => {
    // Delete created workspaces first (cascades to workspace_invitations and memberships)
    if (createdWorkspaceIds.length > 0) {
      await db.delete(workspaces).where(inArray(workspaces.id, createdWorkspaceIds));
    }
    await db.delete(users).where(like(users.email, `${testRunId}%`));
  });

  describe('POST /api/v1/workspaces (Workspace Creation)', () => {
    it('creates a workspace and automatically assigns the creator as owner', async () => {
      const res = await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Acme Engineering' });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('workspace');
      expect(res.body.workspace.name).toBe('Acme Engineering');
      expect(res.body.workspace.role).toBe('owner');

      const workspaceId = res.body.workspace.id;
      createdWorkspaceIds.push(workspaceId);

      // Verify in DB that exactly one membership was created with role 'owner'
      const memberships = await db
        .select()
        .from(workspaceMemberships)
        .where(eq(workspaceMemberships.workspaceId, workspaceId));

      expect(memberships).toHaveLength(1);
      expect(memberships[0].userId).toBe(userA.id);
      expect(memberships[0].role).toBe('owner');
    });

    it('rejects unauthenticated workspace creation with 401 UNAUTHENTICATED', async () => {
      const res = await request(app)
        .post('/api/v1/workspaces')
        .send({ name: 'Secret Workspace' });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects empty workspace name with 400 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: '   ' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Workspace Listing & Access', () => {
    let workspaceId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Alpha Project' });

      workspaceId = res.body.workspace.id;
      createdWorkspaceIds.push(workspaceId);

      // Add userB as a member to this workspace
      await db.insert(workspaceMemberships).values({
        workspaceId,
        userId: userB.id,
        role: 'member',
      });
    });

    it('lists only workspaces the user belongs to', async () => {
      const resA = await request(app)
        .get('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(resA.status).toBe(200);
      const wsA = resA.body.workspaces.find((w: { id: string }) => w.id === workspaceId);
      expect(wsA).toBeDefined();
      expect(wsA.role).toBe('owner');

      const resB = await request(app)
        .get('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userB.token}`);

      expect(resB.status).toBe(200);
      const wsB = resB.body.workspaces.find((w: { id: string }) => w.id === workspaceId);
      expect(wsB).toBeDefined();
      expect(wsB.role).toBe('member');

      const resC = await request(app)
        .get('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userC.token}`);

      expect(resC.status).toBe(200);
      const wsC = resC.body.workspaces.find((w: { id: string }) => w.id === workspaceId);
      expect(wsC).toBeUndefined(); // Outsider sees none
    });

    it('allows a member to retrieve workspace details', async () => {
      const res = await request(app)
        .get(`/api/v1/workspaces/${workspaceId}`)
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(200);
      expect(res.body.workspace.id).toBe(workspaceId);
      expect(res.body.workspace.name).toBe('Alpha Project');
      expect(res.body.workspace.role).toBe('member');
    });

    it('returns 404 NOT_FOUND when a non-member accesses a workspace (no existence leakage)', async () => {
      const res = await request(app)
        .get(`/api/v1/workspaces/${workspaceId}`)
        .set('Authorization', `Bearer ${userC.token}`);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('allows the owner to rename the workspace', async () => {
      const res = await request(app)
        .patch(`/api/v1/workspaces/${workspaceId}`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Alpha Project Renamed' });

      expect(res.status).toBe(200);
      expect(res.body.workspace.name).toBe('Alpha Project Renamed');
    });

    it('rejects a regular member from renaming the workspace with 403 FORBIDDEN', async () => {
      const res = await request(app)
        .patch(`/api/v1/workspaces/${workspaceId}`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ name: 'Member Hijack Attempt' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 404 when a non-member attempts to rename a workspace', async () => {
      const res = await request(app)
        .patch(`/api/v1/workspaces/${workspaceId}`)
        .set('Authorization', `Bearer ${userC.token}`)
        .send({ name: 'Outsider Attempt' });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('allows members to view the read-only workspace member list without leaking passwords', async () => {
      const res = await request(app)
        .get(`/api/v1/workspaces/${workspaceId}/members`)
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(200);
      expect(res.body.members).toHaveLength(2);

      const ownerMember = res.body.members.find((m: { id: string }) => m.id === userA.id);
      expect(ownerMember).toBeDefined();
      expect(ownerMember.role).toBe('owner');
      expect(ownerMember.email).toBe(userA.email);
      expect(ownerMember).not.toHaveProperty('passwordHash');
      expect(ownerMember).not.toHaveProperty('password');
    });
  });

  describe('Invitation System (Decision D6)', () => {
    let workspaceId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Beta Launch' });

      workspaceId = res.body.workspace.id;
      createdWorkspaceIds.push(workspaceId);
    });

    it('allows owner to create an invitation and stores only the SHA-256 hash in DB', async () => {
      const res = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('invitation');
      expect(res.body.invitation).toHaveProperty('invitationUrl');
      expect(res.body.invitation).toHaveProperty('expiresAt');

      const url: string = res.body.invitation.invitationUrl;
      const rawToken = url.split('/invite/')[1];
      expect(rawToken).toBeDefined();
      expect(rawToken.length).toBe(64); // 32 bytes hex

      // Check DB: verify plaintext token is NOT in database, only hash
      const tokenHash = InvitationService.hashToken(rawToken);
      const [dbRow] = await db
        .select()
        .from(workspaceInvitations)
        .where(eq(workspaceInvitations.tokenHash, tokenHash));

      expect(dbRow).toBeDefined();
      expect(dbRow.tokenHash).toBe(tokenHash);
      expect(dbRow.tokenHash).not.toBe(rawToken);

      // Verify 48-hour expiration window (~48 hours from now)
      const diffHours = (new Date(dbRow.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60);
      expect(diffHours).toBeGreaterThan(47.9);
      expect(diffHours).toBeLessThan(48.1);
    });

    it('rejects regular members from creating invitations with 403 FORBIDDEN', async () => {
      // Add userB as member
      await db.insert(workspaceMemberships).values({
        workspaceId,
        userId: userB.id,
        role: 'member',
      });

      const res = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('allows owner to list invitations without exposing tokens or hashes', async () => {
      const res = await request(app)
        .get(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(200);
      expect(res.body.invitations).toBeInstanceOf(Array);
      expect(res.body.invitations.length).toBeGreaterThanOrEqual(1);

      const inv = res.body.invitations[0];
      expect(inv).toHaveProperty('id');
      expect(inv).toHaveProperty('expiresAt');
      expect(inv).toHaveProperty('isAccepted');
      expect(inv).not.toHaveProperty('token');
      expect(inv).not.toHaveProperty('tokenHash');
    });

    it('allows owner to revoke an invitation and blocks subsequent acceptance', async () => {
      // Create invitation
      const createRes = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${userA.token}`);

      const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];
      const invId = createRes.body.invitation.id;

      // Revoke it
      const revokeRes = await request(app)
        .delete(`/api/v1/workspaces/${workspaceId}/invitations/${invId}`)
        .set('Authorization', `Bearer ${userA.token}`);

      expect(revokeRes.status).toBe(200);
      expect(revokeRes.body.status).toBe('ok');

      // Attempt to accept revoked invitation
      const acceptRes = await request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', `Bearer ${userC.token}`)
        .send({ token: rawToken });

      expect(acceptRes.status).toBe(400);
      expect(acceptRes.body.error.message).toMatch(/revoked/i);
    });

    it('rejects regular members from revoking invitations with 403 FORBIDDEN', async () => {
      const createRes = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${userA.token}`);

      const invId = createRes.body.invitation.id;

      const res = await request(app)
        .delete(`/api/v1/workspaces/${workspaceId}/invitations/${invId}`)
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('allows authenticated user to accept a valid invitation and become a member', async () => {
      const createRes = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${userA.token}`);

      const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];

      // User C accepts the invitation
      const acceptRes = await request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', `Bearer ${userC.token}`)
        .send({ token: rawToken });

      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.workspace.id).toBe(workspaceId);
      expect(acceptRes.body.workspace.role).toBe('member');

      // Verify User C is now recognized as a member
      const memberCheck = await request(app)
        .get(`/api/v1/workspaces/${workspaceId}`)
        .set('Authorization', `Bearer ${userC.token}`);

      expect(memberCheck.status).toBe(200);
      expect(memberCheck.body.workspace.role).toBe('member');
    });

    it('rejects reuse of an already accepted invitation (single-use enforcement)', async () => {
      const createRes = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${userA.token}`);

      const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];

      // User C accepts first
      const firstAccept = await request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', `Bearer ${userC.token}`)
        .send({ token: rawToken });

      expect(firstAccept.status).toBe(200);

      // Second attempt to accept same token
      const secondAccept = await request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ token: rawToken });

      expect(secondAccept.status).toBe(400);
      expect(secondAccept.body.error.message).toMatch(/already been accepted/i);
    });

    it('rejects expired invitations', async () => {
      const rawToken = `expired-${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
      const tokenHash = InvitationService.hashToken(rawToken);

      // Insert an expired invitation directly in DB
      await db.insert(workspaceInvitations).values({
        workspaceId,
        tokenHash,
        invitedByUserId: userA.id,
        expiresAt: new Date(Date.now() - 1000 * 60 * 60), // Expired 1 hour ago
      });

      const res = await request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', `Bearer ${userC.token}`)
        .send({ token: rawToken });

      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/expired/i);
    });

    it('rejects unauthenticated invitation acceptance with 401 UNAUTHENTICATED', async () => {
      const res = await request(app)
        .post('/api/v1/invitations/accept')
        .send({ token: 'some-token' });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('guarantees concurrency safety: only one of two simultaneous requests consumes the invitation', async () => {
      const createRes = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set('Authorization', `Bearer ${userA.token}`);

      const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];

      // Dispatch 2 concurrent accept requests simultaneously
      const [res1, res2] = await Promise.all([
        request(app)
          .post('/api/v1/invitations/accept')
          .set('Authorization', `Bearer ${userB.token}`)
          .send({ token: rawToken }),
        request(app)
          .post('/api/v1/invitations/accept')
          .set('Authorization', `Bearer ${userC.token}`)
          .send({ token: rawToken }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      // Exactly one must succeed (200) and the other must fail (400)
      expect(statuses).toEqual([200, 400]);
    });
  });
});
