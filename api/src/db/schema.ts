import { sql } from 'drizzle-orm';
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  timestamp,
  integer,
  date,
  jsonb,
  unique,
  uniqueIndex,
  index,
  foreignKey,
  customType,
  check,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// pgvector custom type (Drizzle has no built-in; this generates vector(N) DDL)
// ---------------------------------------------------------------------------
const vectorType = customType<{
  data: number[];
  config: { dimensions: number };
  driverData: string;
}>({
  dataType(config) {
    return `vector(${config?.dimensions ?? 1536})`;
  },
  fromDriver(value: string): number[] {
    return JSON.parse(value);
  },
  toDriver(value: number[]): string {
    return `[${value.join(',')}]`;
  },
});

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------
export const processingStatusEnum = pgEnum('processing_status', [
  'queued',
  'processing',
  'completed',
  'failed',
]);

export const jobStatusEnum = pgEnum('job_status', [
  'queued',
  'processing',
  'completed',
  'failed',
]);

// D11: exactly three pipeline stages
export const jobStageEnum = pgEnum('job_stage', [
  'extracting',
  'analyzing',
  'indexing',
]);

// D5: no 'cancelled' (removed per §4.1)
export const taskStatusEnum = pgEnum('task_status', [
  'todo',
  'in_progress',
  'completed',
]);

export const taskPriorityEnum = pgEnum('task_priority', [
  'low',
  'medium',
  'high',
]);

// D14: AI never converts items to tasks; pending → approved/rejected by humans
export const actionItemStatusEnum = pgEnum('action_item_status', [
  'pending',
  'approved',
  'rejected',
]);

export const workspaceRoleEnum = pgEnum('workspace_role', ['owner', 'member']);

// ---------------------------------------------------------------------------
// Table 1: users
// ---------------------------------------------------------------------------
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Table 2: workspaces (must precede workspace_memberships)
// ---------------------------------------------------------------------------
export const workspaces = pgTable('workspaces', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Table 3: workspace_memberships
// UNIQUE(workspace_id, user_id) makes the pair a valid FK target for composite keys.
// Partial unique index on (workspace_id) WHERE role='owner' enforces D1 (exactly one owner).
// ---------------------------------------------------------------------------
export const workspaceMemberships = pgTable(
  'workspace_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: workspaceRoleEnum('role').notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    // D29: One team per person
    uniqueUser: unique('wm_user_id_unique').on(table.userId),
    // Enables composite FK references from other tables
    uniqueUserWorkspace: unique('wm_user_workspace_unique').on(
      table.userId,
      table.workspaceId,
    ),
    // D1: exactly one owner per workspace (§4.2)
    oneOwnerPerWorkspace: uniqueIndex('wm_one_owner_per_workspace')
      .on(table.workspaceId)
      .where(sql`role = 'owner'`),
  }),
);

// ---------------------------------------------------------------------------
// Table 4: refresh_tokens (D3 — replaces sessions)
// ---------------------------------------------------------------------------
export const refreshTokens = pgTable('refresh_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  // Only the SHA-256 hash is stored, never the raw token (D3)
  tokenHash: text('token_hash').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

// ---------------------------------------------------------------------------
// Table 5: workspace_invitations (D6 — bearer links, no email column per §4.1)
// ---------------------------------------------------------------------------
export const workspaceInvitations = pgTable(
  'workspace_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    // Only the hash is stored (D6)
    tokenHash: text('token_hash').notNull().unique(),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedByUserId: uuid('accepted_by_user_id').references(() => users.id),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    workspaceIdx: index('wi_workspace_idx').on(table.workspaceId),
  }),
);

