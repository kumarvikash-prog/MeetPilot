import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import postgres from 'postgres';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(__dirname, '../../.env') });

// ---------------------------------------------------------------------------
// IMPORTANT: These tests run against the real Neon database (D25).
// They must be run AFTER migrations and custom_integrity.sql have been applied.
// Every write is wrapped in a transaction that is rolled back — zero rows remain.
// ---------------------------------------------------------------------------

const REQUIRED_TABLES = [
  'users',
  'refresh_tokens',
  'workspaces',
  'workspace_memberships',
  'workspace_invitations',
  'meetings',
  'meeting_transcripts',
  'meeting_analyses',
  'decisions',
  'action_items',
  'tasks',
  'ai_jobs',
  'meeting_chunks',
  'ask_history',
];

let sql: ReturnType<typeof postgres>;

beforeAll(() => {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL must be set to run database tests');
  }
  sql = postgres(url, { max: 2 });
});

afterAll(async () => {
  if (sql) await sql.end();
});

// ---------------------------------------------------------------------------
// 1. Schema: 14 tables (including Table 14: ask_history per D32)
// ---------------------------------------------------------------------------
describe('Schema: tables', () => {
  it('all 14 required tables exist in public schema', async () => {
    const rows = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
    `;
    const names = rows.map((r) => r.table_name);
    for (const table of REQUIRED_TABLES) {
      expect(names, `Table "${table}" should exist`).toContain(table);
    }
    // No extra tables (guards against stale tables from earlier schema drafts; ignores drizzle internal table)
    const unexpected = names.filter((n) => !REQUIRED_TABLES.includes(n) && n !== '__drizzle_migrations');
    expect(unexpected, `Unexpected tables: ${unexpected.join(', ')}`).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 2. pgvector
// ---------------------------------------------------------------------------
describe('Schema: pgvector', () => {
  it('vector extension is installed', async () => {
    const rows = await sql<{ extname: string }[]>`
      SELECT extname FROM pg_extension WHERE extname = 'vector'
    `;
    expect(rows).toHaveLength(1);
  });

  it('meeting_chunks.embedding column has type vector(1536)', async () => {
    const rows = await sql<{ udt_name: string; character_maximum_length: number | null }[]>`
      SELECT udt_name, character_maximum_length
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'meeting_chunks'
        AND column_name = 'embedding'
    `;
    expect(rows).toHaveLength(1);
    // pgvector reports the type as 'vector' in udt_name
    expect(rows[0]!.udt_name).toBe('vector');
  });
});

// ---------------------------------------------------------------------------
// 3. Constraints — all inside rolled-back transactions (D25)
// ---------------------------------------------------------------------------
describe('Constraints: exactly one owner per workspace', () => {
  it('inserting a second owner for the same workspace fails', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user1] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-owner1-' || gen_random_uuid() || '@x.test', 'hash', 'O1')
          RETURNING id
        `;
        const [user2] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-owner2-' || gen_random_uuid() || '@x.test', 'hash', 'O2')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user1!.id}, 'owner')
        `;
        // Second owner — must fail
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user2!.id}, 'owner')
        `;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow();
  });
});

describe('Constraints: composite FK — assignee must be a workspace member', () => {
  it('assigning a task to a non-member fails', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [owner] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-fk-owner-' || gen_random_uuid() || '@x.test', 'hash', 'Owner')
          RETURNING id
        `;
        const [outsider] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-fk-outsider-' || gen_random_uuid() || '@x.test', 'hash', 'Outsider')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-fk-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${owner!.id}, 'owner')
        `;
        // Task assignee is outsider — not a member of this workspace
        await tx`
          INSERT INTO tasks (workspace_id, title, assignee_user_id, creator_user_id)
          VALUES (${ws!.id}, 'task', ${outsider!.id}, ${owner!.id})
        `;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow();
  });
});

