import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import app from '../src/index.js';
import { db, users, workspaces, workspaceMemberships, workspaceInvitations } from '../src/db/index.js';
import { JwtService } from '../src/services/jwt.service.js';
import { PasswordService } from '../src/services/password.service.js';
import { InvitationService } from '../src/services/invitation.service.js';
import { eq, and, inArray, like } from 'drizzle-orm';

describe('Invitation System & Concurrency Tests (Step 2, Order 5)', () => {
  const testRunId = `test-inv-${Date.now()}`;
  let ownerUser: { id: string; email: string; token: string };
  let candidateUser1: { id: string; email: string; token: string };
  let candidateUser2: { id: string; email: string; token: string };
  let regularMember: { id: string; email: string; token: string };
  let nonMemberUser: { id: string; email: string; token: string };

  let isolatedOwnerUser: { id: string; email: string; token: string };

  let testWorkspaceId: string;
  let isolatedWorkspaceId: string;
  const createdWorkspaceIds: string[] = [];

  beforeAll(async () => {
    const passwordHash = await PasswordService.hash('SecurePassword123!');

    // Create test users
    const [uOwner, uCand1, uCand2, uMember, uNonMember, uIsolatedOwner] = await db
      .insert(users)
      .values([
        {
          email: `${testRunId}-owner@example.com`,
          displayName: 'Workspace Owner',
          passwordHash,
        },
        {
          email: `${testRunId}-cand1@example.com`,
          displayName: 'Candidate User One',
          passwordHash,
        },
        {
          email: `${testRunId}-cand2@example.com`,
          displayName: 'Candidate User Two',
          passwordHash,
        },
        {
          email: `${testRunId}-member@example.com`,
          displayName: 'Regular Member',
          passwordHash,
        },
        {
          email: `${testRunId}-outsider@example.com`,
          displayName: 'Non Member Outsider',
          passwordHash,
        },
        {
          email: `${testRunId}-isolated-owner@example.com`,
          displayName: 'Isolated Owner',
          passwordHash,
        },
      ])
      .returning();

    ownerUser = {
      id: uOwner.id,
      email: uOwner.email,
      token: await JwtService.signAccessToken(uOwner.id),
    };
    candidateUser1 = {
      id: uCand1.id,
      email: uCand1.email,
      token: await JwtService.signAccessToken(uCand1.id),
    };
    candidateUser2 = {
      id: uCand2.id,
      email: uCand2.email,
      token: await JwtService.signAccessToken(uCand2.id),
    };
    regularMember = {
      id: uMember.id,
      email: uMember.email,
      token: await JwtService.signAccessToken(uMember.id),
    };
    nonMemberUser = {
      id: uNonMember.id,
      email: uNonMember.email,
      token: await JwtService.signAccessToken(uNonMember.id),
    };
    isolatedOwnerUser = {
      id: uIsolatedOwner.id,
      email: uIsolatedOwner.email,
      token: await JwtService.signAccessToken(uIsolatedOwner.id),
    };

    // Create primary workspace
    const [ws1] = await db
      .insert(workspaces)
      .values({ name: 'Invitation HQ' })
      .returning();
    testWorkspaceId = ws1.id;
    createdWorkspaceIds.push(testWorkspaceId);

    // Create isolated second workspace for cross-workspace tests
    const [ws2] = await db
      .insert(workspaces)
      .values({ name: 'Foreign Isolated Workspace' })
      .returning();
    isolatedWorkspaceId = ws2.id;
    createdWorkspaceIds.push(isolatedWorkspaceId);

    // Assign memberships with one-person-one-team invariant (wm_user_id_unique)
    await db.insert(workspaceMemberships).values([
      {
        workspaceId: testWorkspaceId,
        userId: ownerUser.id,
        role: 'owner',
      },
      {
        workspaceId: testWorkspaceId,
        userId: regularMember.id,
        role: 'member',
      },
      {
        workspaceId: isolatedWorkspaceId,
        userId: isolatedOwnerUser.id,
        role: 'owner',
      },
    ]);
  });

  afterAll(async () => {
    // Delete workspaces first to cascade delete invitations and memberships
    if (createdWorkspaceIds.length > 0) {
      await db.delete(workspaces).where(inArray(workspaces.id, createdWorkspaceIds));
    }
    await db.delete(users).where(like(users.email, `${testRunId}%`));
  });

  // -------------------------------------------------------------------------
  // Test 1 — Simultaneous Acceptance (Concurrency Race-Condition Safety)
  // -------------------------------------------------------------------------
  it('Test 1 — Simultaneous acceptance: only one of two concurrent requests claims the invitation', async () => {
    // Create one valid single-use invitation via team routes
    const createRes = await request(app)
      .post('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${ownerUser.token}`);

    expect(createRes.status).toBe(201);
    const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];

    // Submit both acceptance requests concurrently using Promise.all
    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', `Bearer ${candidateUser1.token}`)
        .send({ token: rawToken }),
      request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', `Bearer ${candidateUser2.token}`)
        .send({ token: rawToken }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    // Exactly one request must succeed (200) and the other must fail (400)
    expect(statuses).toEqual([200, 400]);

    const failedRes = resA.status === 400 ? resA : resB;
    const successRes = resA.status === 200 ? resA : resB;

    expect(successRes.body.workspace.id).toBe(testWorkspaceId);
    expect(successRes.body.workspace.role).toBe('member');
    expect(failedRes.body.error.message).toMatch(/already been accepted/i);

    // Verify DB: exactly one new membership was created from this invitation
    const cand1Member = await db
      .select()
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, testWorkspaceId),
          eq(workspaceMemberships.userId, candidateUser1.id),
        ),
      );

    const cand2Member = await db
      .select()
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, testWorkspaceId),
          eq(workspaceMemberships.userId, candidateUser2.id),
        ),
      );

    // Exactly one candidate was added as member
    expect(cand1Member.length + cand2Member.length).toBe(1);
  });

  // -------------------------------------------------------------------------
  // Test 2 — Repeated Acceptance (Single-Use Enforcement)
  // -------------------------------------------------------------------------
  it('Test 2 — Repeated acceptance: second sequential attempt to claim an accepted invitation is rejected', async () => {
    // Create fresh user
    const [freshUser] = await db
      .insert(users)
      .values({
        email: `${testRunId}-fresh-${Date.now()}@example.com`,
        displayName: 'Fresh User',
        passwordHash: 'dummy-hash',
      })
      .returning();
    const freshToken = await JwtService.signAccessToken(freshUser.id);

    const createRes = await request(app)
      .post('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${ownerUser.token}`);

    const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];

    // First attempt succeeds
    const firstRes = await request(app)
      .post('/api/v1/invitations/accept')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({ token: rawToken });

    expect(firstRes.status).toBe(200);

    // Second sequential attempt by same user fails with 409 ALREADY_IN_TEAM (D29, D30)
    const secondResSameUser = await request(app)
      .post('/api/v1/invitations/accept')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({ token: rawToken });

    expect(secondResSameUser.status).toBe(409);
    expect(secondResSameUser.body.error.code).toBe('ALREADY_IN_TEAM');

    // Attempt by a different user without a team fails with 400 (already accepted)
    const [anotherFreshUser] = await db
      .insert(users)
      .values({
        email: `${testRunId}-another-${Date.now()}@example.com`,
        displayName: 'Another Fresh User',
        passwordHash: 'dummy-hash',
      })
      .returning();
    const anotherFreshToken = await JwtService.signAccessToken(anotherFreshUser.id);

    const secondResOtherUser = await request(app)
      .post('/api/v1/invitations/accept')
      .set('Authorization', `Bearer ${anotherFreshToken}`)
      .send({ token: rawToken });

    expect(secondResOtherUser.status).toBe(400);
    expect(secondResOtherUser.body.error.message).toMatch(/already been accepted/i);

    // Verify no duplicate membership exists in DB
    const memberships = await db
      .select()
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, testWorkspaceId),
          eq(workspaceMemberships.userId, freshUser.id),
        ),
      );
    expect(memberships).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // Test 3 — Revoked Invitation
  // -------------------------------------------------------------------------
  it('Test 3 — Revoked invitation: owner revokes an invitation, subsequent acceptance is rejected', async () => {
    const createRes = await request(app)
      .post('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${ownerUser.token}`);

    const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];
    const invId = createRes.body.invitation.id;

    // Owner revokes it via /api/v1/team/invitations/:id
    const revokeRes = await request(app)
      .delete(`/api/v1/team/invitations/${invId}`)
      .set('Authorization', `Bearer ${ownerUser.token}`);

    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.status).toBe('ok');

    // Attempt to accept revoked invitation
    const acceptRes = await request(app)
      .post('/api/v1/invitations/accept')
      .set('Authorization', `Bearer ${nonMemberUser.token}`)
      .send({ token: rawToken });

    expect(acceptRes.status).toBe(400);
    expect(acceptRes.body.error.message).toMatch(/revoked/i);
  });

  // -------------------------------------------------------------------------
  // Test 4 — Expired Invitation
  // -------------------------------------------------------------------------
  it('Test 4 — Expired invitation: acceptance is rejected when expires_at timestamp is in the past', async () => {
    const expiredRawToken = `expired-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
    const expiredHash = InvitationService.hashToken(expiredRawToken);

    // Insert an invitation expired 2 hours ago
    await db.insert(workspaceInvitations).values({
      workspaceId: testWorkspaceId,
      tokenHash: expiredHash,
      invitedByUserId: ownerUser.id,
      expiresAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    });

    const res = await request(app)
      .post('/api/v1/invitations/accept')
      .set('Authorization', `Bearer ${nonMemberUser.token}`)
      .send({ token: expiredRawToken });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/expired/i);
  });

  // -------------------------------------------------------------------------
  // Test 5 — Invalid Token
  // -------------------------------------------------------------------------
  it('Test 5 — Invalid token: returns 404 NOT_FOUND for non-existent token', async () => {
    const nonExistentToken = 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef';

    const res = await request(app)
      .post('/api/v1/invitations/accept')
      .set('Authorization', `Bearer ${nonMemberUser.token}`)
      .send({ token: nonExistentToken });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.message).toMatch(/invalid invitation link/i);
  });

  // -------------------------------------------------------------------------
  // Test 6 — Cross-Workspace Isolation & Request Parameter Tampering
  // -------------------------------------------------------------------------
  it('Test 6 — Cross-workspace isolation: client cannot spoof workspaceId or elevate role to owner', async () => {
    // Create new invitee user
    const [spoofTestUser] = await db
      .insert(users)
      .values({
        email: `${testRunId}-spoof-${Date.now()}@example.com`,
        displayName: 'Spoof Test User',
        passwordHash: 'dummy-hash',
      })
      .returning();
    const spoofToken = await JwtService.signAccessToken(spoofTestUser.id);

    // Create an invitation for testWorkspaceId via team routes
    const createRes = await request(app)
      .post('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${ownerUser.token}`);

    const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];

    // Attacker tries to inject isolatedWorkspaceId and role: 'owner' in request body
    const acceptRes = await request(app)
      .post('/api/v1/invitations/accept')
      .set('Authorization', `Bearer ${spoofToken}`)
      .send({
        token: rawToken,
        workspaceId: isolatedWorkspaceId,
        role: 'owner',
      });

    expect(acceptRes.status).toBe(200);
    // Verified: user joined testWorkspaceId (from the invitation), NOT the injected isolatedWorkspaceId
    expect(acceptRes.body.workspace.id).toBe(testWorkspaceId);
    expect(acceptRes.body.workspace.role).toBe('member');

    // Verify DB: membership exists ONLY in testWorkspaceId as 'member'
    const memberInTarget = await db
      .select()
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, testWorkspaceId),
          eq(workspaceMemberships.userId, spoofTestUser.id),
        ),
      );
    expect(memberInTarget).toHaveLength(1);
    expect(memberInTarget[0].role).toBe('member');

    const memberInForeign = await db
      .select()
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, isolatedWorkspaceId),
          eq(workspaceMemberships.userId, spoofTestUser.id),
        ),
      );
    expect(memberInForeign).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // Test 7 — Unauthorized Operations & Non-Member 403 NO_TEAM Privacy
  // -------------------------------------------------------------------------
  it('Test 7 — Unauthorized operations: member gets 403 FORBIDDEN, user without team gets 403 NO_TEAM, unauth gets 401', async () => {
    // 1. Regular member cannot create invitation (403 FORBIDDEN)
    const memberCreate = await request(app)
      .post('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${regularMember.token}`);
    expect(memberCreate.status).toBe(403);
    expect(memberCreate.body.error.code).toBe('FORBIDDEN');

    // 2. Regular member cannot list invitations (403 FORBIDDEN)
    const memberList = await request(app)
      .get('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${regularMember.token}`);
    expect(memberList.status).toBe(403);
    expect(memberList.body.error.code).toBe('FORBIDDEN');

    // 3. Regular member cannot revoke invitation (403 FORBIDDEN)
    const memberRevoke = await request(app)
      .delete('/api/v1/team/invitations/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${regularMember.token}`);
    expect(memberRevoke.status).toBe(403);
    expect(memberRevoke.body.error.code).toBe('FORBIDDEN');

    // 4. Non-member (user without team) receives 403 NO_TEAM on team-scoped routes (Step 2R.3)
    const nonMemberCreate = await request(app)
      .post('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${nonMemberUser.token}`);
    expect(nonMemberCreate.status).toBe(403);
    expect(nonMemberCreate.body.error.code).toBe('NO_TEAM');

    const nonMemberList = await request(app)
      .get('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${nonMemberUser.token}`);
    expect(nonMemberList.status).toBe(403);
    expect(nonMemberList.body.error.code).toBe('NO_TEAM');

    const nonMemberRevoke = await request(app)
      .delete('/api/v1/team/invitations/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${nonMemberUser.token}`);
    expect(nonMemberRevoke.status).toBe(403);
    expect(nonMemberRevoke.body.error.code).toBe('NO_TEAM');

    // Legacy workspace routes return 404 NOT_FOUND
    const legacyRes = await request(app)
      .get(`/api/v1/workspaces/${testWorkspaceId}/invitations`)
      .set('Authorization', `Bearer ${ownerUser.token}`);
    expect(legacyRes.status).toBe(404);

    // 5. Unauthenticated user cannot accept invitation (401 UNAUTHENTICATED)
    const unauthAccept = await request(app)
      .post('/api/v1/invitations/accept')
      .send({ token: 'some-token' });
    expect(unauthAccept.status).toBe(401);
    expect(unauthAccept.body.error.code).toBe('UNAUTHENTICATED');
  });

  // -------------------------------------------------------------------------
  // Test 8 — Transaction Rollback Safety
  // -------------------------------------------------------------------------
  it('Test 8 — Transaction rollback: failure during membership creation rolls back claimed invitation state', async () => {
    // Create new invitee user
    const [rollbackUser] = await db
      .insert(users)
      .values({
        email: `${testRunId}-rollback-${Date.now()}@example.com`,
        displayName: 'Rollback User',
        passwordHash: 'dummy-hash',
      })
      .returning();

    // Create an invitation
    const createRes = await request(app)
      .post('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${ownerUser.token}`);

    const rawToken = createRes.body.invitation.invitationUrl.split('/invite/')[1];
    const invId = createRes.body.invitation.id;

    // Spy on db.transaction to inject an intentional error during membership creation
    const origTransaction = db.transaction.bind(db);
    const transactionSpy = vi.spyOn(db, 'transaction').mockImplementationOnce(async (callback) => {
      return origTransaction(async (tx) => {
        const origInsert = tx.insert.bind(tx);
        // Intercept tx.insert: allow claim update to proceed, but blow up on membership insert
        vi.spyOn(tx, 'insert').mockImplementationOnce((table) => {
          if (table === workspaceMemberships) {
            throw new Error('Simulated database crash during membership insert');
          }
          return origInsert(table);
        });
        return callback(tx);
      });
    });

    // Attempt acceptance — this should fail and trigger transaction rollback
    await expect(
      InvitationService.acceptInvitation(rollbackUser.id, rawToken),
    ).rejects.toThrow('Simulated database crash during membership insert');

    transactionSpy.mockRestore();

    // Verify DB: invitation accepted_at MUST be null (rolled back, not claimed)
    const [invAfterCrash] = await db
      .select()
      .from(workspaceInvitations)
      .where(eq(workspaceInvitations.id, invId));

    expect(invAfterCrash.acceptedAt).toBeNull();
    expect(invAfterCrash.acceptedByUserId).toBeNull();

    // Verify that the invitation is STILL valid and can now be accepted cleanly
    const retryResult = await InvitationService.acceptInvitation(rollbackUser.id, rawToken);
    expect(retryResult.workspace.id).toBe(testWorkspaceId);
    expect(retryResult.workspace.role).toBe('member');

    // Now verify DB: marked as accepted
    const [invAfterSuccess] = await db
      .select()
      .from(workspaceInvitations)
      .where(eq(workspaceInvitations.id, invId));

    expect(invAfterSuccess.acceptedAt).not.toBeNull();
    expect(invAfterSuccess.acceptedByUserId).toBe(rollbackUser.id);
  });

  // -------------------------------------------------------------------------
  // Creator Metadata in List Verification (Requirement 3.B)
  // -------------------------------------------------------------------------
  it('Requirement 3.B: listInvitations includes creator details (id, email, displayName) and timestamps', async () => {
    const listRes = await request(app)
      .get('/api/v1/team/invitations')
      .set('Authorization', `Bearer ${ownerUser.token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.invitations).toBeInstanceOf(Array);
    expect(listRes.body.invitations.length).toBeGreaterThan(0);

    const firstInv = listRes.body.invitations[0];
    expect(firstInv).toHaveProperty('id');
    expect(firstInv).toHaveProperty('createdAt');
    expect(firstInv).toHaveProperty('expiresAt');
    expect(firstInv).toHaveProperty('invitedBy');
    expect(firstInv.invitedBy.id).toBe(ownerUser.id);
    expect(firstInv.invitedBy.email).toBe(ownerUser.email);
    expect(firstInv.invitedBy.displayName).toBe('Workspace Owner');
  });
});
