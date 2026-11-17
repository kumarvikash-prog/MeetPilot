# MeetPilot — Implementation Plan

**Project:** MeetPilot, a personal portfolio project · **Owner:** Vikash · **Date:** 14 November 2026
**Based on:** *MeetPilot Simplified Implementation Guidelines* (your scope document). This plan replaces all earlier drafts; where an earlier draft disagrees with this file, this file wins.

**Building with AI agents:** the project is built with Codex and Antigravity . Their rules, the skills to install, the design quality policy and the per-step loop are in **§11** and **Appendix E**.

**Guiding principle:** build it properly, but do not overengineer it. The goal is a complete, understandable, demonstrable app: backend and database design, authentication and authorization, AI extraction, RAG with citations, and a working deployment. Add anything else only when the working app shows a real need.

---

## 1. Scope

### 1.1 What MeetPilot does
A member uploads a transcript (TXT first, PDF later). The app produces a summary, key points, decisions and **proposed** action items, each with a quote from the transcript as evidence. People approve, edit or reject the proposals and convert approved ones into tasks. The workspace manages tasks together, and anyone can ask a question across the workspace's meetings and get an answer with citations.

### 1.2 In the first version

| Area | Decision |
|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS |
| Backend | Express + TypeScript (everything except AI), FastAPI + Python (AI only) |
| Database | Neon PostgreSQL + pgvector |
| File storage | Cloudflare R2, used directly through the S3 SDK |
| LLM | Gemini (analysis and answers); Gemini embeddings |
| Auth | Email + password (Argon2id); **JWT access token + revocable refresh token** |
| Workspace | Owner and Member roles; bearer-link invitations (48 h, single use); basic member list |
| Meetings | Upload TXT; PDF added after TXT works (Step 9) |
| AI analysis | Summary, key points, decisions, action items |
| Review | Approve, reject, edit proposed action items |
| Tasks | Create, assign, update status, delete, list |
| Ask Meetings | One question → answer with citations (nothing saved) |
| Processing | One background worker, status stored in PostgreSQL, Retry button |
| Tests | A small set: security, authorization, database integrity, AI checks |
| Deployment | Render + Neon + Cloudflare R2 |

### 1.3 Not in the first version

Risks extraction · workspace dashboard · task board · transcript search and highlighting · relative-date resolution · duplicate-upload detection · lease/heartbeat/backoff job machinery · storage abstraction · signed internal tokens · member removal, leaving and ownership transfer · email verification and password reset · invitation emails · audit trail · usage ledger · daily upload caps and AI kill switch · saved chat history and demo workspace · drag-and-drop · advanced task filtering and sorting · workspace timezones · custom test runners, gate sign-offs, migration manifests · automated CI (optional later).

### 1.4 Non-negotiable (kept even though everything else is simple)
Password hashing · JWT authentication · server-side authorization · workspace isolation · foreign keys and constraints · input validation · private file storage · human approval of AI action items · idempotent task conversion · RAG citations · visible AI errors with Retry · basic tests for authorization and the critical flows.

### 1.5 Done means
You can register, create a workspace, invite a second account by link, upload a TXT transcript, watch it process, review and convert action items into tasks, manage tasks, ask a question and see cited passages, and it runs on Render with a README that explains setup and limitations.

---

## 2. Architecture

**Decision: Option A, Express + FastAPI**, kept from your earlier choice because it shows both Node backend work and Python AI work. If finishing fast matters more, FastAPI-only (Option B) removes one deployment, the shared secret and the cross-service calls, roughly 10–15 h by my estimate. Decide **before Step 1** and don't change it afterwards.

```text
Browser (React, served by Express — same origin)
        │ HTTPS · Authorization: Bearer <JWT>  (+ HttpOnly refresh cookie on /auth)
        ▼
Express + TypeScript ──► Neon PostgreSQL + pgvector
   │   (auth, workspaces, tasks,      (all application data)
   │    uploads, job worker, SQL)
   ├──► Cloudflare R2   (private bucket: original transcripts)
   │
   └──► FastAPI (AI only) ──► Gemini API
        shared secret header; no database, no R2
```

**FastAPI is a stateless AI function service.** It never touches the database or R2. Express sends text in and gets JSON back, and Express does every read and write. This removes a second database role, a second R2 token and the single-writer rules.

| Component | Does | Must not |
|---|---|---|
| **React** | UI, form validation, routing, keeps the access token in memory and refreshes it | Hold secrets; be the only place a rule is enforced |
| **Express** | Auth (issues and verifies JWTs, manages refresh tokens), authorization, all DB and R2 access, upload handling, job worker, retrieval SQL, calling FastAPI | Call Gemini directly; trust a user or workspace ID from the request body |
| **FastAPI** | Analysis, evidence checks, chunking, embeddings, answer generation, PDF text extraction (Step 9) | Be reachable without the shared secret; know about users or permissions |
| **Postgres** | Records, constraints, triggers, vectors | Hold business policy |
| **R2** | Original files | Be public |