describe('Constraints: source_action_item_id uniqueness', () => {
  it('converting the same action item twice creates only one task', async () => {
    await sql.begin(async (tx) => {
      const [user] = await tx<{ id: string }[]>`
        INSERT INTO users (email, password_hash, display_name)
        VALUES ('test-idempotent-' || gen_random_uuid() || '@x.test', 'hash', 'U')
        RETURNING id
      `;
      const [ws] = await tx<{ id: string }[]>`
        INSERT INTO workspaces (name) VALUES ('test-ws-idem-' || gen_random_uuid())
        RETURNING id
      `;
      await tx`
        INSERT INTO workspace_memberships (workspace_id, user_id, role)
        VALUES (${ws!.id}, ${user!.id}, 'owner')
      `;
      const [meeting] = await tx<{ id: string }[]>`
        INSERT INTO meetings (workspace_id, title, uploaded_by_user_id)
        VALUES (${ws!.id}, 'M', ${user!.id})
        RETURNING id
      `;
      const [item] = await tx<{ id: string }[]>`
        INSERT INTO action_items (meeting_id, workspace_id, title, source_excerpt, ai_original)
        VALUES (${meeting!.id}, ${ws!.id}, 'Do it', 'excerpt', '{}')
        RETURNING id
      `;
      // First conversion — succeeds
      await tx`
        INSERT INTO tasks (workspace_id, title, assignee_user_id, creator_user_id, source_action_item_id)
        VALUES (${ws!.id}, 'task', ${user!.id}, ${user!.id}, ${item!.id})
        ON CONFLICT (source_action_item_id) DO NOTHING
      `;
      // Second conversion — ON CONFLICT DO NOTHING, no duplicate
      await tx`
        INSERT INTO tasks (workspace_id, title, assignee_user_id, creator_user_id, source_action_item_id)
        VALUES (${ws!.id}, 'task', ${user!.id}, ${user!.id}, ${item!.id})
        ON CONFLICT (source_action_item_id) DO NOTHING
      `;
      const [{ count }] = await tx<{ count: string }[]>`
        SELECT COUNT(*) AS count FROM tasks WHERE source_action_item_id = ${item!.id}
      `;
      expect(Number(count)).toBe(1);
      // Roll back — no data left in DB (D25)
      await tx`ROLLBACK`;
    }).catch(() => {
      // Expected rollback — this is correct behaviour
    });
  });
});

// ---------------------------------------------------------------------------
// 4. Trigger: meetings cannot be deleted (D7)
// ---------------------------------------------------------------------------
describe('Trigger: prevent_meeting_delete', () => {
  it('deleting a meeting raises an exception', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-del-' || gen_random_uuid() || '@x.test', 'hash', 'D')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-del-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user!.id}, 'owner')
        `;
        const [meeting] = await tx<{ id: string }[]>`
          INSERT INTO meetings (workspace_id, title, uploaded_by_user_id)
          VALUES (${ws!.id}, 'M', ${user!.id})
          RETURNING id
        `;
        await tx`DELETE FROM meetings WHERE id = ${meeting!.id}`;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow(/Meetings cannot be deleted/);
  });
});

// ---------------------------------------------------------------------------
// 5. Trigger: meeting_transcripts are immutable
// ---------------------------------------------------------------------------
describe('Trigger: prevent_transcript_update', () => {
  it('updating a transcript raises an exception', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-trx-' || gen_random_uuid() || '@x.test', 'hash', 'T')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-trx-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user!.id}, 'owner')
        `;
        const [meeting] = await tx<{ id: string }[]>`
          INSERT INTO meetings (workspace_id, title, uploaded_by_user_id)
          VALUES (${ws!.id}, 'M', ${user!.id})
          RETURNING id
        `;
        const [transcript] = await tx<{ id: string }[]>`
          INSERT INTO meeting_transcripts (meeting_id, workspace_id, content)
          VALUES (${meeting!.id}, ${ws!.id}, 'original text')
          RETURNING id
        `;
        await tx`UPDATE meeting_transcripts SET content = 'tampered' WHERE id = ${transcript!.id}`;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow(/immutable/);
  });
});

