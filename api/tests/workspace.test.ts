import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/index.js';
import { db, users, workspaces, workspaceMemberships, workspaceInvitations } from '../src/db/index.js';
import { JwtService } from '../src/services/jwt.service.js';
import { PasswordService } from '../src/services/password.service.js';
import { eq, inArray, like } from 'drizzle-orm';

describe('Team Backend & Tenant Authorization (Step 2R, Phase 1 & 2)', () => {
  const testRunId = `test-team-${Date.now()}`;
  let userA: { id: string; email: string; token: string }; // Team 1 Owner
  let userB: { id: string; email: string; token: string }; // Team 1 Member
  let userC: { id: string; email: string; token: string }; // User without a team
  let userD: { id: string; email: string; token: string }; // Team 2 Owner (Isolated team)

  const createdWorkspaceIds: string[] = [];

  beforeAll(async () => {
    const passwordHash = await PasswordService.hash('SecurePassword123!');

    // Create 4 isolated test users
    const [uA, uB, uC, uD] = await db
      .insert(users)
      .values([
        {
          email: `${testRunId}-ownerA@example.com`,
          displayName: 'Owner User A',
          passwordHash,
        },
        {
          email: `${testRunId}-memberB@example.com`,
          displayName: 'Member User B',
          passwordHash,
        },
        {
          email: `${testRunId}-noteamC@example.com`,
          displayName: 'No Team User C',
          passwordHash,
        },
        {
          email: `${testRunId}-ownerD@example.com`,
          displayName: 'Owner User D',
          passwordHash,
        },
      ])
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

    userD = {
      id: uD.id,
      email: uD.email,
      token: await JwtService.signAccessToken(uD.id),
    };
  });

  afterAll(async () => {
    if (createdWorkspaceIds.length > 0) {
      await db.delete(workspaces).where(inArray(workspaces.id, createdWorkspaceIds));
    }
    await db.delete(users).where(like(users.email, `${testRunId}%`));
  });

  describe('1. Access Control: User without a team (requireTeam 403 NO_TEAM)', () => {
    it('returns 403 NO_TEAM when user without team accesses GET /api/v1/team', async () => {
      const res = await request(app)
        .get('/api/v1/team')
        .set('Authorization', `Bearer ${userC.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('NO_TEAM');
    });

    it('returns 403 NO_TEAM when user without team accesses PATCH /api/v1/team', async () => {
      const res = await request(app)
        .patch('/api/v1/team')
        .set('Authorization', `Bearer ${userC.token}`)
        .send({ name: 'Hacker Team' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('NO_TEAM');
    });

    it('returns 403 NO_TEAM when user without team accesses GET /api/v1/team/members', async () => {
      const res = await request(app)
        .get('/api/v1/team/members')
        .set('Authorization', `Bearer ${userC.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('NO_TEAM');
    });

    it('returns 403 NO_TEAM when user without team accesses GET /api/v1/team/invitations', async () => {
      const res = await request(app)
        .get('/api/v1/team/invitations')
        .set('Authorization', `Bearer ${userC.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('NO_TEAM');
    });

    it('returns 403 NO_TEAM when user without team accesses POST /api/v1/team/invitations', async () => {
      const res = await request(app)
        .post('/api/v1/team/invitations')
        .set('Authorization', `Bearer ${userC.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('NO_TEAM');
    });
  });

  describe('2. Team Creation: POST /api/v1/team', () => {
    it('rejects unauthenticated team creation with 401 UNAUTHENTICATED', async () => {
      const res = await request(app)
        .post('/api/v1/team')
        .send({ name: 'Unauthenticated Team' });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects empty team name with 400 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/v1/team')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: '   ' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('creates a team and assigns creator as Owner in one transaction', async () => {
      const res = await request(app)
        .post('/api/v1/team')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Acme Product Team' });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('team');
      expect(res.body.team.name).toBe('Acme Product Team');
      expect(res.body.team.role).toBe('owner');

      const teamId = res.body.team.id;
      createdWorkspaceIds.push(teamId);

      // Verify in DB that exactly one membership exists for userA with role 'owner'
      const memberships = await db
        .select()
        .from(workspaceMemberships)
        .where(eq(workspaceMemberships.workspaceId, teamId));

      expect(memberships).toHaveLength(1);
      expect(memberships[0].userId).toBe(userA.id);
      expect(memberships[0].role).toBe('owner');
    });

    it('rejects a second team creation for the same user with 409 ALREADY_IN_TEAM', async () => {
      const res = await request(app)
        .post('/api/v1/team')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Second Team Not Allowed' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ALREADY_IN_TEAM');
    });
  });

  describe('3. Team Retrieval & Operations', () => {
    let teamId: string;

    beforeAll(async () => {
      // Create team for userD to test cross-team isolation
      const resD = await request(app)
        .post('/api/v1/team')
        .set('Authorization', `Bearer ${userD.token}`)
        .send({ name: 'Delta Isolated Team' });

      createdWorkspaceIds.push(resD.body.team.id);

      // Add userB to userA's team as a member
      const [userATeam] = await db
        .select({ workspaceId: workspaceMemberships.workspaceId })
        .from(workspaceMemberships)
        .where(eq(workspaceMemberships.userId, userA.id))
        .limit(1);

      teamId = userATeam.workspaceId;

      await db.insert(workspaceMemberships).values({
        workspaceId: teamId,
        userId: userB.id,
        role: 'member',
      });
    });

    it('GET /api/v1/team returns the authenticated user team and role', async () => {
      const resA = await request(app)
        .get('/api/v1/team')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(resA.status).toBe(200);
      expect(resA.body.team.id).toBe(teamId);
      expect(resA.body.team.name).toBe('Acme Product Team');
      expect(resA.body.team.role).toBe('owner');

      const resB = await request(app)
        .get('/api/v1/team')
        .set('Authorization', `Bearer ${userB.token}`);

      expect(resB.status).toBe(200);
      expect(resB.body.team.id).toBe(teamId);
      expect(resB.body.team.role).toBe('member');
    });

    it('PATCH /api/v1/team allows the Owner to rename the team', async () => {
      const res = await request(app)
        .patch('/api/v1/team')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Acme Product Team Renamed' });

      expect(res.status).toBe(200);
      expect(res.body.team.name).toBe('Acme Product Team Renamed');

      // Verify with GET
      const getRes = await request(app)
        .get('/api/v1/team')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(getRes.body.team.name).toBe('Acme Product Team Renamed');
    });

    it('PATCH /api/v1/team rejects regular Member rename with 403 FORBIDDEN', async () => {
      const res = await request(app)
        .patch('/api/v1/team')
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ name: 'Member Hijack Attempt' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('GET /api/v1/team/members returns team members without leaking passwords', async () => {
      const res = await request(app)
        .get('/api/v1/team/members')
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(200);
      expect(res.body.members).toHaveLength(2);

      const ownerMember = res.body.members.find((m: { id: string }) => m.id === userA.id);
      expect(ownerMember).toBeDefined();
      expect(ownerMember.role).toBe('owner');
      expect(ownerMember.email).toBe(userA.email);
      expect(ownerMember).not.toHaveProperty('passwordHash');
      expect(ownerMember).not.toHaveProperty('password');

      const regMember = res.body.members.find((m: { id: string }) => m.id === userB.id);
      expect(regMember).toBeDefined();
      expect(regMember.role).toBe('member');
    });

    it('GET /api/v1/team/members isolates teams (userD only sees their team members)', async () => {
      const res = await request(app)
        .get('/api/v1/team/members')
        .set('Authorization', `Bearer ${userD.token}`);

      expect(res.status).toBe(200);
      expect(res.body.members).toHaveLength(1);
      expect(res.body.members[0].id).toBe(userD.id);
    });
  });

  describe('4. Invitations under /api/v1/team/invitations', () => {
    let createdInvitationId: string;
    let inviteToken: string;

    it('Owner can create an invitation via POST /api/v1/team/invitations', async () => {
      const res = await request(app)
        .post('/api/v1/team/invitations')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('invitation');
      expect(res.body.invitation).toHaveProperty('id');
      expect(res.body.invitation).toHaveProperty('invitationUrl');
      expect(res.body.invitation).toHaveProperty('expiresAt');

      createdInvitationId = res.body.invitation.id;
      // Extract raw token from URL
      const parts = res.body.invitation.invitationUrl.split('/invite/');
      inviteToken = parts[1];
      expect(inviteToken).toBeDefined();
    });

    it('Member cannot create an invitation (403 FORBIDDEN)', async () => {
      const res = await request(app)
        .post('/api/v1/team/invitations')
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('Owner can list invitations via GET /api/v1/team/invitations', async () => {
      const res = await request(app)
        .get('/api/v1/team/invitations')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('invitations');
      const found = res.body.invitations.find((i: { id: string }) => i.id === createdInvitationId);
      expect(found).toBeDefined();
      expect(found).not.toHaveProperty('tokenHash');
    });

    it('Member cannot list invitations (403 FORBIDDEN)', async () => {
      const res = await request(app)
        .get('/api/v1/team/invitations')
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('Accepting an invitation when already in a team returns 409 ALREADY_IN_TEAM', async () => {
      const res = await request(app)
        .post(`/api/v1/team/invitations/${inviteToken}/accept`)
        .set('Authorization', `Bearer ${userD.token}`); // userD is in team D

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ALREADY_IN_TEAM');
    });

    it('Accepting an invitation when user has no team succeeds', async () => {
      const res = await request(app)
        .post(`/api/v1/team/invitations/${inviteToken}/accept`)
        .set('Authorization', `Bearer ${userC.token}`); // userC has no team

      expect(res.status).toBe(200);
      expect(res.body.team.role).toBe('member');

      // Verify userC now has membership
      const getRes = await request(app)
        .get('/api/v1/team')
        .set('Authorization', `Bearer ${userC.token}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.team.role).toBe('member');
    });

    it('Owner can revoke an invitation via DELETE /api/v1/team/invitations/:id', async () => {
      // Create a fresh invite to revoke
      const createRes = await request(app)
        .post('/api/v1/team/invitations')
        .set('Authorization', `Bearer ${userA.token}`);

      const invId = createRes.body.invitation.id;

      const delRes = await request(app)
        .delete(`/api/v1/team/invitations/${invId}`)
        .set('Authorization', `Bearer ${userA.token}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.status).toBe('ok');
    });

    it('Member cannot revoke an invitation (403 FORBIDDEN)', async () => {
      const res = await request(app)
        .delete(`/api/v1/team/invitations/${createdInvitationId}`)
        .set('Authorization', `Bearer ${userB.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('5. Profile Integration: GET /api/v1/auth/me returns { user, team, role }', () => {
    it('returns team and role for user belonging to a team', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('user');
      expect(res.body).toHaveProperty('team');
      expect(res.body).toHaveProperty('role');

      expect(res.body.user.id).toBe(userA.id);
      expect(res.body.team.name).toBe('Acme Product Team Renamed');
      expect(res.body.role).toBe('owner');
    });

    it('returns null team and null role for user without a team', async () => {
      // Create a new user without a team
      const passwordHash = await PasswordService.hash('SecurePassword123!');
      const [freshUser] = await db
        .insert(users)
        .values({
          email: `${testRunId}-standalone@example.com`,
          displayName: 'Standalone User',
          passwordHash,
        })
        .returning();

      const token = await JwtService.signAccessToken(freshUser.id);

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe(freshUser.id);
      expect(res.body.team).toBeNull();
      expect(res.body.role).toBeNull();
    });
  });

  describe('6. Legacy Workspace Routes Are Removed', () => {
    it('GET /api/v1/workspaces returns 404', async () => {
      const res = await request(app)
        .get('/api/v1/workspaces')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(404);
    });

    it('GET /api/v1/workspaces/:workspaceId returns 404', async () => {
      const res = await request(app)
        .get('/api/v1/workspaces/11111111-1111-1111-1111-111111111111')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(404);
    });

    it('PATCH /api/v1/workspaces/:workspaceId returns 404', async () => {
      const res = await request(app)
        .patch('/api/v1/workspaces/11111111-1111-1111-1111-111111111111')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Hacked' });

      expect(res.status).toBe(404);
    });
  });
});
