import { test, describe, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { apiClient, ApiClientError } from './client.ts';
import type { User } from '../types/auth';

describe('Frontend API Client & Authentication Flows', () => {
  beforeEach(() => {
    apiClient.setAccessToken(null);
    apiClient.setOnAuthFailure(null);
    mock.reset();
  });

  test('maintains access token strictly in memory and retrieves it', () => {
    assert.equal(apiClient.getAccessToken(), null);
    apiClient.setAccessToken('test-jwt-token-123');
    assert.equal(apiClient.getAccessToken(), 'test-jwt-token-123');
    apiClient.setAccessToken(null);
    assert.equal(apiClient.getAccessToken(), null);
  });

  test('attaches Authorization Bearer header when token is present', async () => {
    apiClient.setAccessToken('valid-access-token');

    let capturedHeaders: Headers | null = null;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders = new Headers(init?.headers);
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const result = await apiClient.get<{ success: boolean }>('/api/v1/meetings');
      assert.deepEqual(result, { success: true });
      assert.ok(capturedHeaders);
      assert.equal((capturedHeaders as Headers).get('Authorization'), 'Bearer valid-access-token');
      assert.equal((capturedHeaders as Headers).get('Content-Type'), 'application/json');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('does NOT set Content-Type header on multipart FormData uploads', async () => {
    let capturedHeaders: Headers | null = null;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders = new Headers(init?.headers);
      return new Response(JSON.stringify({ uploaded: true }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const formData = new FormData();
      formData.append('transcript', 'Meeting discussion notes');

      const result = await apiClient.upload<{ uploaded: boolean }>('/api/v1/meetings', formData);
      assert.deepEqual(result, { uploaded: true });
      assert.ok(capturedHeaders);
      assert.equal((capturedHeaders as Headers).get('Content-Type'), null);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('translates backend error responses into ApiClientError', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 'EMAIL_ALREADY_EXISTS',
            message: 'A user with this email address already exists',
          },
        }),
        {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    };

    try {
      await assert.rejects(
        async () => {
          await apiClient.post('/api/v1/auth/register', { email: 'existing@example.com' });
        },
        (err: unknown) => {
          assert(err instanceof ApiClientError);
          assert.equal(err.status, 409);
          assert.equal(err.code, 'EMAIL_ALREADY_EXISTS');
          assert.equal(err.message, 'A user with this email address already exists');
          return true;
        }
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('transparently refreshes token on 401 TOKEN_EXPIRED and retries request once', async () => {
    apiClient.setAccessToken('expired-access-token');

    let requestCount = 0;
    let refreshCount = 0;
    const originalFetch = globalThis.fetch;

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) {
        refreshCount++;
        return new Response(JSON.stringify({ accessToken: 'fresh-new-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      requestCount++;
      const authHeader = new Headers(init?.headers).get('Authorization');
      if (authHeader === 'Bearer expired-access-token') {
        return new Response(
          JSON.stringify({
            error: { code: 'TOKEN_EXPIRED', message: 'Access token has expired' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (authHeader === 'Bearer fresh-new-token') {
        return new Response(JSON.stringify({ meetings: ['Meeting 1'] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response('Unauthorized', { status: 401 });
    };

    try {
      const data = await apiClient.get<{ meetings: string[] }>('/api/v1/meetings');
      assert.deepEqual(data, { meetings: ['Meeting 1'] });
      assert.equal(refreshCount, 1);
      assert.equal(requestCount, 2);
      assert.equal(apiClient.getAccessToken(), 'fresh-new-token');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('deduplicates concurrent 401 TOKEN_EXPIRED into a single refresh request', async () => {
    apiClient.setAccessToken('expired-token');

    let refreshCallCount = 0;
    const originalFetch = globalThis.fetch;

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) {
        refreshCallCount++;
        await new Promise((r) => setTimeout(r, 10));
        return new Response(JSON.stringify({ accessToken: 'shared-fresh-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const authHeader = new Headers(init?.headers).get('Authorization');
      if (authHeader === 'Bearer expired-token') {
        return new Response(
          JSON.stringify({
            error: { code: 'TOKEN_EXPIRED', message: 'Token expired' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ path: url, ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const [res1, res2, res3] = await Promise.all([
        apiClient.get<{ path: string; ok: boolean }>('/api/v1/meetings'),
        apiClient.get<{ path: string; ok: boolean }>('/api/v1/tasks'),
        apiClient.get<{ path: string; ok: boolean }>('/api/v1/workspace'),
      ]);

      assert.equal(res1.ok, true);
      assert.equal(res2.ok, true);
      assert.equal(res3.ok, true);
      assert.equal(refreshCallCount, 1, 'Only one refresh request must be sent for concurrent failures');
      assert.equal(apiClient.getAccessToken(), 'shared-fresh-token');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('clears access token and triggers onAuthFailure when refresh fails', async () => {
    apiClient.setAccessToken('bad-token');

    let authFailureTriggered = false;
    apiClient.setOnAuthFailure(() => {
      authFailureTriggered = true;
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            error: { code: 'UNAUTHENTICATED', message: 'Refresh token expired' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          error: { code: 'TOKEN_EXPIRED', message: 'Access token expired' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    };

    try {
      await assert.rejects(async () => {
        await apiClient.get('/api/v1/meetings');
      });

      assert.equal(authFailureTriggered, true, 'Auth failure callback should be invoked');
      assert.equal(apiClient.getAccessToken(), null, 'Token must be cleared from memory');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('prevents infinite refresh loop if retried request still returns 401', async () => {
    apiClient.setAccessToken('stale-token');

    let refreshCallCount = 0;
    const originalFetch = globalThis.fetch;

    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) {
        refreshCallCount++;
        return new Response(JSON.stringify({ accessToken: 'new-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({
          error: { code: 'TOKEN_EXPIRED', message: 'Token expired' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    };

    try {
      await assert.rejects(async () => {
        await apiClient.get('/api/v1/meetings');
      });

      assert.equal(refreshCallCount, 1, 'Should retry at most once and never enter an infinite loop');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('session restoration workflow: refreshes token and loads profile', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) {
        return new Response(JSON.stringify({ accessToken: 'restored-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/auth/me')) {
        const auth = new Headers(init?.headers).get('Authorization');
        assert.equal(auth, 'Bearer restored-token');
        return new Response(
          JSON.stringify({
            user: {
              id: 'u-123',
              email: 'restored@example.com',
              displayName: 'Restored User',
              createdAt: '2026-11-18T00:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response('Not Found', { status: 404 });
    };

    try {
      const token = await apiClient.refreshSession();
      assert.equal(token, 'restored-token');
      assert.equal(apiClient.getAccessToken(), 'restored-token');

      const profile = await apiClient.get<{ user: User }>('/api/v1/auth/me');
      assert.equal(profile.user.id, 'u-123');
      assert.equal(profile.user.email, 'restored@example.com');
      assert.equal(profile.user.displayName, 'Restored User');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('logout workflow: calls endpoint and clears client token state', async () => {
    apiClient.setAccessToken('session-token');

    let logoutCalled = false;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/logout')) {
        logoutCalled = true;
        return new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Not Found', { status: 404 });
    };

    try {
      await apiClient.post('/api/v1/auth/logout');
      apiClient.setAccessToken(null);
      assert.equal(logoutCalled, true);
      assert.equal(apiClient.getAccessToken(), null);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