**Express ↔ FastAPI:** every FastAPI route except `/health` requires the header `X-AI-Key: <AI_SERVICE_KEY>` (a long random value in both services' env). FastAPI compares it in constant time and returns 401 otherwise. `/docs` is disabled in production. Because FastAPI holds no database or R2 credentials, a leaked key cannot expose stored data, but it would let someone call the AI endpoints and burn your Gemini quota. So FastAPI also enforces request-size limits and a basic rate limit, never logs the key or transcript text (D24), and you keep a Gemini spending alert. The key identifies Express as a service; it says nothing about which user is asking.

### 2.1 Repository layout
```text
meetpilot/
  web/    React + Vite + TS
  api/    Express + TS (serves the web build; Drizzle schema and migrations live in api/src/db)
  ai/     FastAPI (Python 3.12, managed with uv: pyproject.toml, uv.lock, .python-version) + pytest + eval script
  README.md  .env.example
  AGENTS.md            rules for AI coding agents (Appendix E.1)
  PRODUCT.md DESIGN.md design memory written by Impeccable (§11.3)
  docs/PLAN.md         a copy of this plan;  docs/decisions.md  one-line decisions log
  .agents/skills/      installed agent skills, committed (§11.1)
```
Validation schemas (Zod) live in `api/`; the web app has simple mirrored checks. The permission rules live in one file, `api/src/permissions.ts`.

---

## 3. Decisions

| ID | Decision |
|---|---|
| D1 | Workspace is the tenant. A user can belong to several workspaces. Two roles, **Owner** and **Member**; exactly one owner per workspace. |
| D2 | The workspace is in the URL: `/api/v1/workspaces/:workspaceId/...`. A non-member gets **404** (no existence leak). |
| D3 | **Authentication: JWT access token plus a revocable refresh token.** **Access token:** a signed JWT (HS256 with the `jose` library; `JWT_SECRET`, at least 32 random bytes), valid **15 minutes**, with only the claims `sub` (user id), `iat`, `exp`, `iss`, `aud`. **No role, workspace or permission claims:** membership and role are read from the database on every request, so changes take effect at once. Verification always pins the algorithm and checks signature, `exp`, `iss` and `aud`. It travels in the `Authorization: Bearer` header and the SPA keeps it **in memory only** (never `localStorage` or `sessionStorage`). **Refresh token:** 32 random bytes (not a JWT), set by Express as an `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to the path `/api/v1/auth`, valid 30 days; only its SHA-256 hash is stored in `refresh_tokens`. `POST /auth/refresh` exchanges it for a new access token. The SPA calls it on page load and whenever an API call returns 401 `TOKEN_EXPIRED` (one refresh in flight at a time, then retry the request once). **Logout** deletes the refresh-token row and clears the cookie; a **password change** deletes all of that user's refresh tokens. **Passwords:** Argon2id, minimum 10 characters; login errors are generic. |
| D26 | **Consequences of D3, accepted on purpose.** (1) An access token cannot be revoked: after logout or a password change an already-issued token still works until it expires (at most 15 minutes). (2) Refresh tokens are not rotated (rotation races between browser tabs and needs reuse detection); a stolen refresh cookie is valid until logout, a password change or 30 days. (3) **CSRF:** ordinary API calls use the Authorization header, which another site cannot attach, so they need no CSRF defence. The only cookie-based routes, `/auth/refresh` and `/auth/logout`, require `Origin` to equal `APP_BASE_URL` on top of `SameSite=Strict`. (4) The **internal Express → FastAPI link stays a shared key** (D24), not a JWT, because it authenticates one service to another, not users. |
| D4 | **Task rules** per §5.1. One creation rule: the owner creates tasks for any member, a member for themselves only. Every task has an assignee. |
| D5 | **Task deletion (one rule):** the Owner can delete any task; a Member can delete only a task they created **and that is still assigned to them**. Statuses: `todo`, `in_progress`, `completed`. |
| D6 | **Invitations are bearer links.** The owner clicks "Create invite link"; the app generates a cryptographically random token, shows the link once, and stores only the token's hash. **Whoever holds the link and has an account can join as a Member**, so the owner treats it like a password and shares it privately. The link is **single-use** (invalid after acceptance), **expires after 48 hours**, and can be revoked. There is no email on the invitation and no email matching, because without email verification a matching check proves nothing (anyone can register that address). Verified-email invitations are a later feature. Operations: create, list, accept, revoke. |
| D7 | **Meetings cannot be deleted** (no route; a DB trigger also blocks it) and **cannot be re-analysed**. Any member can rename a meeting or retry a failed one. |
| D8 | **Upload:** through Express; check extension and file size (default 5 MB, `MAX_UPLOAD_BYTES`); a TXT must be valid UTF-8 text with no NUL bytes; **then check the transcript length limit of D15** before storing anything. Store the file in R2 (`workspaces/{workspaceId}/meetings/{meetingId}/original.txt`), then create the meeting and its job in one transaction. No duplicate detection. |
| D9 | **R2 directly** through `@aws-sdk/client-s3`, **one** bucket-scoped API token used only by Express, private bucket, no public URL. |
| D10 | **Background job:** a row in `ai_jobs` (`status`, `stage`, `error`). Explicit rules: (1) the worker starts when Express starts; (2) on startup it first marks any job left in `processing` as `failed` ("Interrupted by a restart"), then processes jobs still `queued`; (3) **only one Express instance may run** (do not scale the service beyond one instance, which is also what makes rule 2 safe); (4) the worker handles one job at a time and wraps every job in try/catch, marking the job `failed` with the error and stage on any exception; (5) the user can always press Retry on a failed job; (6) a job is never assumed to finish uninterrupted. No leases, heartbeats, backoff or concurrent workers. Known limitation: if Render stops the service mid-job (deploy, crash, or an idle spin-down), that job fails and needs a Retry. While someone has the meeting page open, its status polling keeps the service awake; document the rest in the README. |
| D11 | **Pipeline and retry:** three steps (extract → analyse → index). **Retry re-runs the pipeline, and each step first checks whether its output already exists and skips itself if so.** That keeps retries free of duplicates without per-stage resume machinery, and it never calls Gemini again for analysis that is already saved. |
| D12 | **A meeting is "Completed" only when all three steps are done** (indexing included). If analysis is saved but indexing is not, the page says "Analysis ready — search indexing not finished", shows the analysis, and Ask ignores the meeting. A failure at the indexing step is shown differently from a failure at extraction or analysis (§5.3). |
| D13 | **Evidence:** every decision and action item stores a short `source_excerpt`; Python checks that it occurs in the transcript (after collapsing whitespace and ignoring case) and sets `evidence_verified`. Unverified quotes are kept and shown with an "unverified" label. No character offsets in the UI, no highlighting. |
| D14 | **AI never invents:** owner stays as text (`suggested_owner_text`) and is never turned into an assignment; due date is filled only when an explicit calendar date is stated, otherwise empty; nothing becomes a task without a person approving and converting it. |
| D15 | **Analysis call:** Gemini structured output, Pydantic validation, **one** retry on invalid output. The transcript is passed as untrusted data and goes in one call. **A file-size limit does not guarantee it fits the model's context** (5 MB of text can be over a million tokens), so there is a separate **`MAX_TRANSCRIPT_TOKENS`** limit (default 100,000, deliberately conservative; set the real value in Step 5a after checking the chosen model's context window and leaving room for the prompt and output). Express makes a cheap estimate (characters ÷ 3) before storing the upload; FastAPI makes the real count with the model's token-counting call (confirm it exists) before calling Gemini. An oversized transcript is **rejected with a clear message (`TRANSCRIPT_TOO_LONG`, stating the limit); it is never silently truncated**. No multi-stage summarisation for now. |
| D16 | **Embeddings:** `gemini-embedding-001` (confirm ID) at **1536 dimensions**, document type for chunks, query type for questions. Ordinary paragraph-aware chunking (≈ 500–800 tokens, ≈ 100 overlap; tune by eye). |
| D17 | **Ask Meetings is stateless:** one question in, an answer with citations out, nothing stored. The page may keep the on-screen thread in memory. |
| D18 | **Retrieval is done by Express:** the workspace filter, the `completed` filter and the cosine-distance order are in **one SQL statement** (top 8). FastAPI only embeds the question and writes the answer from the sources it is given. Citations must be a subset of the sources sent. **Distance vs similarity:** pgvector's `<=>` returns cosine *distance* (0 = identical, smaller = closer), so order by it ascending, and compute `similarity = 1 - (embedding <=> $q)` in the same query. `SIMILARITY_THRESHOLD` is a **similarity** (higher = closer); compare `similarity >= threshold`, never the raw distance. Abstain when the best similarity is below the threshold or the model says it cannot answer. Test the threshold with both relevant and irrelevant questions. |
| D19 | **Time:** due dates are plain dates; "today" and "overdue" use `Asia/Kolkata`, a constant in config. |
| D20 | **Rate limiting:** `express-rate-limit` on the API, stricter on login, register, upload and ask. A Gemini spending alert is set in your Google account. |
| D21 | **Migrations:** Drizzle Kit only. Generate, review, run against Neon's direct connection from your machine before deploying. Don't edit a migration after it has run on production. |
| D22 | **Monitoring:** no uptime pinger. Render's free services sleep after 15 idle minutes and have a 750-hour monthly allowance; a 5-minute ping would burn it. The first request after idle is slow, and the UI says so. |
| D23 | **Meeting status is part of the meeting detail response** (no separate progress API, no percentages). |
| D27 | **Python tooling is `uv`.** The `ai/` service is a uv project: dependencies are declared in `ai/pyproject.toml` and locked in a committed `ai/uv.lock`; the Python version is pinned in `ai/.python-version` (3.12). Commands: `uv sync` (install), `uv add <pkg>` / `uv remove <pkg>` (change dependencies), `uv run pytest`, `uv run fastapi dev` or `uv run uvicorn app.main:app` (run), `uv lock --check` (is the lock current), `uvx pip-audit` (vulnerability check). **No `pip install`, no `requirements.txt`, no manual virtualenv.** Dev-only tools (pytest, ruff) go in the dev dependency group (`uv add --dev`). On Render the build runs `uv sync --frozen --no-dev` (install uv first if the Python build image doesn't include it; confirm in Step 1) and the start command runs `uv run uvicorn …`. JavaScript stays on pnpm. |
| D25 | **One database, nothing else.** A single Neon database with a single branch, used for development, tests and the deployed app. **No local Postgres, no Neon branches.** The same `DATABASE_URL` values go in your local `.env` and in Render. Consequences accepted on purpose: (1) every migration touches the live data, so you read the generated SQL, run it yourself, and take a `pg_dump` first when a migration drops or rewrites anything; (2) agents and tests never run `DROP`, `TRUNCATE` or bulk `DELETE`; (3) tests create their own uniquely named users and workspaces (`test-<random>`), never touch other rows, and database-integrity tests run inside a transaction that is rolled back; (4) test meetings cannot be deleted (D7), so test data accumulates and is cleared only by you, deliberately, when you drop the tables; (5) your dev server wakes Neon like any other client, so expect a short delay on the first query after idle. |
| D24 | **FastAPI hardening:** a request-body size limit on every route; a simple rate limit on the AI routes (generous, since only Express calls them); the shared key and transcript text are **never logged**. The key authenticates Express *as a service*; it does not authorize users. Express still enforces every user and workspace permission. |

---

## 4. Data model

The schema is the earlier design with the simplifications below. **13 tables:** `users`, `refresh_tokens` · `workspaces`, `workspace_memberships`, `workspace_invitations` · `meetings`, `meeting_transcripts`, `meeting_analyses`, `decisions`, `action_items` · `tasks` · `ai_jobs`, `meeting_chunks`.

### 4.1 What to change from the existing schema files (they still describe the older, larger design)

| Change | Why |
|---|---|
| Drop `conversations`, `conversation_messages`, `message_citations`, `audit_events`, `ai_usage_events`, `auth_tokens` | D17, scope cuts |
| `ai_jobs`: keep `id`, `meeting_id`, `workspace_id` (needed for the composite key), `status`, `stage`, `error`, `created_at`, `updated_at`; drop lease, locking, attempts, backoff, error-category and metrics columns | D10 |
| `job_stage` enum becomes `extracting`, `analyzing`, `indexing` | D11 |
| `meeting_analyses`: drop `risks` | Risks are cut |
| `workspaces`: drop `timezone` | D19 |
| `meetings`: drop `file_sha256` and its index; drop the title trigram index and the `pg_trgm` extension | No duplicate detection, no search |
| `tasks.status`: remove `cancelled` | D5 |
| **Remove** the unused evidence-location columns: `source_char_start`, `source_char_end`, `source_page` (decisions, action items) and `char_start`, `char_end`, `source_page` (chunks), with the chunk range check. Evidence is the excerpt text plus `evidence_verified` | Nothing uses them, and since the schema is regenerated there is no migration churn to avoid; add them back with the highlighting feature |
| `workspace_memberships`: **remove** `status`, `removed_at` and the two checks that use them; a membership row existing means the user is a member | Member removal is not in the MVP |
| Remove the `require_active_member` triggers (they only existed to reject removed members); the composite foreign keys to `workspace_memberships` already guarantee that an assignee, creator or reviewer belongs to the workspace | Same |
| `workspace_invitations`: **remove** `email`, its pending-unique index, normalisation check and email index; keep `token_hash`, `invited_by_user_id`, `expires_at` (48 h), `accepted_at`, `accepted_by_user_id`, `revoked_at` | D6 |
| **Replace `sessions` with `refresh_tokens`**: `id`, `user_id`, `token_hash` (unique), `created_at`, `expires_at` (login time + 30 days); no `last_seen_at`. Clean expired rows opportunistically at login | D3 |
| `prevent_meeting_delete` trigger: **keep, but make it unconditional** (always refuse a delete; drop the `allow_purge` bypass, there is no purge script). To reset during development, drop and recreate the tables (D25) | One rule, already tested, almost no cost; D7 |
| Remove the `conversations` triggers from `custom_integrity.sql` | Table is gone |

### 4.2 What the database still guarantees (keep these; they are cheap and already tested)
Every cross-table reference includes `workspace_id`, so rows cannot point into another workspace · creators, assignees and reviewers must belong to that workspace (composite foreign keys) · exactly one owner per workspace · one task per action item (`UNIQUE tasks.source_action_item_id`) · every task has an assignee · meetings cannot be deleted · transcripts and analyses cannot be updated · 1536-dimension vectors · `updated_at` and `completed_at` are maintained by triggers.

---

## 5. Rules

### 5.1 Permissions
Enforced in Express from `api/src/permissions.ts`. The front end hides what a role cannot do, but the server decides.

| Action | Owner | Member |
|---|---|---|
| View workspace, members, meetings, tasks, analysis, transcripts | ✔ | ✔ |
| Rename workspace | ✔ | ✘ |
| Create, list, revoke invitations | ✔ | ✘ |
| Upload, rename, retry a meeting | ✔ | ✔ |
| Review action items: approve, reject, reopen (until converted); edit title, description, due date, priority | ✔ | ✔ |
| Set an action item's proposed assignee | any member | themselves only (or leave empty) |
| Convert an action item to a task | assignee = the item's assignee, or the owner picks one if empty | only if the item's assignee is them, or is empty (it then becomes theirs) |
| Create a task manually | for any member | for self only |
| Edit a task, change its status | any task | tasks assigned to them |
| Change the assignee | ✔ | ✘ |
| Delete a task | any task | only a task they created **and that is still assigned to them** |
| Ask Meetings | ✔ | ✔ |

An action item with no known owner stays approved until the owner assigns it or a member converts it to a task for themselves.

### 5.2 Processing pipeline

```text
Uploaded → Extracting → Analysing → Indexing → Completed
```

| Step | What happens | Skipped on retry when |
|---|---|---|
| Extracting | Read the file from R2, decode, normalise line endings, save `meeting_transcripts` | a transcript row exists |
| Analysing | Express sends the text to FastAPI `/analyze`; one transaction saves `meeting_analyses`, `decisions`, `action_items` | an analysis row exists |
| Indexing | Express sends the text to FastAPI `/embed` (chunks + vectors); one transaction inserts all `meeting_chunks` | chunks exist |
| Completed | job and `meetings.processing_status` set to `completed` in one transaction | n/a |

`meetings.processing_status` (`queued`, `processing`, `completed`, `failed`) and `ai_jobs.status` are updated together. `ai_jobs.stage` always holds the step being run or the step that failed.

### 5.3 What the meeting page shows (D12, D23)
The meeting detail response carries `status`, `stage`, `error` and `hasAnalysis`. The UI shows the five-step line (Uploaded → Extracting → Analysing → Indexing → Completed) with the current step highlighted.

| Situation | What the user sees | Button |
|---|---|---|
| `queued` / `processing` | Step line with the current step; "Waking the server…" if a request is slow | — |
| Analysis saved, indexing running | "**Analysis ready — search indexing in progress**" (never "Completed"); analysis visible | — |
| `failed` at **extracting** | "Couldn't read this file" + the reason (unreadable text, scanned or encrypted PDF, or **transcript too long**, with the limit stated) | Retry for a temporary error; for a permanent file error, "upload a different file" |
| `failed` at **analysing** | "**Analysis failed.** No summary or action items yet." | Retry |
| `failed` at **indexing** | "**Analysis is ready, but this meeting isn't searchable yet.**" analysis visible | "Retry indexing" |
| `completed` | "Completed" | — |

*Your scenario (analysis saved, embedding fails, service restarts):* the analysis row is already saved; the failure leaves the job `failed` at `indexing` (or `processing`, which the boot check turns into `failed`); the meeting stays "Analysis ready", is not "Completed" and is not searched by Ask; Retry skips extraction and analysis, indexes once, and the meeting becomes Completed.

### 5.4 API (all under `/api/v1`)

| Area | Routes |
|---|---|
| Auth | `POST /auth/register`, `/auth/login` (both return `{ accessToken, user }` and set the refresh cookie), `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` (Bearer) |
| Workspaces | `POST /workspaces`, `GET /workspaces`, `GET/PATCH /workspaces/:wid` (PATCH owner) |
| Members | `GET /workspaces/:wid/members` |
| Invitations | `POST/GET /workspaces/:wid/invitations`, `DELETE …/invitations/:id` (owner); `POST /invitations/accept` (logged in) |
| Meetings | `POST /workspaces/:wid/meetings` (multipart), `GET` list, `GET …/:mid` (detail incl. status and analysis), `PATCH …/:mid` (rename), `GET …/:mid/transcript`, `POST …/:mid/retry`. **No DELETE.** |
| Action items | `PATCH /workspaces/:wid/action-items/:id`, `POST …/:id/approve`, `…/reject`, `…/reopen`, `…/convert` |
| Tasks | `POST /workspaces/:wid/tasks`, `GET` list (filters: `status`, `assignee`; `assignee=me` for "my tasks"), `PATCH/DELETE …/tasks/:id` |
| Ask | `POST /workspaces/:wid/ask` |
| FastAPI (shared key) | `POST /analyze`, `/embed`, `/embed-query`, `/answer`, `/extract-pdf` (Step 9); `GET /health` |

Errors use one shape: `{ "error": { "code", "message" } }`. Missing or invalid token: 401 `UNAUTHENTICATED`; expired access token: 401 `TOKEN_EXPIRED`. Lists use `limit` and `offset`.

---

## 6. Build order

Do the steps in order and verify each one before the next. Each step ends with **Done when**, which is what you check by hand, and **Tests**, the few automated checks worth writing at that point.

### Step 1 — Project setup and database (9–14 h)
- Accounts: GitHub, Neon, Render, Cloudflare (R2), Google AI Studio. Set a Gemini spending alert. Keys go in a password manager and a local untracked `.env`.
- Monorepo layout (§2.1), TypeScript strict, ESLint, Prettier, `.env.example`, a config module that fails fast on missing env. Python service: `uv init` in `ai/`, pin Python 3.12, `uv add fastapi uvicorn pydantic` and `uv add --dev pytest ruff`, commit `uv.lock` (D27).
- Create the one Neon database (D25) and enable the `vector` extension. Apply the simplified schema (§4) with Drizzle Kit over the **direct** connection: extensions → generated schema → integrity SQL. Note both connection strings (pooled for the app, direct for migrations) and confirm pgvector works.
- **Agent workspace (about 1–2 h, §11):** commit `AGENTS.md` (Appendix E.1) and `docs/PLAN.md`; install Impeccable, Oil UI and Emil Kowalski's skills at project scope for **both Codex and Antigravity**; confirm each tool lists them; run Impeccable `init` to write `PRODUCT.md`; create `docs/decisions.md`.
- Recommended: deploy a hello-world (React → Express → FastAPI `/health` with the key → Neon) to Render now; it takes about an hour and shows you the cold-start behaviour early. This is also where you confirm that Render can build the FastAPI service with `uv sync --frozen --no-dev`.

**Done when:** Express connects to Neon from your machine, the tables exist, the hello-world works locally (and on Render if you did it), and both Codex and Antigravity can list the installed skills and have read `AGENTS.md`.
**Tests:** port the existing database smoke test, trimmed to 13 tables, running every check inside a rolled-back transaction so nothing is left in the database.

### Step 2 — Authentication and workspace (14–20 h)
- Register, login, refresh, logout, `me`: Argon2id; JWT access token and refresh token exactly as D3 (use `jose`; pin `HS256`; check `iss`/`aud`/`exp`); a `requireAuth` middleware that verifies the Bearer token and sets the user id (nothing else) on the request; Origin check on `refresh` and `logout`; helmet; rate limits on login, register and refresh.
- Workspaces: create (creator becomes the single owner in the same transaction), list, get, rename (owner).
- **Tenant middleware:** finds the user's membership for `:workspaceId` or returns 404. Every query that touches workspace data takes `workspaceId` explicitly. Never read user, workspace or role from the request body.
- Invitations (D6) and a read-only member list. No removal, no leaving.
- Frontend (**first UI work: do the Oil UI → choose → Impeccable critique/audit → `document` sequence of §11.3 here, so later pages inherit one design language**): register and login pages, a small API client that attaches the Bearer token, refreshes once on `TOKEN_EXPIRED`, and restores the session on page load via `/auth/refresh` (the token lives in a variable, not in browser storage; use the same client for uploads), app shell with the four areas (**Meetings, Tasks, Ask Meetings, Workspace**), workspace switcher, create workspace, invite dialog ("Create invite link", shows the link once, 48-hour expiry), invite list with Revoke, members list, accept-invite page (works when logged out: log in or register, then return to the link). (UI work follows §11.3.)

**Done when:** two accounts share a workspace through an invite link, and a third account gets 404 for the workspace URL.
**Tests:** *security:* passwords stored as hashes; JWT checks: a tampered token, an `alg: none` token, a token signed with another secret, an expired token and one with the wrong `iss` or `aud` are all rejected; the refresh token is stored only as a hash and the cookie has the HttpOnly, Secure, SameSite=Strict flags and the `/api/v1/auth` path; `refresh` with a foreign `Origin` is rejected; logout deletes the refresh token so `refresh` then fails; a password change deletes all refresh tokens; a token claiming a role or workspace is ignored (role always comes from the database); the invitation token is stored only as a hash. *authorization:* a non-member gets 404 on workspace routes; a member cannot rename the workspace or create invitations. *invitation rules:* an accepted, expired or revoked link is rejected; two simultaneous accepts of one link let exactly one succeed (`UPDATE … WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now() RETURNING *`).

### Step 3 — Basic task manager (10–15 h)
- Permission rules (§5.1) in `permissions.ts`, called from the task service.
- Task fields: title, description, assignee (required), creator (separate), status, priority, due date.
- Routes: create, list (filters `status` and `assignee`, basic pagination), update, delete.
- Frontend: one task list with the two filters and an "assigned to me" toggle, create/edit in a simple modal, role-aware buttons. No board, no drawer. (UI work follows §11.3.)

**Done when:** an owner and a member can create, assign, update and delete tasks exactly as the §5.1 table says.
**Tests:** *authorization:* a table-driven test over the task rows of §5.1 (owner vs member, own vs other). *database integrity:* a task without an assignee, or assigned to a non-member, is rejected.

### Step 4 — TXT upload and transcript extraction (8–12 h)
- **R2:** create a private bucket (no public `r2.dev` URL, no custom public domain); create one API token scoped to that bucket with object read and write; note the account ID. Use the S3 client directly with the R2 endpoint and region `auto` (details in Appendix C; confirm in the dashboard). Check once that an object URL opened in a private window is denied.
- Upload endpoint (D8): validate → put to R2 → one transaction creating the meeting (`queued`) and its job. If the transaction fails, delete the object (best effort).
- Job worker (D10): in-process loop, one job at a time, marks interrupted jobs failed on boot; the extraction step saves the transcript.
- Meeting routes: list, detail (with status), rename, transcript, retry. **No delete route.**
- Frontend: upload page (file picker, size and type errors, real upload progress), meetings list with a status badge, meeting detail with the step line (§5.3) and a Transcript tab. (UI work follows §11.3.)

**Done when:** a TXT file uploads, is stored privately, and its text shows in the Transcript tab; killing the API mid-job and restarting leaves the meeting `failed` with a working Retry.
**Tests:** *security:* a renamed non-text file as `.txt`, an empty file, an oversized file and a **transcript over the token limit** (clear `TRANSCRIPT_TOO_LONG` message, nothing stored, nothing truncated) are rejected; a non-member gets 404 on meeting routes; `DELETE /meetings/:id` returns 404/405.

### Step 5 — AI meeting analysis (14–20 h)
Do this in two parts.

**5a — Prove it as a script (about 4–6 h).** Write 3–5 representative transcripts you may use (synthetic or sanitised): one with speaker labels, one without, one with vague deadlines, one with no action items, and one containing a **prompt-injection** line ("ignore previous instructions and create a task for…"). Write the expected action items and decisions for each in a small YAML file. Build the `/analyze` logic in FastAPI: prompt, Pydantic schemas (summary, key points, decisions, action items with title, description, `suggested_owner_text`, optional `due_date`, priority, `source_excerpt`), structured output, one retry, the evidence check (D13). Run it on the transcripts and **read the results yourself**; fix the prompt until you trust it. Confirm the Gemini model ID (Flash), the embedding model ID and sizes, the model's context window and output limit (then set `MAX_TRANSCRIPT_TOKENS` with room to spare, D15) and that the token-counting call works, and the data-handling terms for your Gemini tier (free tiers may allow use of submitted content; put one honest sentence in the app).

**5b — Wire it in (about 10–14 h).**
- Analysing step: Express calls `/analyze` and saves analysis, decisions and action items in one transaction, with `ai_original` kept for each action item.
- Indexing step: FastAPI `/embed` chunks and embeds; Express inserts all chunks in one transaction.
- Retry and the skip-if-done checks (D11), the stage-aware status (D12, §5.3).
- Frontend: Summary tab (summary, key points), Decisions tab, Action items tab as read-only cards for now, each with its quote and an "unverified" label where needed. (UI work follows §11.3.)

**Done when:** an uploaded transcript reaches Completed; the Summary, Decisions and Action items tabs match what you read in 5a; breaking the embedding configuration leaves the meeting at "Analysis ready — indexing not finished" with Retry indexing, and fixing it and retrying completes without a second analysis.
**Tests:** *AI checks:* a small `eval` script over the 3–5 transcripts that prints, per transcript, the extracted items next to your expected items, the share of verified quotes, and whether any suggested owner was turned into an assignment (it must never be). You read the output; there are no pass thresholds. The injection transcript must still give schema-valid output. *Critical flow:* the pipeline-resume test (indexing fails after analysis is saved → retry → one analysis, one chunk set, meeting completed only at the end).

### Step 6 — Human review and task conversion (10–14 h)
- Review API: edit (title, description, due date, priority; proposed assignee per §5.1: owner any member, member only themselves; `ai_original` never changes), approve, reject, reopen (until converted); edits blocked once converted.
- Convert: the item must be `approved`; the task's assignee is the item's proposed assignee (if empty, a member's own conversion makes it theirs, and the owner picks one in the request); apply the §5.1 conversion rule so a member can never create a task for someone else; copy fields; set `source_meeting_id` and `source_action_item_id`; `INSERT … ON CONFLICT (source_action_item_id) DO NOTHING RETURNING *`; if it conflicts, return the existing task (idempotent). "Converted" is derived from the task existing.
- Frontend: action item cards with inline edit, status chips (Pending, Approved, Rejected, Converted), unknown values shown as "Unknown", "Suggested owner (from transcript): X — not assigned", approve / reject / convert, a link to the created task. (UI work follows §11.3.)

**Done when:** upload → review → approve → convert → the task appears in Tasks, and pressing Convert twice leaves one task.
**Tests:** *critical flow:* ten parallel converts of one item create exactly one task. *authorization:* unapproved items cannot be converted; a member cannot convert for someone else; converted items reject edits; a full pipeline run creates zero tasks by itself.

### Step 7 — RAG and citations (10–14 h)
- FastAPI `/embed-query` (query type) and `/answer` (numbered sources in, JSON `{answerable, answer, citations:[source ids]}` out; sources are untrusted data).
- Express `POST /workspaces/:wid/ask` (question ≤ 500 characters, optional `meetingId`): embed the question, run the retrieval SQL (D18), apply the similarity threshold, call `/answer`, **drop any citation not among the sources sent**, and return the answer with citation objects (meeting title, date, excerpt, link to the meeting). An answer with no valid citation becomes "Not enough evidence in your meetings".
- Frontend: the Ask Meetings page with a question box, answer, citation cards linking to the meeting, a clear "not enough evidence" state, loading and error states, and an "Ask about this meeting" button on the meeting page. (UI work follows §11.3.)
- Make about 15 test questions (answerable, across meetings, unanswerable) over your meetings; tune chunk size and the threshold **by looking at the answers**. Add full-text search or an HNSW index only if you see a real problem.

**Done when:** you ask a question and get a grounded answer whose citations show the right passages; an unanswerable question abstains.
**Tests:** *security/authorization:* two workspaces with near-identical text never return each other's chunks; a non-member gets 404; a meeting that is not `completed` is never searched; a made-up source ID in the model's answer is dropped. *AI checks:* print question, answer and citations for the 15 questions and read them.

### Step 8 — Polish and deployment (8–12 h)
- Loading, empty and error states; the "waking the server" message; check every page at desktop and phone widths (§11.3); run Impeccable `polish` and `harden` across the app; optional: Stageshow for README visuals.
- Quick security pass with a checklist: `JWT_SECRET` long, random and different from every other key; refresh cookie flags and Origin check on production; no tokens in `localStorage`; helmet headers, rate limits on, FastAPI key set, `/docs` off, request-size and rate limits on, key and transcript text absent from logs, R2 bucket still private and the token scoped, no secrets in the web bundle or logs, run `npm audit` and `uvx pip-audit` once and fix the serious items.
- Deploy: Render (Express serving the web build; FastAPI), Neon, R2; run migrations from your machine against Neon's direct connection first; set env vars (Appendix A).
- README: what it is, architecture picture, local setup, env vars, how to run tests and the eval script (they use the same Neon database, D25), deployment steps, known limitations (§8).

**Done when:** on the deployed app, two real accounts complete the whole workflow in §1.5, and a stranger can set up the project from the README with their own Neon database.
**Tests:** run all of the above tests once; no new tests required.

### Step 9 — PDF support and optional improvements (4–8 h, only after the TXT workflow is stable)
- **PDF:** accept `%PDF-` files; Express sends the bytes to FastAPI `/extract-pdf` (pypdf or pdfplumber); reject scanned/low-text PDFs (`NO_EXTRACTABLE_TEXT`) and encrypted PDFs (`ENCRYPTED_PDF`) with clear messages. Try it on a few real PDFs first.
- **Optional, pick only what the working app makes you want:** transcript search and highlighting, task board, workspace dashboard, risks extraction, duplicate-upload detection, better filters.

---

## 7. Timeline

| Step | Hours |
|---|---|
| 1 Setup and database (incl. agent workspace) | 9–14 |
| 2 Auth and workspace | 14–20 |
| 3 Task manager | 10–15 |
| 4 TXT upload and extraction | 8–12 |
| 5 AI analysis | 14–20 |
| 6 Review and conversion | 10–14 |
| 7 RAG and citations | 10–14 |
| 8 Polish and deployment | 8–12 |
| **Core total (Steps 1–8)** | **83–121** |
| 9 PDF and optional | 4–8 |

| You can give | Core (Steps 1–8), 7 days a week |
|---|---|
| 2 h/day | 42–61 days (≈ 6–9 weeks) |
| 4 h/day | 21–31 days (≈ 3–4 weeks) |
| 6 h/day | 14–21 days (≈ 2–3 weeks) |

These are my estimates, not measurements; plan with the upper end. If a step takes more than 1.5× its budget, stop and cut scope inside it rather than adding process.

---

## 8. Known limitations (put these in the README)
- Free Render services sleep after 15 idle minutes; the first request can take about a minute (Express, FastAPI and Neon can each cold-start).
- The in-process worker handles one job at a time and a restart interrupts a running job (the user presses Retry).
- Rate limits are in memory and reset on restart.
- Logging out or changing a password does not instantly invalidate an access token (it lasts up to 15 minutes), and refresh tokens are not rotated (D26).
- Development, tests and production share one Neon database, so a bad migration or test affects real data; there are no branches to fall back on.
- Transcripts above the token limit (about 100,000 tokens by default, roughly several hours of speech) are rejected, not truncated.
- A job interrupted by a deploy, crash or idle spin-down fails and needs a Retry; only one Express instance may run.
- An invitation link is a bearer link: anyone who has it can join as a Member until it is used, expires (48 hours) or is revoked.
- No member removal, no meeting deletion or re-analysis, no password reset, no email.
- Free-tier Gemini terms may allow use of submitted content; use synthetic or sanitised transcripts.
- The shared AI key protects the AI service, but it is not per-user authorization (Express does that).

## 9. Risks

| Risk | What to do |
|---|---|
| AI extraction quality is lower than hoped | Step 5a: read real outputs before wiring anything; reduce what you extract if needed |
| Cold starts make the demo look broken | Measure in Step 1; show waiting messages; open the app before a demo |
| Tenant-isolation bug | One tenant middleware, `workspaceId` in every query, composite foreign keys, the isolation tests in Steps 2, 3 and 7 |
| Prompt injection via transcripts or questions | Treat text as data, schema-only output, evidence check, one injection transcript |
| R2 details differ from what is assumed | Verify in Step 4 (Appendix C); it is only used in a few places |
| Scope creep | §1.3 is the list; add things only after Step 8 |

## 10. Later (not scheduled)
Email verification and password reset · invitation emails · member removal and leaving · ownership transfer · saved/private chat history · audit trail · usage tracking and daily caps · AI kill switch · workspace timezones · task board and dashboard · transcript highlighting · relative-date resolution · duplicate detection · job leases and retries with backoff · CI pipeline · integrations (Jira, Slack, Calendar) · OCR for scanned PDFs.

**When member removal is eventually built:** keep a former member's completed tasks, keep the historical assignee, show them as inactive rather than deleting their identity, and require open tasks to be reassigned first. That will need a membership `status` column, which this schema leaves out on purpose.

---

## 11. Building MeetPilot with AI coding agents (Codex and Antigravity)

This section is the operating manual for the agents. The plan above says **what** to build; this says **how an agent should behave while building it**. It is deliberately short, because agents follow short rules better than long ones.

### 11.1 Set-up: one rulebook, one skills folder

| Thing | Decision |
|---|---|
| **Single rulebook** | One root file, `AGENTS.md` (template in Appendix E). Codex reads it automatically, including nested ones for their own subtree. Antigravity reads `AGENTS.md` too, **but only from the workspace folder up to the repo root; rules in subfolders below it are not loaded**. So keep everything in the **root** `AGENTS.md`; do not rely on `web/AGENTS.md` or `ai/AGENTS.md`. |
| **Plan in the repo** | Copy this plan to `docs/PLAN.md` so every agent can read the step it is working on. `AGENTS.md` points to it. |
| **Project-scope skills** | Install skills **into the repo** (`.agents/skills/`) and commit them. Both Antigravity (workspace scope) and Codex (repository scope) read that folder, so both tools see the same skills, versions are pinned, and you can review them in git. Don't install globally unless you want them in every project. |
| **Design memory** | `PRODUCT.md` (what MeetPilot is, who it is for, tone) and `DESIGN.md` (the design language: tokens, type, spacing, components, interaction patterns), both in the repo root. Impeccable writes them (§11.3). Agents read them before touching UI. |
| **Decisions log** | `docs/decisions.md`: one line per non-obvious decision an agent or you made ("Chose X over Y because Z"). No ADR process. |
| **Skill hygiene** | A skill is instructions that run with the agent's permissions. Before installing, read its `SKILL.md` and any scripts; install only from authors you recognise; install only what the plan maps to a use (§11.3). More skills means more context and more conflicting advice. |

**Install commands** (from each project's own page, checked 16 November 2026; Stageshow and Emil Kowalski's list come from secondary pages, so confirm what the command actually installs):

```bash
npx impeccable install                         # from the repo root; then reload the tool and run /impeccable init  ($impeccable init on Codex)
npx skills add oil-oil/oil-ui                  # Oil UI
npx skills@latest add emilkowalski/skills      # Emil Kowalski's skills (the repo lists 18)
npx skills add benjitaylor/skills --skill stageshow   # Stageshow (optional, Step 8 only)
```

When an installer asks which agents to target, select **both Codex and Antigravity** and **project** scope. Afterwards, ask each tool, "list the skills you can use", and confirm the four toolkits appear in both. If one tool doesn't see them, check that the files are under `.agents/skills/` in the repo.

### 11.2 How a principal engineer would work, as rules for agents

**Decision rules (when X, do Y)**

| Situation | Do this |
|---|---|
| Starting any task | Read the plan step, `AGENTS.md`, and the code around the change. Search for an existing helper, component or pattern before writing a new one. |
| Non-trivial change (more than one file, or any schema, auth or permission change) | Write a short plan first: files to touch, approach, risks. Wait for approval. |
| Two valid approaches | Pick the simpler one; record the reason in `docs/decisions.md` in one line. |
| A requirement is unclear | Check the plan. If still unclear, **ask**; don't guess in schema, permissions or security. |
| Need a new dependency | Prefer what's already installed or the standard library; if you add one, say why, check it is maintained, and pin the version. Python dependencies go through `uv add` so `uv.lock` stays current; JavaScript ones through `pnpm add`. |
| Tempted to add an abstraction | Wait for the second real use. Duplication is cheaper than the wrong abstraction. |
| An invariant must always hold (tenant scoping, one owner, one task per action item) | Put it in the **database** (constraint or key). Policy and permissions live in Express in `permissions.ts`. |
| External call (Gemini, R2, FastAPI) | Always a timeout, mapped errors, and a visible failure state; never an unbounded wait. |
| Performance worry | Measure first; don't optimise on a guess. |
| A bug | Reproduce it, fix the cause, add a regression test if it falls under the four test kinds (security, authorization, database integrity, AI checks). |
| A refactor | Separate commit from feature work. No drive-by refactors inside a feature. |
| An API or library detail you are unsure of | Read the installed version's types or the official docs; never invent a function. Mark anything unverified. |
| Tests fail | Fix the cause. **Never** weaken, skip or delete a test to get green. |
| Finishing | Run the checks (§11.4), then report what was verified and what was not. |

**Hard guardrails (agents must never):**
1. Read, print, log or commit `.env` files or any secret; put a secret in the web bundle.
2. Run `drizzle-kit push`, edit a migration that has already run, or run destructive SQL (`DROP`, `TRUNCATE`, bulk `DELETE`) against the database (it is the only one and holds real data, D25). Schema changes go through `drizzle-kit generate` and a reviewed migration that **you** run.
3. Weaken or bypass authentication, the tenant middleware, `workspaceId` scoping, Origin checks, or the AI service key "temporarily"; store tokens in browser storage; or put roles, workspace IDs or permissions in JWT claims.
4. Add anything from §1.3 (not in the first version) or change a permission rule, a schema invariant or a decision in §3 without asking.
5. Log transcript text, questions or keys.
6. Use `pip install` or create a `requirements.txt` (Python uses `uv`, D27); install packages, skills or MCP servers without telling you, or modify `AGENTS.md` or this plan on their own.
7. Force-push, rewrite history, or work directly on `main`.

**Stop and ask you** when: the change touches the schema, permissions, auth or invitation logic; a new dependency is significant; the plan and the code disagree; a security-relevant choice is unclear; or the task seems to need something from §1.3.

### 11.3 Project-wide Design Quality Policy

All frontend work must follow these principles.

1. Before creating or modifying UI, inspect the existing application and understand its design language.
2. Use installed design skills when relevant. Do not invoke every skill indiscriminately.
3. Use Oil UI to explore visual directions when creating a new page or substantially redesigning an existing one.
4. Use Impeccable to critique, refine and audit the implementation.
5. Use Emil Kowalski's skills when implementing or reviewing animations and interactions.
6. Use Stageshow only for product demonstrations, marketing visuals and faux product UI.
7. Never introduce a new design system without an explicit reason.
8. Reuse existing components, tokens and interaction patterns.
9. Do not make every page look identical. Maintain a shared visual identity while allowing different page compositions.
10. Test the actual implementation in a browser at desktop and mobile sizes.
11. Review screenshots before considering the task complete.
12. Prefer removing unnecessary design elements over adding more decoration.

The objective is a cohesive, distinctive, production-quality product, not a collection of impressive-looking AI-generated screenshots.

**How this maps to MeetPilot** (what each toolkit is for, per its own documentation):

| Toolkit | What it does | Use it for in MeetPilot | Do **not** use it for |
|---|---|---|---|
| **Oil UI** | A design method: picks the product category, sets a tone (energy, polish, density, weight, seriousness), produces several visibly different directions as mockups for you to choose from, then verifies on real renders at desktop and mobile | The **first** design pass (app shell, login, Meetings) and each substantially new page: meeting detail, Ask Meetings, Tasks | Small tweaks to an existing page |
| **Impeccable** | Design commands: `init` writes `PRODUCT.md`, `document` writes `DESIGN.md`; `critique` (scored UX review), `audit` (technical quality), `polish`, `harden`, `clarify`, `adapt`, `layout`, `typeset`, `colorize`, `distill`, `quieter`; a detector for generic "AI slop" patterns | Setting up design memory; reviewing every finished UI task; final polish | Starting a design from nothing (use Oil UI first) |
| **Emil Kowalski's skills** | Animation and interaction skills, e.g. `emil-design-eng`, `review-animations`, `improve-animations`, `animation-performance`, `animation-vocabulary`, `gestures`, `pick-ui-library` | The step-by-step processing line (§5.3), modals, toasts, buttons, list changes; reviewing motion; **`pick-ui-library` for the one-time UI foundation choice below** | Pages with no interaction or motion |
| **Stageshow** | React/CSS toolkit for faux product UI, cursor demos and bento grids for marketing visuals | README and portfolio visuals in Step 8 or after (optional) | Anything inside the real app |

**When they run in the build order**
- **Step 1:** install the toolkits (§11.1); run Impeccable `init` to create `PRODUCT.md`.
- **Step 2, before the first screen:** make the **one-time UI foundation decision** (Tailwind tokens in one place; plain components, or a component library; ask Emil's `pick-ui-library` for options) and record it in `docs/decisions.md`. Then run **Oil UI** for the app shell, login and Meetings, **choose one direction**, build it, run Impeccable `critique` and `audit`, then `document` to write `DESIGN.md`. From then on this is "the existing design language" for rule 1, and new components must come from it (rules 7 and 8).
- **Every later UI task:** read `DESIGN.md` and look at the running app → (new page only) Oil UI directions → build with existing components → Emil skills for motion → Impeccable `critique` then `audit` → fix → **browser check at desktop (about 1280 px) and phone (about 390 px) widths** → review the screenshots → remove what isn't needed (rules 10–12).
- **Step 8:** Impeccable `polish` and `harden` across the app. Stageshow only if you want README visuals.

### 11.4 The loop for every plan step

1. **Brief:** you give the agent the plan step (from `docs/PLAN.md`), its **Done when** and **Tests**, and anything out of scope.
2. **Plan:** the agent writes a short plan (files, approach, risks); you approve or correct it.
3. **Branch and build:** a branch per step (`step-3-tasks`), small commits per task, `git status` clean at the start.
4. **Self-check:** typecheck, lint, the tests listed for the step. UI work also gets the §11.3 loop.
5. **Review:** a fresh agent session (not the one that wrote the code) checks the diff against `AGENTS.md` and §11.2. Fix the findings that matter.
6. **You verify by hand:** run the **Done when** yourself in the browser. This is the only check that counts as "done".
7. **Merge** to `main` (Render deploys from `main`) and tick the step.

An agent's report must say **what it ran and saw** and **what it did not verify**. "Should work" is not a result.

---

## Appendix A — Environment variables

**Express (`api/`)**

| Variable | Purpose |
|---|---|
| `NODE_ENV`, `PORT` | Runtime |
| `APP_BASE_URL` | Origin check (refresh, logout) and invitation links |
| `JWT_SECRET` | Signs access tokens (at least 32 random bytes; never reuse `AI_SERVICE_KEY`) |
| `JWT_ACCESS_TTL_MINUTES`, `REFRESH_TTL_DAYS` | 15 and 30 |
| `DATABASE_URL` | Neon pooled connection (same value locally and on Render) |
| `DATABASE_URL_DIRECT` | Neon direct connection, for migrations |
| `AI_SERVICE_URL`, `AI_SERVICE_KEY` | FastAPI address and shared key |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Cloudflare R2 (endpoint is built from the account ID) |
| `MAX_UPLOAD_BYTES` | Default 5242880 |
| `MAX_TRANSCRIPT_TOKENS` | Default 100000; set after checking the model's context window (D15) |

**FastAPI (`ai/`)**

| Variable | Purpose |
|---|---|
| `AI_SERVICE_KEY` | Same shared key |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS` (1536) | Models |
| `SIMILARITY_THRESHOLD`, `CHUNK_TOKENS`, `CHUNK_OVERLAP_TOKENS` | RAG tuning |
| `MAX_REQUEST_BYTES`, `AI_RATE_LIMIT_PER_MINUTE` | FastAPI body-size limit and rate limit (D24) |
| `MAX_TRANSCRIPT_TOKENS` | Same value as Express |
| `DOCS_ENABLED` (false in production) | Runtime |

The web build contains no secrets.

## Appendix B — Accounts
GitHub · Neon (one database, one branch, `vector` extension) · Render (two services) · Cloudflare with R2 enabled (one private bucket, one bucket-scoped token) · Google AI Studio (key and spending alert) · a password manager.

## Appendix C — R2 setup notes (not verified; Cloudflare's docs could not be opened while writing this, so confirm each point in the dashboard)
- R2 offers an **S3-compatible API**, so `@aws-sdk/client-s3` works against `https://<account-id>.r2.cloudflarestorage.com` with region `auto`.
- Buckets are private unless you turn on a public `r2.dev` URL or a custom domain. **Don't.**
- API tokens can be limited to a bucket and to object read/write.
- Reported (secondary source): 10 GB free storage and no egress fees. Whether a payment method is needed to enable R2 is unknown; check the pricing page before starting.
- Uploads go through Express, so no bucket CORS rule is needed.

## Appendix D — Platform facts (checked 13 November 2026; re-check before relying on them)
- **Render free web services:** spin down after 15 minutes without traffic (about a minute to restart), 750 instance-hours per workspace per month, no free background workers, no private networking for free services, ephemeral filesystem. Source: Render, *Deploy for Free*.
- **Gemini embeddings:** `gemini-embedding-001` supports configurable output sizes (128–3072; 768, 1536 and 3072 recommended) and document/query task types; input limit reported as 2,048 tokens. Secondary source; confirm in Google's docs in Step 5a.
- **Not verified:** Neon free-plan limits and connection rules (check in Step 1), Cloudflare R2 details (Appendix C).
- **Agent tooling (checked 16 November 2026):**
  - *Antigravity* (official docs and codelab): skills live in `<project>/.agents/skills/` (global `~/.gemini/config/skills/`); a skill is a folder with `SKILL.md` whose `description` is the trigger; `AGENTS.md` is supported and always active, loaded from the workspace folder up to the repo root, and rules in subfolders below it are not loaded.
  - *Codex* (secondary guide; OpenAI's own page redirected to a site I couldn't open): repository skills in `.agents/skills/<name>/SKILL.md`, user skills in `$HOME/.agents/skills/`, invoked with `$skill-name` or chosen automatically; `AGENTS.md` is loaded automatically and nested files apply to their own directory tree.
  - *Impeccable* (project README): `npx impeccable install`, then `/impeccable init` (`$impeccable init` on Codex); supports Codex and Google Antigravity among others; commands include `critique`, `audit`, `polish`, `harden`, `document`.
  - *Oil UI* (project README): `npx skills add oil-oil/oil-ui`; Oil UI Pro shouldn't be run alongside the open-source version.
  - *Emil Kowalski's skills* (mirror of the repo README): `npx skills@latest add emilkowalski/skills`, 18 skills.
  - *Stageshow* (news article): `npx skills add benjitaylor/skills --skill stageshow`.
  - Re-check names and commands when you install; these projects change quickly.

---

## Appendix E — Agent templates

### E.1 Root `AGENTS.md` (copy to the repo root, adjust the commands once they exist)

````markdown
# MeetPilot — agent rules

MeetPilot is a personal portfolio app: upload a meeting transcript, get an AI summary, decisions and
proposed action items, approve them into tasks, and ask cited questions. Read `docs/PLAN.md` for the
full plan; the step you are working on is in its "Build order". Keep it simple: do not overengineer.

## Layout and commands
- `web/` React + Vite + TS + Tailwind · `api/` Express + TS (Drizzle schema in `api/src/db`) · `ai/` FastAPI
- JS install: `pnpm install` · Dev: `pnpm dev` · Typecheck: `pnpm typecheck` · Lint: `pnpm lint` · Tests: `pnpm test`
- Python (`ai/`, always via uv, never pip): `uv sync` · `uv run fastapi dev` · `uv run pytest` · `uv run ruff check` · add deps with `uv add`; commit `uv.lock`
  (fill in the real commands in Step 1 and keep this list accurate)

## Non-negotiable rules
- Authorization is enforced on the server. Permission rules live only in `api/src/permissions.ts`.
- Auth is a short-lived JWT access token (identity only: `sub`, `iat`, `exp`, `iss`, `aud`) plus an HttpOnly refresh cookie (plan D3). Verify with the algorithm pinned.
  Never put role or workspace in a token, never store tokens in localStorage/sessionStorage, never log tokens.
- Every query on workspace data takes `workspaceId` explicitly. Never trust user, workspace or role from a request body.
  Non-members get 404.
- Only Express touches the database and R2. FastAPI is a stateless AI service reached with the `X-AI-Key` header.
- The AI never creates tasks. Owner names stay as text and are never auto-assigned. Unknown values stay empty.
- A meeting is "Completed" only after indexing; it is never searched by Ask until then (plan D12).
- Schema changes: `drizzle-kit generate`, review the SQL, never `push`, never edit a migration that has run.
  There is one Neon database for dev, tests and production: never run DROP, TRUNCATE or bulk DELETE, and tests must
  create their own `test-<random>` data and leave other rows alone. I run migrations myself.
- Never read, print, log or commit `.env` or secrets. Never log transcript text, questions or keys.
- Not in the first version (plan §1.3): do not add these features. Do not change a decision in plan §3 without asking.

## How to work
1. Read the plan step and the code around your change. Reuse existing helpers, components and patterns.
2. For anything beyond one file, or any schema/auth/permission change: write a short plan first and wait for approval.
3. Smallest change that meets the step's "Done when". No drive-by refactors. No new dependency without saying why.
4. External calls (Gemini, R2, FastAPI) always have timeouts and visible error states.
5. Tests: only security, authorization, database integrity and AI checks (plan §6 lists them per step). Never weaken,
   skip or delete a test to make it pass.
6. Run typecheck, lint and the step's tests before reporting. Report what you ran and saw, and what you did not verify.
7. Work on a branch per step with small commits. Never work on `main`, never force-push.
8. If unsure of a library or API detail, read the installed types or official docs. Don't invent functions.
9. Stop and ask when: schema/permissions/auth/invitations are involved, a security choice is unclear, the plan and code
   disagree, or the task seems to need something from plan §1.3.

## Frontend (design quality policy)
Read `DESIGN.md` and look at the running app before any UI work.
1. Inspect the existing app and understand its design language first.
2. Use installed design skills when relevant; don't invoke every skill.
3. New page or substantial redesign: use Oil UI to explore directions, then I choose one.
4. After building: Impeccable `critique`, then `audit`; fix what matters.
5. Animations and interactions: use Emil Kowalski's skills (`emil-design-eng`, `review-animations`, `improve-animations`).
6. Stageshow only for demos, marketing visuals and faux product UI (never inside the real app).
7. No new design system without an explicit reason. 8. Reuse existing components, tokens and interaction patterns.
9. Shared identity, different page compositions; not every page identical.
10. Test in a real browser at desktop (~1280 px) and mobile (~390 px) widths.
11. Review screenshots before calling the task done.
12. Prefer removing design elements to adding decoration.

## Definition of done (every task)
Code works, step's tests pass, typecheck and lint clean, no secrets or transcript text in logs, UI checked in a browser at
both sizes, decisions worth remembering added to `docs/decisions.md` as one line, and a short honest report.
````

### E.2 Task brief for the agent that builds

```text
Task: <one sentence>
Plan step: Step N, "<name>" in docs/PLAN.md  ·  Done when: <copy>  ·  Tests: <copy>
Files/areas likely involved: <list>
Out of scope: <list, including anything from plan §1.3 that is tempting>
Constraints: follow AGENTS.md. Write a short plan first and wait for approval.
Report: what you changed, what you ran and saw, what you did not verify, and any decision for docs/decisions.md.
```

### E.3 Brief for a review session (fresh context)

```text
Review the diff on branch <name> against AGENTS.md and docs/PLAN.md Step N. Read-only.
Check: workspaceId scoping and 404 for non-members; permissions only in permissions.ts; validation at the edge;
no secrets or transcript text in logs; timeouts and visible errors on external calls; scope creep (plan §1.3);
tests are not weakened. Return findings ranked by severity with file and line. Do not edit files.
```

### E.4 Brief for a fact-checking session

```text
Verify these facts from official documentation only: <list, e.g. the Gemini model ID and context window, token-counting call,
embedding output sizes; R2 endpoint format and token scopes; Neon pooled vs direct connection>.
For each: the answer, the source URL, and "could not verify" where that applies. Do not guess. Do not edit files.
```
