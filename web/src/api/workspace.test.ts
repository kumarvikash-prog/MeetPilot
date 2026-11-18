import { test, describe, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { apiClient, ApiClientError } from './client.ts';
import type { Workspace, WorkspaceMember, InvitationMetadata, CreatedInvitation } from '../types/workspace.ts';

describe('Frontend Workspace & Invitation API Workflows', () => {
  beforeEach(() => {
    apiClient.setAccessToken('mock-access-token-xyz');
    apiClient.setOnAuthFailure(null);
    mock.reset();
  });

  // 1. Workspace Creation
  test('creates a workspace with valid name and returns workspace with owner role', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedMethod = init?.method || 'GET';
      capturedBody = init?.body?.toString() || '';

      const mockResponse: { workspace: Workspace } = {
        workspace: {
          id: 'ws-101',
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
      const data = await apiClient.post<{ workspace: Workspace }>('/api/v1/workspaces', {
        name: 'Acme Product Team',
      });

      assert.equal(capturedUrl, '/api/v1/workspaces');
      assert.equal(capturedMethod, 'POST');
      assert.deepEqual(JSON.parse(capturedBody), { name: 'Acme Product Team' });
      assert.equal(data.workspace.id, 'ws-101');
      assert.equal(data.workspace.name, 'Acme Product Team');
      assert.equal(data.workspace.role, 'owner');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 2. Workspace Listing
  test('lists all workspaces the user belongs to with appropriate roles', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      const mockResponse: { workspaces: Workspace[] } = {
        workspaces: [
          {
            id: 'ws-1',
            name: 'Primary Workspace',
            role: 'owner',
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
          },
          {
            id: 'ws-2',
            name: 'Secondary Workspace',
            role: 'member',
            createdAt: '2026-01-02T00:00:00Z',
            updatedAt: '2026-01-02T00:00:00Z',
          },
        ],
      };

      return new Response(JSON.stringify(mockResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const data = await apiClient.get<{ workspaces: Workspace[] }>('/api/v1/workspaces');
      assert.equal(data.workspaces.length, 2);
      assert.equal(data.workspaces[0].role, 'owner');
      assert.equal(data.workspaces[1].role, 'member');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 3. Workspace Rename
  test('renames a workspace through PATCH endpoint', async () => {
    let capturedUrl = '';
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = input.toString();
      capturedBody = init?.body?.toString() || '';

      return new Response(
        JSON.stringify({
          workspace: {
            id: 'ws-1',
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
      const data = await apiClient.patch<{ workspace: { id: string; name: string } }>(
        '/api/v1/workspaces/ws-1',
        { name: 'Renamed Engineering' },
      );

      assert.equal(capturedUrl, '/api/v1/workspaces/ws-1');
      assert.deepEqual(JSON.parse(capturedBody), { name: 'Renamed Engineering' });
      assert.equal(data.workspace.name, 'Renamed Engineering');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 4. Workspace Members List
  test('retrieves member list including display names, emails, and roles', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      assert.equal(input.toString(), '/api/v1/workspaces/ws-1/members');
      const mockMembers: WorkspaceMember[] = [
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
      const data = await apiClient.get<{ members: WorkspaceMember[] }>(
        '/api/v1/workspaces/ws-1/members',
      );
      assert.equal(data.members.length, 2);
      assert.equal(data.members[0].displayName, 'Alice Owner');
      assert.equal(data.members[0].role, 'owner');
      assert.equal(data.members[1].role, 'member');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 5. Invitation Creation
  test('generates a 48h single-use bearer invitation with raw URL', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      assert.equal(input.toString(), '/api/v1/workspaces/ws-1/invitations');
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
      const data = await apiClient.post<{ invitation: CreatedInvitation }>(
        '/api/v1/workspaces/ws-1/invitations',
      );
      assert.ok(data.invitation.invitationUrl.includes('mock-raw-token-123456'));
      assert.ok(data.invitation.id);
      assert.ok(data.invitation.expiresAt);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 6. Invitation Listing with Creator Metadata
  test('lists invitations containing creator metadata (displayName & email) and timestamps', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      assert.equal(input.toString(), '/api/v1/workspaces/ws-1/invitations');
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
      const data = await apiClient.get<{ invitations: InvitationMetadata[] }>(
        '/api/v1/workspaces/ws-1/invitations',
      );
      assert.equal(data.invitations.length, 1);
      assert.equal(data.invitations[0].invitedBy?.displayName, 'Alice Owner');
      assert.equal(data.invitations[0].invitedBy?.email, 'alice@example.com');
      assert.equal(data.invitations[0].isAccepted, false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 7. Invitation Revocation
  test('revokes a pending invitation through DELETE endpoint', async () => {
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
      const res = await apiClient.delete<{ status: string }>(
        '/api/v1/workspaces/ws-1/invitations/inv-1',
      );
      assert.equal(capturedUrl, '/api/v1/workspaces/ws-1/invitations/inv-1');
      assert.equal(capturedMethod, 'DELETE');
      assert.equal(res.status, 'ok');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 8. Invitation Acceptance Success
  test('accepts invitation and returns joined workspace with role member', async () => {
    let capturedBody = '';

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(input.toString(), '/api/v1/invitations/accept');
      capturedBody = init?.body?.toString() || '';

      return new Response(
        JSON.stringify({
          workspace: {
            id: 'ws-joined-99',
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
        workspace: { id: string; name: string; role: string };
      }>('/api/v1/invitations/accept', { token: 'valid-test-token' });

      assert.deepEqual(JSON.parse(capturedBody), { token: 'valid-test-token' });
      assert.equal(res.workspace.id, 'ws-joined-99');
      assert.equal(res.workspace.name, 'Delta Squad');
      assert.equal(res.workspace.role, 'member');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // 9. Error Handling & Stale Data Isolation
  test('translates invitation rejection errors into ApiClientError', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'This invitation has already been accepted',
          },
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    };

    try {
      await assert.rejects(
        async () => {
          await apiClient.post('/api/v1/invitations/accept', { token: 'used-token' });
        },
        (err: unknown) => {
          assert.ok(err instanceof ApiClientError);
          assert.equal(err.status, 400);
          assert.equal(err.code, 'VALIDATION_ERROR');
          assert.equal(err.message, 'This invitation has already been accepted');
          return true;
        },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
