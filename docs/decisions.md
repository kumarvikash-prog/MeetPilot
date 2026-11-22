# MeetPilot — Decisions Log

One line per non-obvious decision an agent or developer makes ("Chose X over Y because Z"). No heavy ADR process.

- D1: Superseded by D29. (Was: a user can belong to several workspaces.) Roles stay: Owner and Member, exactly one owner per team.
- D2: Superseded by D29. (Was: the workspace ID is in the URL.) The team is never in the URL; Express finds it from the caller's membership.
- D3: Authentication uses a 15-minute HS256 JWT access token (jose, memory-only in SPA, identity claims only) plus a 30-day revocable refresh token (32 random bytes as HttpOnly/Secure/SameSite=Strict cookie scoped to /api/v1/auth, SHA-256 hash in refresh_tokens table) with Argon2id password hashing (minimum 8 characters).
- D4: Task rules per §5.1: Owner creates tasks for any member, Member for themselves only; every task has an assignee.
- D5: Task deletion (one rule): Owner can delete any task; Member can delete only a task they created and that is still assigned to them.
- D6: Invitations are bearer links with SHA-256 token hash storage, 48-hour expiration, and single-use acceptance without email matching.
- D7: Meetings cannot be deleted (unconditional DB trigger blocks deletion) and cannot be re-analysed.
- D8: Uploads are processed through Express with extension/size/token validation, stored in Cloudflare R2, creating meeting and job in one transaction.
- D9: Direct Cloudflare R2 access via AWS S3 SDK with a single bucket-scoped API token; private bucket with no public URL.
- D10: Single background job worker runs in-process inside Express; interrupted jobs on boot are marked failed; retry re-runs remaining steps.
- D11: Pipeline stages are extracting -> analyzing -> indexing; retries skip already-persisted stages.
- D12: Meeting status is Completed only after all stages including search indexing succeed; UI reflects partial completion transparently.
- D13: Action items and decisions require source excerpts verified against the transcript text ignoring case and collapsed whitespace.
- D14: AI analysis never creates tasks directly and leaves suggested owners as unassigned text.
- D15: Transcripts exceeding MAX_TRANSCRIPT_TOKENS are rejected with TRANSCRIPT_TOO_LONG rather than silently truncated.
- D16: Embeddings use gemini-embedding-001 at 1536 dimensions with paragraph-aware chunking (500-800 tokens, 100 overlap).
- D17: Superseded by D32. (Was: Ask is stateless and nothing is stored.)
- D18: Express executes retrieval SQL via pgvector cosine distance and similarity calculation; FastAPI only answers grounded in provided sources.
- D19: Due dates are plain calendar dates with "today" and "overdue" evaluated in Asia/Kolkata timezone.
- D20: Express rate limits endpoints with stricter rules on auth, uploads, and AI queries.
- D21: Schema migrations use Drizzle Kit generated migrations applied manually against Neon direct connection.
- D22: No automated uptime pinger to avoid exhausting Render free-tier monthly hours.
- D23: Meeting processing status, stage, and errors are served as part of the meeting detail response.
- D24: FastAPI service enforces request-body size limits, rate limiting, and never logs transcript text or API keys.
- D25: Single Neon database without branching used across dev, tests, and production, with test data isolated via test-prefixed IDs.
- D26: Consequences of JWT auth: unrevocable access tokens until 15m expiry, non-rotated refresh tokens, Origin check on refresh/logout for CSRF, and Express->FastAPI link stays a shared key.
- D27: Python tooling uses uv exclusively (pyproject.toml, uv.lock, .python-version pinned to 3.12); no pip install, requirements.txt, or manual venv.
- D28: Superseded by D29. (The repo's earlier decisions recorded an active workspace kept in localStorage; remove that and the code behind it in 2R.5.)
- D29: One team per person. Every user is in at most one team and teams are fully isolated; no team switcher, no team ID in URLs, no team ID in browser; Express finds team from caller's membership via requireAuth then requireTeam. Internal DB tables and code keep workspaces, workspace_memberships, workspace_invitations, and workspace_id.
- D30: Creating, joining, replacing, and deleting a team: Create team when no team; accept invite when no team; replace empty team (atomic conditional claim + delete empty team rows); delete empty team only if sole member with no meetings and no tasks.
- D31: Ownership transfer: Owner may transfer ownership to an existing member in one transaction (lock team, check member, demote owner to member, promote target to owner).
- D32: Ask history (supersedes D17): Every successful ask is saved in ask_history table (14th table); history is strictly private to the asker (user_id = caller, workspace_id = team); flat list with limit/offset and delete-own.
- D33: LangChain boundary (inside FastAPI only): Gemini chat model, prompt templates, structured output, RAG answer generation.
- D34: Analysis graph (LangGraph) inside /analyze only: 4 nodes (extract, verify, repair, finalize) with one conditional edge for bounded evidence repair.
- D35: Evaluation and Phase 2: Evaluation script measures evidence match/support rates; Phase 2 (section-based parallel extraction) is not built now.
- D36: Action-item states: pending, approved, rejected; converted is when a task references it (UNIQUE tasks.source_action_item_id).