// ---------------------------------------------------------------------------
// Table 6: meetings
// Composite FK: uploaded_by_user_id + workspace_id → workspace_memberships
// ---------------------------------------------------------------------------
export const meetings = pgTable(
  'meetings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    uploadedByUserId: uuid('uploaded_by_user_id').notNull(),
    processingStatus: processingStatusEnum('processing_status').notNull().default('queued'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    // Set by trigger when processing_status transitions to 'completed'
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => ({
    // Only uploader must be a workspace member; validates tenant isolation
    uploaderMemberFk: foreignKey({
      columns: [table.uploadedByUserId, table.workspaceId],
      foreignColumns: [workspaceMemberships.userId, workspaceMemberships.workspaceId],
    }).onDelete('restrict'),
    workspaceIdx: index('meetings_workspace_idx').on(table.workspaceId),
  }),
);

// ---------------------------------------------------------------------------
// Table 7: meeting_transcripts (immutable — no updated_at; trigger blocks UPDATE)
// ---------------------------------------------------------------------------
export const meetingTranscripts = pgTable(
  'meeting_transcripts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // One transcript per meeting (D7: cannot re-analyse)
    meetingId: uuid('meeting_id')
      .notNull()
      .unique()
      .references(() => meetings.id, { onDelete: 'restrict' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'restrict' }),
    content: text('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
);

// ---------------------------------------------------------------------------
// Table 8: meeting_analyses (immutable — no updated_at; trigger blocks UPDATE)
// No risks column (removed per §4.1)
// ---------------------------------------------------------------------------
export const meetingAnalyses = pgTable(
  'meeting_analyses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // One analysis per meeting (D7)
    meetingId: uuid('meeting_id')
      .notNull()
      .unique()
      .references(() => meetings.id, { onDelete: 'restrict' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'restrict' }),
    summary: text('summary').notNull(),
    keyPoints: jsonb('key_points').notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
);

// ---------------------------------------------------------------------------
// Table 9: decisions (evidence columns per D13; no char-offset columns per §4.1)
// ---------------------------------------------------------------------------
export const decisions = pgTable(
  'decisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    meetingId: uuid('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'restrict' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    description: text('description'),
    sourceExcerpt: text('source_excerpt').notNull(),
    // D13: Python checks the excerpt against transcript text
    evidenceVerified: boolean('evidence_verified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    meetingIdx: index('decisions_meeting_idx').on(table.meetingId),
  }),
);

// ---------------------------------------------------------------------------
// Table 10: action_items
// assigned_user_id is nullable (item may have no proposed assignee yet).
// Composite FK is only enforced by Postgres when assigned_user_id is non-null.
// ---------------------------------------------------------------------------
export const actionItems = pgTable(
  'action_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    meetingId: uuid('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'restrict' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    description: text('description'),
    // D14: raw text from AI, never auto-resolved to a user
    suggestedOwnerText: text('suggested_owner_text'),
    // Nullable: set during human review; composite FK ensures they're a member
    assignedUserId: uuid('assigned_user_id'),
    dueDate: date('due_date'),
    priority: taskPriorityEnum('priority').notNull().default('medium'),
    status: actionItemStatusEnum('status').notNull().default('pending'),
    sourceExcerpt: text('source_excerpt').notNull(),
    evidenceVerified: boolean('evidence_verified').notNull().default(false),
    // Original AI output frozen forever; editing does not change this (D14)
    aiOriginal: jsonb('ai_original').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    // FK only fires when assigned_user_id is non-null (Postgres standard behaviour)
    assigneeMemberFk: foreignKey({
      columns: [table.assignedUserId, table.workspaceId],
      foreignColumns: [workspaceMemberships.userId, workspaceMemberships.workspaceId],
    }).onDelete('restrict'),
    meetingIdx: index('action_items_meeting_idx').on(table.meetingId),
  }),
);

