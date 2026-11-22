import { test, describe, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { apiClient, ApiClientError } from './client.ts';
import type { Team, TeamMember, InvitationMetadata, CreatedInvitation } from '../types/workspace.ts';

describe('Frontend Team & Invitation API Workflows', () => {
  beforeEach(() => {
    apiClient.setAccessToken('mock-access-token-xyz');
    apiClient.setOnAuthFailure(null);
    apiClient.setOnNoTeam(null);
    mock.reset();
  });

  // 1. Team Creation
  test('creates a team with valid name and returns team with owner role', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedMethod = init?.method || 'GET';
      capturedBody = init?.body?.toString() || '';

      const mockResponse: { team: Team } = {
        team: {
          id: 'team-101',
          name: 'Acme Product Team',
          role: 'owner',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      };

      return new Response(JSON.stringify(mockResponse), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const data = await apiClient.post<{ team: Team }>('/api/v1/team', {
        name: 'Acme Product Team',
      });

      assert.equal(capturedUrl, '/api/v1/team');
      assert.equal(capturedMethod, 'POST');
      assert.deepEqual(JSON.parse(capturedBody), { name: 'Acme Product Team' });
      assert.equal(data.team.id, 'team-101');
      assert.equal(data.team.name, 'Acme Product Team');
      assert.equal(data.team.role, 'owner');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 2. Team Rename
  test('renames a team through PATCH /api/v1/team endpoint', async () => {
    let capturedUrl = '';
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedBody = init?.body?.toString() || '';

      return new Response(
        JSON.stringify({
          team: {
            id: 'team-1',
            name: 'Renamed Engineering',
            updatedAt: '2026-01-03T00:00:00Z',
          },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    };

    try {
      const data = await apiClient.patch<{ team: { id: string; name: string } }>(
        '/api/v1/team',
        { name: 'Renamed Engineering' },
      );

      assert.equal(capturedUrl, '/api/v1/team');
      assert.deepEqual(JSON.parse(capturedBody), { name: 'Renamed Engineering' });
      assert.equal(data.team.name, 'Renamed Engineering');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 3. Team Members List
  test('retrieves team member list including display names, emails, and roles', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      assert.equal(input.toString(), '/api/v1/team/members');
      const mockMembers: TeamMember[] = [
        {
          id: 'u-1',
          displayName: 'Alice Owner',
          email: 'alice@example.com',
          role: 'owner',
          joinedAt: '2026-01-01T00:00:00Z',
        },
        {
          id: 'u-2',
          displayName: 'Bob Member',
          email: 'bob@example.com',
          role: 'member',
          joinedAt: '2026-01-02T00:00:00Z',
        },
      ];

      return new Response(JSON.stringify({ members: mockMembers }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const data = await apiClient.get<{ members: TeamMember[] }>('/api/v1/team/members');
      assert.equal(data.members.length, 2);
      assert.equal(data.members[0].displayName, 'Alice Owner');
      assert.equal(data.members[0].role, 'owner');
      assert.equal(data.members[1].role, 'member');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 4. Invitation Creation
  test('generates a 48h single-use bearer invitation with raw URL', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      assert.equal(input.toString(), '/api/v1/team/invitations');
      const mockCreated: CreatedInvitation = {
        id: 'inv-uuid-1',
        invitationUrl: 'http://localhost:5173/invite/mock-raw-token-123456',
        expiresAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
      };

      return new Response(JSON.stringify({ invitation: mockCreated }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const data = await apiClient.post<{ invitation: CreatedInvitation }>('/api/v1/team/invitations');
      assert.ok(data.invitation.invitationUrl.includes('mock-raw-token-123456'));
      assert.ok(data.invitation.id);
      assert.ok(data.invitation.expiresAt);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 5. Invitation Listing
  test('lists team invitations containing creator metadata and status timestamps', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      assert.equal(input.toString(), '/api/v1/team/invitations');
      const mockList: InvitationMetadata[] = [
        {
          id: 'inv-1',
          expiresAt: '2026-02-01T00:00:00Z',
          acceptedAt: null,
          revokedAt: null,
          createdAt: '2026-01-30T00:00:00Z',
          invitedBy: {
            id: 'u-1',
            displayName: 'Alice Owner',
            email: 'alice@example.com',
          },
          isAccepted: false,
          isRevoked: false,
          isExpired: false,
        },
      ];

      return new Response(JSON.stringify({ invitations: mockList }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const data = await apiClient.get<{ invitations: InvitationMetadata[] }>('/api/v1/team/invitations');
      assert.equal(data.invitations.length, 1);
      assert.equal(data.invitations[0].invitedBy?.displayName, 'Alice Owner');
      assert.equal(data.invitations[0].invitedBy?.email, 'alice@example.com');
      assert.equal(data.invitations[0].isAccepted, false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 6. Invitation Revocation
  test('revokes a pending invitation through DELETE /api/v1/team/invitations/:id', async () => {
    let capturedMethod = '';
    let capturedUrl = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedMethod = init?.method || 'GET';

      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const res = await apiClient.delete<{ status: string }>('/api/v1/team/invitations/inv-1');
      assert.equal(capturedUrl, '/api/v1/team/invitations/inv-1');
      assert.equal(capturedMethod, 'DELETE');
      assert.equal(res.status, 'ok');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 7. Ownership Transfer
  test('transfers team ownership via POST /api/v1/team/transfer-ownership', async () => {
    let capturedUrl = '';
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedBody = init?.body?.toString() || '';

      return new Response(JSON.stringify({ status: 'ok', ownerUserId: 'u-2' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const res = await apiClient.post<{ status: string; ownerUserId: string }>(
        '/api/v1/team/transfer-ownership',
        { newOwnerUserId: 'u-2' },
      );
      assert.equal(capturedUrl, '/api/v1/team/transfer-ownership');
      assert.deepEqual(JSON.parse(capturedBody), { newOwnerUserId: 'u-2' });
      assert.equal(res.ownerUserId, 'u-2');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 8. Team Deletion
  test('deletes empty team via DELETE /api/v1/team with confirmName payload', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedMethod = init?.method || 'GET';
      capturedBody = init?.body?.toString() || '';

      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const res = await apiClient.delete<{ status: string }>('/api/v1/team', {
        confirmName: 'Solo Team',
      });
      assert.equal(capturedUrl, '/api/v1/team');
      assert.equal(capturedMethod, 'DELETE');
      assert.deepEqual(JSON.parse(capturedBody), { confirmName: 'Solo Team' });
      assert.equal(res.status, 'ok');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 9. Invitation Acceptance (Direct Join)
  test('accepts invitation and returns joined team with member role', async () => {
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(input.toString(), '/api/v1/invitations/accept');
      capturedBody = init?.body?.toString() || '';

      return new Response(
        JSON.stringify({
          team: {
            id: 'team-joined-99',
            name: 'Delta Squad',
            role: 'member',
          },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    };

    try {
      const res = await apiClient.post<{
        team: { id: string; name: string; role: string };
      }>('/api/v1/invitations/accept', { token: 'valid-test-token' });

      assert.deepEqual(JSON.parse(capturedBody), { token: 'valid-test-token' });
      assert.equal(res.team.id, 'team-joined-99');
      assert.equal(res.team.name, 'Delta Squad');
      assert.equal(res.team.role, 'member');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 10. Invitation Acceptance (With Empty-Team Replacement)
  test('accepts invitation with atomic replacement of empty team', async () => {
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(input.toString(), '/api/v1/invitations/accept');
      capturedBody = init?.body?.toString() || '';

      return new Response(
        JSON.stringify({
          team: {
            id: 'team-joined-99',
            name: 'Delta Squad',
            role: 'member',
          },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    };

    try {
      const res = await apiClient.post<{
        team: { id: string; name: string; role: string };
      }>('/api/v1/invitations/accept', {
        token: 'valid-test-token',
        replaceEmptyTeam: true,
        confirmName: 'My Old Empty Team',
      });

      assert.deepEqual(JSON.parse(capturedBody), {
        token: 'valid-test-token',
        replaceEmptyTeam: true,
        confirmName: 'My Old Empty Team',
      });
      assert.equal(res.team.id, 'team-joined-99');
      assert.equal(res.team.name, 'Delta Squad');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 11. Error Translation: ALREADY_IN_TEAM with replacement metadata
  test('translates ALREADY_IN_TEAM 409 error with canReplace and teamName', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 'ALREADY_IN_TEAM',
            message: 'You already belong to team "Old Empty Team"',
            canReplace: true,
            teamName: 'Old Empty Team',
          },
        }),
        {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    };

    try {
      await assert.rejects(
        async () => {
          await apiClient.post('/api/v1/invitations/accept', { token: 'some-token' });
        },
        (err: unknown) => {
          assert.ok(err instanceof ApiClientError);
          assert.equal(err.status, 409);
          assert.equal(err.code, 'ALREADY_IN_TEAM');
          assert.equal(err.canReplace, true);
          assert.equal(err.teamName, 'Old Empty Team');
          return true;
        },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 12. NO_TEAM 403 triggers onNoTeam callback
  test('triggers onNoTeam callback when receiving 403 NO_TEAM response', async () => {
    let noTeamCalled = false;
    apiClient.setOnNoTeam(() => {
      noTeamCalled = true;
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 'NO_TEAM',
            message: 'User does not belong to any team',
          },
        }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    };

    try {
      await assert.rejects(
        async () => {
          await apiClient.get('/api/v1/meetings');
        },
        (err: unknown) => {
          assert.ok(err instanceof ApiClientError);
          assert.equal(err.status, 403);
          assert.equal(err.code, 'NO_TEAM');
          return true;
        },
      );
      assert.equal(noTeamCalled, true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