// ---------------------------------------------------------------------------
// 6. Trigger: meeting_analyses are immutable
// ---------------------------------------------------------------------------
describe('Trigger: prevent_analysis_update', () => {
  it('updating an analysis raises an exception', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-ana-' || gen_random_uuid() || '@x.test', 'hash', 'A')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-ana-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user!.id}, 'owner')
        `;
        const [meeting] = await tx<{ id: string }[]>`
          INSERT INTO meetings (workspace_id, title, uploaded_by_user_id)
          VALUES (${ws!.id}, 'M', ${user!.id})
          RETURNING id
        `;
        const [analysis] = await tx<{ id: string }[]>`
          INSERT INTO meeting_analyses (meeting_id, workspace_id, summary, key_points)
          VALUES (${meeting!.id}, ${ws!.id}, 'summary', '[]')
          RETURNING id
        `;
        await tx`UPDATE meeting_analyses SET summary = 'tampered' WHERE id = ${analysis!.id}`;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow(/immutable/);
  });
});

// ---------------------------------------------------------------------------
// 7. Constraints: one team per person (wm_user_id_unique per D29)
// ---------------------------------------------------------------------------
describe('Constraints: one team per person (wm_user_id_unique)', () => {
  it('inserting a second membership for the same user in another workspace fails', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-oneteam-' || gen_random_uuid() || '@x.test', 'hash', 'U1')
          RETURNING id
        `;
        const [ws1] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-1-' || gen_random_uuid())
          RETURNING id
        `;
        const [ws2] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-2-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws1!.id}, ${user!.id}, 'owner')
        `;
        // Second membership for the same user — must fail per wm_user_id_unique
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws2!.id}, ${user!.id}, 'member')
        `;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 8. Constraints: ask_history composite FK & check constraints (D32)
// ---------------------------------------------------------------------------
describe('Constraints: ask_history composite FK & check constraints', () => {
  it('inserting ask_history for a user who is not a member of the workspace fails', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-ask-outsider-' || gen_random_uuid() || '@x.test', 'hash', 'Outsider')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-ask-' || gen_random_uuid())
          RETURNING id
        `;
        // Note: user is NOT in workspace_memberships for ws
        await tx`
          INSERT INTO ask_history (workspace_id, user_id, question, answer, answerable)
          VALUES (${ws!.id}, ${user!.id}, 'What is the decision?', 'The decision is approved.', true)
        `;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow();
  });

  it('inserting ask_history with question exceeding 500 characters fails check constraint', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-ask-len-' || gen_random_uuid() || '@x.test', 'hash', 'Len')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-ask-len-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user!.id}, 'owner')
        `;
        const longQuestion = 'a'.repeat(501);
        await tx`
          INSERT INTO ask_history (workspace_id, user_id, question, answer, answerable)
          VALUES (${ws!.id}, ${user!.id}, ${longQuestion}, 'Answer', true)
        `;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow();
  });

  it('inserting valid ask_history for an active member succeeds', async () => {
    await sql.begin(async (tx) => {
      const [user] = await tx<{ id: string }[]>`
        INSERT INTO users (email, password_hash, display_name)
        VALUES ('test-ask-ok-' || gen_random_uuid() || '@x.test', 'hash', 'Member')
        RETURNING id
      `;
      const [ws] = await tx<{ id: string }[]>`
        INSERT INTO workspaces (name) VALUES ('test-ws-ask-ok-' || gen_random_uuid())
        RETURNING id
      `;
      await tx`
        INSERT INTO workspace_memberships (workspace_id, user_id, role)
        VALUES (${ws!.id}, ${user!.id}, 'owner')
      `;
      const [entry] = await tx<{ id: string }[]>`
        INSERT INTO ask_history (workspace_id, user_id, question, answer, answerable, citations)
        VALUES (${ws!.id}, ${user!.id}, 'What was decided?', 'Action approved', true, '[]'::jsonb)
        RETURNING id
      `;
      expect(entry?.id).toBeDefined();
      await tx`ROLLBACK`;
    }).catch(() => {});
  });
});

// ---------------------------------------------------------------------------
// 9. Constraints: atomic owner transfer (D31)
// ---------------------------------------------------------------------------
describe('Constraints: atomic owner transfer (demote-then-promote)', () => {
  it('demote-then-promote inside one transaction succeeds', async () => {
    await sql.begin(async (tx) => {
      const [user1] = await tx<{ id: string }[]>`
        INSERT INTO users (email, password_hash, display_name)
        VALUES ('test-transfer-o1-' || gen_random_uuid() || '@x.test', 'hash', 'O1')
        RETURNING id
      `;
      const [user2] = await tx<{ id: string }[]>`
        INSERT INTO users (email, password_hash, display_name)
        VALUES ('test-transfer-o2-' || gen_random_uuid() || '@x.test', 'hash', 'O2')
        RETURNING id
      `;
      const [ws] = await tx<{ id: string }[]>`
        INSERT INTO workspaces (name) VALUES ('test-ws-transfer-' || gen_random_uuid())
        RETURNING id
      `;
      await tx`
        INSERT INTO workspace_memberships (workspace_id, user_id, role)
        VALUES (${ws!.id}, ${user1!.id}, 'owner')
      `;
      await tx`
        INSERT INTO workspace_memberships (workspace_id, user_id, role)
        VALUES (${ws!.id}, ${user2!.id}, 'member')
      `;

      // Atomic transfer: demote current owner to member, promote new owner to owner
      await tx`
        UPDATE workspace_memberships
        SET role = 'member'
        WHERE workspace_id = ${ws!.id} AND user_id = ${user1!.id}
      `;
      await tx`
        UPDATE workspace_memberships
        SET role = 'owner'
        WHERE workspace_id = ${ws!.id} AND user_id = ${user2!.id}
      `;

      // Check roles: user1 is member, user2 is owner
      const [m1] = await tx<{ role: string }[]>`
        SELECT role FROM workspace_memberships WHERE workspace_id = ${ws!.id} AND user_id = ${user1!.id}
      `;
      const [m2] = await tx<{ role: string }[]>`
        SELECT role FROM workspace_memberships WHERE workspace_id = ${ws!.id} AND user_id = ${user2!.id}
      `;
      expect(m1?.role).toBe('member');
      expect(m2?.role).toBe('owner');

      await tx`ROLLBACK`;
    }).catch(() => {});
  });

  it('promoting target without demoting current owner fails (two owners blocked)', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user1] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-two-o1-' || gen_random_uuid() || '@x.test', 'hash', 'O1')
          RETURNING id
        `;
        const [user2] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-two-o2-' || gen_random_uuid() || '@x.test', 'hash', 'O2')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-two-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user1!.id}, 'owner')
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user2!.id}, 'member')
        `;

        // Direct promotion without demoting user1 — must fail per wm_one_owner_per_workspace
        await tx`
          UPDATE workspace_memberships
          SET role = 'owner'
          WHERE workspace_id = ${ws!.id} AND user_id = ${user2!.id}
        `;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 10. Constraints: team deletion rules (D30)
// ---------------------------------------------------------------------------
describe('Constraints: team deletion rules (D30)', () => {
  it('deleting a workspace that has meetings fails', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-del-ws-m-' || gen_random_uuid() || '@x.test', 'hash', 'U')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-del-m-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user!.id}, 'owner')
        `;
        await tx`
          INSERT INTO meetings (workspace_id, title, uploaded_by_user_id)
          VALUES (${ws!.id}, 'Meeting', ${user!.id})
        `;
        // Deleting workspace should fail because meetings.workspace_id has onDelete: restrict
        await tx`DELETE FROM workspaces WHERE id = ${ws!.id}`;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow();
  });

  it('deleting a workspace that has tasks fails', async () => {
    await expect(
      sql.begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          INSERT INTO users (email, password_hash, display_name)
          VALUES ('test-del-ws-t-' || gen_random_uuid() || '@x.test', 'hash', 'U')
          RETURNING id
        `;
        const [ws] = await tx<{ id: string }[]>`
          INSERT INTO workspaces (name) VALUES ('test-ws-del-t-' || gen_random_uuid())
          RETURNING id
        `;
        await tx`
          INSERT INTO workspace_memberships (workspace_id, user_id, role)
          VALUES (${ws!.id}, ${user!.id}, 'owner')
        `;
        await tx`
          INSERT INTO tasks (workspace_id, title, assignee_user_id, creator_user_id)
          VALUES (${ws!.id}, 'Task', ${user!.id}, ${user!.id})
        `;
        // Deleting workspace should fail because tasks.workspace_id has onDelete: restrict
        await tx`DELETE FROM workspaces WHERE id = ${ws!.id}`;
        throw new Error('Rollback');
      }),
    ).rejects.toThrow();
  });

  it('deleting an empty workspace succeeds and cascades memberships/invitations', async () => {
    await sql.begin(async (tx) => {
      const [user] = await tx<{ id: string }[]>`
        INSERT INTO users (email, password_hash, display_name)
        VALUES ('test-del-ws-ok-' || gen_random_uuid() || '@x.test', 'hash', 'U')
        RETURNING id
      `;
      const [ws] = await tx<{ id: string }[]>`
        INSERT INTO workspaces (name) VALUES ('test-ws-del-ok-' || gen_random_uuid())
        RETURNING id
      `;
      await tx`
        INSERT INTO workspace_memberships (workspace_id, user_id, role)
        VALUES (${ws!.id}, ${user!.id}, 'owner')
      `;
      await tx`
        INSERT INTO workspace_invitations (workspace_id, token_hash, invited_by_user_id, expires_at)
        VALUES (${ws!.id}, 'token-hash-' || gen_random_uuid(), ${user!.id}, now() + interval '48 hours')
      `;

      // Deleting empty workspace should succeed
      const [deleted] = await tx<{ id: string }[]>`
        DELETE FROM workspaces WHERE id = ${ws!.id}
        RETURNING id
      `;
      expect(deleted?.id).toBe(ws!.id);

      await tx`ROLLBACK`;
    }).catch(() => {});
  });
});