// ---------------------------------------------------------------------------
// Table 11: tasks
// D4/D5 rules enforced in permissions.ts; DB enforces assignee/creator membership.
// source_action_item_id UNIQUE → one task per action item (D§5.1 idempotent convert).
// ---------------------------------------------------------------------------
export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'restrict' }),
    // NULL for manually created tasks; UNIQUE enforces one task per item (§4.2)
    sourceActionItemId: uuid('source_action_item_id').unique().references(
      () => actionItems.id,
      { onDelete: 'restrict' },
    ),
    sourceMeetingId: uuid('source_meeting_id').references(
      () => meetings.id,
      { onDelete: 'restrict' },
    ),
    title: text('title').notNull(),
    description: text('description'),
    // Both assignee and creator must be workspace members (composite FKs below)
    assigneeUserId: uuid('assignee_user_id').notNull(),
    creatorUserId: uuid('creator_user_id').notNull(),
    status: taskStatusEnum('status').notNull().default('todo'),
    priority: taskPriorityEnum('priority').notNull().default('medium'),
    dueDate: date('due_date'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    assigneeMemberFk: foreignKey({
      columns: [table.assigneeUserId, table.workspaceId],
      foreignColumns: [workspaceMemberships.userId, workspaceMemberships.workspaceId],
    }).onDelete('restrict'),
    creatorMemberFk: foreignKey({
      columns: [table.creatorUserId, table.workspaceId],
      foreignColumns: [workspaceMemberships.userId, workspaceMemberships.workspaceId],
    }).onDelete('restrict'),
    workspaceIdx: index('tasks_workspace_idx').on(table.workspaceId),
    assigneeIdx: index('tasks_assignee_idx').on(table.assigneeUserId),
  }),
);

// ---------------------------------------------------------------------------
// Table 12: ai_jobs (D10 — no lease/backoff/attempt columns per §4.1)
// ---------------------------------------------------------------------------
export const aiJobs = pgTable(
  'ai_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    meetingId: uuid('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'restrict' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'restrict' }),
    status: jobStatusEnum('status').notNull().default('queued'),
    // Null before first step starts; set to current stage while running / when it fails
    stage: jobStageEnum('stage'),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    meetingIdx: index('ai_jobs_meeting_idx').on(table.meetingId),
    statusIdx: index('ai_jobs_status_idx').on(table.status),
  }),
);

// ---------------------------------------------------------------------------
// Table 13: meeting_chunks (D16 — 1536-dim vectors for pgvector)
// No char-offset columns (removed per §4.1).
// ---------------------------------------------------------------------------
export const meetingChunks = pgTable(
  'meeting_chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    meetingId: uuid('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'restrict' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'restrict' }),
    chunkIndex: integer('chunk_index').notNull(),
    content: text('content').notNull(),
    // D16: 1536-dimensional embedding (gemini-embedding-001)
    embedding: vectorType('embedding', { dimensions: 1536 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    // One chunk per index position per meeting
    uniqueChunkPerMeeting: uniqueIndex('mc_meeting_chunk_unique').on(
      table.meetingId,
      table.chunkIndex,
    ),
    meetingIdx: index('mc_meeting_idx').on(table.meetingId),
    workspaceIdx: index('mc_workspace_idx').on(table.workspaceId),
  }),
);

// ---------------------------------------------------------------------------
// Table 14: ask_history (D32 — Q&A citation history private to asker)
// Composite FK: (user_id, workspace_id) → workspace_memberships guarantees member-only rows
// ---------------------------------------------------------------------------
export const askHistory = pgTable(
  'ask_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    question: text('question').notNull(),
    answer: text('answer').notNull(),
    answerable: boolean('answerable').notNull(),
    citations: jsonb('citations').notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    // Question length must be between 1 and 500 characters
    questionLengthCheck: check(
      'ask_history_question_length',
      sql`char_length("question") >= 1 AND char_length("question") <= 500`,
    ),
    // Composite FK ensures entry belongs to an active team member (D32)
    memberFk: foreignKey({
      columns: [table.userId, table.workspaceId],
      foreignColumns: [workspaceMemberships.userId, workspaceMemberships.workspaceId],
    }).onDelete('cascade'),
    // Primary index for user history retrieval (newest first per D32)
    workspaceUserCreatedIdx: index('ask_history_workspace_user_created_idx').on(
      table.workspaceId,
      table.userId,
      table.createdAt.desc(),
    ),
  }),
);
