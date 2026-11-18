# MeetPilot — Decisions Log

One line per non-obvious decision an agent or developer makes ("Chose X over Y because Z"). No heavy ADR process.

- D1: Workspace is the tenant boundary; users can belong to multiple workspaces with roles Owner or Member (single owner).
- D2: Workspace is scoped in the URL `/api/v1/workspaces/:workspaceId/...`; non-members receive 404 to prevent workspace existence leak.
- D3: Authentication uses a 15-minute HS256 JWT access token (jose, memory-only in SPA, identity claims only) plus a 30-day revocable refresh token (32 random bytes as HttpOnly/Secure/SameSite=Strict cookie scoped to /api/v1/auth, SHA-256 hash in refresh_tokens table) with Argon2id password hashing.
- D4: Task creation allows Owner to assign to any member; Members can only assign tasks to themselves.
- D5: Task deletion allows Owner to delete any task; Members can only delete tasks they created that remain assigned to them.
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
- D17: Ask Meetings is stateless: question in, answer with citations out, no saved conversation history in MVP.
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
- D28: Active workspace selection in the frontend persists solely the selected workspace UUID in localStorage, defaulting to the first joined workspace, and never persists tokens or auth credentials.
