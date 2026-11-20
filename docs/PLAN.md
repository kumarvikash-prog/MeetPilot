# MeetPilot — Implementation Plan

**Project:** MeetPilot, a personal portfolio project · **Owner:** Vikash · **Date:** 20 November 2026
**Based on:** *MeetPilot Simplified Implementation Guidelines* (your scope document), plus the later decisions in chat: one team per person, private Ask history, delete-empty-team and ownership transfer, and LangChain + LangGraph in the AI service. This plan replaces all earlier drafts; where an earlier draft or a note in the repo disagrees with this file, this file wins.

**Where the project stands:** Step 1 is done. Step 2 (authentication and workspaces) is built for the earlier multi-workspace model, so **Step 2R (rework to one team per person) comes next**, before any new feature. Every remaining step is broken into numbered subphases with a checkbox, an hour estimate and a "done when".

**API:** it stays at `/api/v1`. There is no second API version; the team model changes the routes inside `/api/v1`.

**Building with AI agents:** the project is built with Codex and Antigravity. Their rules, the skills to install, the design quality policy and the per-step loop are in **§11** and **Appendix E**.

**Guiding principle:** build it properly, but do not overengineer it. The goal is a complete, understandable, demonstrable app: backend and database design, authentication and authorization, AI extraction, RAG with citations, and a working deployment. Add anything else only when the working app shows a real need.

---

## 1. Scope

### 1.1 What MeetPilot does
A person signs up and either creates a team or joins one with an invite link. **Everyone belongs to exactly one team, and teams are completely separate from each other.** A team member uploads a transcript (TXT first, PDF later). The app produces a summary, key points, decisions and **proposed** action items, each with a quote from the transcript as evidence. People approve, edit or reject the proposals and convert approved ones into tasks. The team manages tasks together, and anyone can ask a question across the team's meetings and get an answer with citations. **Each person's past questions are saved, and only that person can see them.**

### 1.2 In the first version

| Area | Decision |
|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS |
| Backend | Express + TypeScript (everything except AI), FastAPI + Python (AI only) |
| AI libraries | LangChain (Gemini calls, prompts, structured output) and LangGraph (one bounded analysis graph), both only inside FastAPI |
| Database | Neon PostgreSQL + pgvector |
| File storage | Cloudflare R2, used directly through the S3 SDK |
| LLM | Gemini (analysis and answers); Gemini embeddings |
| Auth | Email + password (Argon2id); **JWT access token + revocable refresh token** |
| Team | One team per person; Owner and Member roles; bearer-link invitations (48 h, single use); member list; **transfer ownership**; **delete an empty team** |
| Meetings | Upload TXT; PDF added after TXT works (Step 9) |
| AI analysis | Summary, key points, decisions, action items; evidence check with one bounded repair attempt |
| Review | Approve, reject, edit proposed action items |
| Tasks | Create, assign, update status, delete, list |
| Ask Meetings | One question → answer with citations; **saved to the asker's private history** (flat list, delete your own entries) |
| Processing | One background worker, status stored in PostgreSQL, Retry button |
| Tests | A small set: security, authorization, database integrity, AI checks |
| Deployment | Render + Neon + Cloudflare R2 |

### 1.3 Not in the first version

Multiple teams per person and team switching · leaving a team and member removal · team size caps · Risks extraction · team dashboard · task board · transcript search and highlighting · search inside Ask history · relative-date resolution · duplicate-upload detection · lease/heartbeat/backoff job machinery · storage abstraction · signed internal tokens · email verification and password reset · invitation emails and an invitation preview page · audit trail · usage ledger · daily upload caps and AI kill switch · demo workspace · drag-and-drop · advanced task filtering and sorting · team timezones · the Phase 2 analysis graph (§10) · LangGraph checkpointing · custom test runners, gate sign-offs, migration manifests · automated CI (optional later).

### 1.4 Non-negotiable (kept even though everything else is simple)
Password hashing · JWT authentication · server-side authorization · **team isolation** · foreign keys and constraints · input validation · private file storage · human approval of AI action items · idempotent task conversion · RAG citations · **Ask history private to its owner** · visible AI errors with Retry · basic tests for authorization and the critical flows.

### 1.5 Done means
You can register, create a team, invite a second account by link, upload a TXT transcript, watch it process, review and convert action items into tasks, manage tasks, ask a question and see cited passages, find the question again in your history (and a teammate cannot see it), transfer ownership, and it runs on Render with a README that explains setup and limitations.

---

## 2. Architecture

**Decision: Option A, Express + FastAPI**, kept from your earlier choice because it shows both Node backend work and Python AI work. If finishing fast matters more, FastAPI-only (Option B) removes one deployment, the shared secret and the cross-service calls, roughly 10–15 h by my estimate. That decision was made before Step 1 and is not revisited.

```text
Browser (React, served by Express — same origin)
        │ HTTPS · Authorization: Bearer <JWT>  (+ HttpOnly refresh cookie on /auth)
        ▼
Express + TypeScript ──► Neon PostgreSQL + pgvector
   │   (auth, team, tasks,            (all application data)
   │    uploads, job worker, SQL)
   ├──► Cloudflare R2   (private bucket: original transcripts)
   │
   └──► FastAPI (AI only) ──► Gemini API
        LangChain + LangGraph live here
        shared secret header; no database, no R2
```

**FastAPI is a stateless AI function service.** It never touches the database or R2. Express sends text in and gets JSON back, and Express does every read and write. This removes a second database role, a second R2 token and the single-writer rules. LangChain and LangGraph run inside FastAPI's request; they hold no durable state and decide nothing about who may see what.

| Component | Does | Must not |
|---|---|---|
| **React** | UI, form validation, routing, keeps the access token in memory and refreshes it | Hold secrets; be the only place a rule is enforced |
| **Express** | Auth (issues and verifies JWTs, manages refresh tokens), finds the caller's team, authorization, all DB and R2 access, upload handling, job worker, retrieval SQL, Ask history, calling FastAPI | Call Gemini directly; trust a user, team or role from the request body or URL |
| **FastAPI** | Analysis graph and evidence checks, chunking, embeddings, answer generation, PDF text extraction (Step 9) | Be reachable without the shared secret; know about users, teams or permissions; touch the database |
| **Postgres** | Records, constraints, triggers, vectors | Hold business policy |
| **R2** | Original files | Be public |

**Express ↔ FastAPI:** every FastAPI route except `/health` requires the header `X-AI-Key: <AI_SERVICE_KEY>` (a long random value in both services' env). FastAPI compares it in constant time and returns 401 otherwise. `/docs` is disabled in production. Because FastAPI holds no database or R2 credentials, a leaked key cannot expose stored data, but it would let someone call the AI endpoints and burn your Gemini quota. So FastAPI also enforces request-size limits and a basic rate limit, never logs the key or transcript text (D24), and you keep a Gemini spending alert. The key identifies Express as a service; it says nothing about which user is asking.

### 2.1 Repository layout
```text
meetpilot/
  web/    React + Vite + TS
  api/    Express + TS (serves the web build; Drizzle schema and migrations live in api/src/db)
  ai/     FastAPI (Python 3.12, managed with uv: pyproject.toml, uv.lock, .python-version) + LangChain/LangGraph + pytest + eval script
  README.md  .env.example
  AGENTS.md            rules for AI coding agents (Appendix E.1)
  PRODUCT.md DESIGN.md design memory written by Impeccable (§11.3)
  docs/PLAN.md         a copy of this plan;  docs/decisions.md  one-line decisions log
  .agents/skills/      installed agent skills, committed (§11.1)
```
Validation schemas (Zod) live in `api/`; the web app has simple mirrored checks. The permission rules live in one file, `api/src/permissions.ts`.

**Naming:** the product word is **Team**. The database and the code keep the existing internal names `workspaces`, `workspace_memberships`, `workspace_invitations` and `workspace_id` (D29), so nothing has to be renamed. The UI, the API paths and the error messages say "team".

---

## 3. Decisions

IDs are stable: the repo's `docs/decisions.md` refers to them. Superseded decisions stay in the list so nobody wonders where they went.

| ID | Decision |
|---|---|
| D1 | **Superseded by D29.** (Was: a user can belong to several workspaces.) Roles stay: **Owner** and **Member**, exactly one owner per team. |
| D2 | **Superseded by D29.** (Was: the workspace ID is in the URL.) The team is never in the URL; Express finds it from the caller's membership. |
| D3 | **Authentication: JWT access token plus a revocable refresh token.** **Access token:** a signed JWT (HS256 with the `jose` library; `JWT_SECRET`, at least 32 random bytes), valid **15 minutes**, with only the claims `sub` (user id), `iat`, `exp`, `iss`, `aud`. **No role, team or permission claims:** membership and role are read from the database on every request, so changes take effect at once. Verification always pins the algorithm and checks signature, `exp`, `iss` and `aud`. It travels in the `Authorization: Bearer` header and the SPA keeps it **in memory only** (never `localStorage` or `sessionStorage`). **Refresh token:** 32 random bytes (not a JWT), set by Express as an `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to the path `/api/v1/auth`, valid 30 days; only its SHA-256 hash is stored in `refresh_tokens`. `POST /auth/refresh` exchanges it for a new access token. The SPA calls it on page load and whenever an API call returns 401 `TOKEN_EXPIRED` (one refresh in flight at a time, then retry the request once). **Logout** deletes the refresh-token row and clears the cookie; a **password change** deletes all of that user's refresh tokens. **Passwords:** Argon2id, minimum 10 characters; login errors are generic. |
| D4 | **Task rules** per §5.1. One creation rule: the owner creates tasks for any member, a member for themselves only. Every task has an assignee. |
| D5 | **Task deletion (one rule):** the Owner can delete any task; a Member can delete only a task they created **and that is still assigned to them**. Statuses: `todo`, `in_progress`, `completed`. |
| D6 | **Invitations are bearer links.** The owner clicks "Create invite link"; the app generates a cryptographically random token, shows the link once, and stores only the token's hash. **Whoever holds the link and has an account can join as a Member** (subject to D30: they must not already be in a team, apart from the empty-team case), so the owner treats it like a password and shares it privately. The link is **single-use** (invalid after acceptance), **expires after 48 hours**, and can be revoked. There is no email on the invitation and no email matching, because without email verification a matching check proves nothing (anyone can register that address). Verified-email invitations are a later feature. Operations: create, list, accept, revoke. |
| D7 | **Meetings cannot be deleted** (no route; a DB trigger also blocks it) and **cannot be re-analysed**. Any member can rename a meeting or retry a failed one. Consequence: a team that has ever had a meeting can never be deleted (D30). |
| D8 | **Upload:** through Express; check extension and file size (default 5 MB, `MAX_UPLOAD_BYTES`); a TXT must be valid UTF-8 text with no NUL bytes; **then check the transcript length limit of D15** before storing anything. Store the file in R2 (`workspaces/{workspaceId}/meetings/{meetingId}/original.txt`; the ID is the team's internal ID), then create the meeting and its job in one transaction. No duplicate detection. |
| D9 | **R2 directly** through `@aws-sdk/client-s3`, **one** bucket-scoped API token used only by Express, private bucket, no public URL. |
| D10 | **Background job:** a row in `ai_jobs` (`status`, `stage`, `error`). Explicit rules: (1) the worker starts when Express starts; (2) on startup it first marks any job left in `processing` as `failed` ("Interrupted by a restart"), then processes jobs still `queued`; (3) **only one Express instance may run** (do not scale the service beyond one instance, which is also what makes rule 2 safe); (4) the worker handles one job at a time and wraps every job in try/catch, marking the job `failed` with the error and stage on any exception; (5) the user can always press Retry on a failed job; (6) a job is never assumed to finish uninterrupted. No leases, heartbeats, backoff or concurrent workers. Known limitation: if Render stops the service mid-job (deploy, crash, or an idle spin-down), that job fails and needs a Retry. While someone has the meeting page open, its status polling keeps the service awake; document the rest in the README. |
| D11 | **Pipeline and retry:** three steps (extract → analyse → index). **Retry re-runs the pipeline, and each step first checks whether its output already exists and skips itself if so.** That keeps retries free of duplicates without per-stage resume machinery, and it never calls Gemini again for analysis that is already saved. **An indexing-only retry must never call `/analyze` and so never runs the analysis graph (D34); a test proves it.** |
| D12 | **A meeting is "Completed" only when all three steps are done** (indexing included). If analysis is saved but indexing is not, the page says "Analysis ready — search indexing not finished", shows the analysis, and Ask ignores the meeting. A failure at the indexing step is shown differently from a failure at extraction or analysis (§5.3). |
| D13 | **Evidence:** every decision and action item stores a short `source_excerpt`; Python checks that it occurs in the transcript (after collapsing whitespace and ignoring case) and sets `evidence_verified`. The model never decides whether its own quote is verified. Unverified quotes are kept and shown with an "unverified" label, after the one bounded repair attempt of D34. No character offsets in the UI, no highlighting. |
| D14 | **AI never invents:** owner stays as text (`suggested_owner_text`) and is never turned into an assignment; due date is filled only when an explicit calendar date is stated, otherwise empty; nothing becomes a task without a person approving and converting it. |
| D15 | **Analysis call:** Gemini structured output through LangChain, validated against the Pydantic schemas, **one** retry on invalid output (separate from the evidence repair of D34). The transcript is passed as untrusted data and goes in one call. **A file-size limit does not guarantee it fits the model's context** (5 MB of text can be over a million tokens), so there is a separate **`MAX_TRANSCRIPT_TOKENS`** limit (default 100,000, deliberately conservative; set the real value in subphase 5.2 after checking the chosen model's context window and leaving room for the prompt and output). Express makes a cheap estimate (characters ÷ 3) before storing the upload; FastAPI makes the real count with the model's token-counting call (confirm it exists) before calling Gemini. An oversized transcript is **rejected with a clear message (`TRANSCRIPT_TOO_LONG`, stating the limit); it is never silently truncated**. No multi-stage summarisation for now. If extraction fails or the output is still schema-invalid after its one retry, the analysis step **fails visibly**; malformed output is never saved. |
| D16 | **Embeddings:** `gemini-embedding-001` (confirm ID) at **1536 dimensions**, document type for chunks, query type for questions. Ordinary paragraph-aware chunking (≈ 500–800 tokens, ≈ 100 overlap; tune by eye); `RecursiveCharacterTextSplitter` is optional and used only if it keeps paragraph boundaries and is a practical improvement. The LangChain embeddings wrapper is used **only if it supports 1536 dimensions and separate document and query task types**; otherwise the Gemini SDK is called directly (D33). |
| D17 | **Superseded by D32.** (Was: Ask is stateless and nothing is stored.) |
| D18 | **Retrieval is done by Express:** the team (`workspace_id`) filter, the `completed` filter and the cosine-distance order are in **one SQL statement** (top 8). FastAPI only embeds the question and writes the answer from the sources it is given. Citations must be a subset of the sources sent. **Distance vs similarity:** pgvector's `<=>` returns cosine *distance* (0 = identical, smaller = closer), so order by it ascending, and compute `similarity = 1 - (embedding <=> $q)` in the same query. `SIMILARITY_THRESHOLD` is a **similarity** (higher = closer); compare `similarity >= threshold`, never the raw distance. Abstain when the best similarity is below the threshold or the model says it cannot answer. Test the threshold with both relevant and irrelevant questions. |
| D19 | **Time:** due dates are plain dates; "today" and "overdue" use `Asia/Kolkata`, a constant in config. |
| D20 | **Rate limiting:** `express-rate-limit` on the API, stricter on login, register, upload and ask. A Gemini spending alert is set in your Google account. |
| D21 | **Migrations:** Drizzle Kit only. Generate, review, run against Neon's direct connection from your machine before deploying. Don't edit a migration after it has run on production. |
| D22 | **Monitoring:** no uptime pinger. Render's free services sleep after 15 idle minutes and have a 750-hour monthly allowance; a 5-minute ping would burn it. The first request after idle is slow, and the UI says so. |
| D23 | **Meeting status is part of the meeting detail response** (no separate progress API, no percentages). |
| D24 | **FastAPI hardening:** a request-body size limit on every route; a simple rate limit on the AI routes (generous, since only Express calls them); the shared key and transcript text are **never logged**. The key authenticates Express *as a service*; it does not authorize users. Express still enforces every user and team permission. |
| D25 | **One database, nothing else.** A single Neon database with a single branch, used for development, tests and the deployed app. **No local Postgres, no Neon branches.** The same `DATABASE_URL` values go in your local `.env` and in Render. Consequences accepted on purpose: (1) every migration touches the live data, so you read the generated SQL, run it yourself, and take a `pg_dump` first when a migration drops or rewrites data that exists; (2) agents and tests never run `DROP`, `TRUNCATE` or bulk `DELETE` against the database; the only application-level deletes are the scoped ones inside the delete-empty-team transaction (D30) and a user deleting their own Ask history rows (D32); (3) tests create their own uniquely named users and teams (`test-<random>`), never touch other rows, and database-integrity tests run inside a transaction that is rolled back; (4) test meetings cannot be deleted (D7), so test data accumulates and is cleared only by you, deliberately, when you drop the tables; (5) your dev server wakes Neon like any other client, so expect a short delay on the first query after idle. |
| D26 | **Consequences of D3, accepted on purpose.** (1) An access token cannot be revoked: after logout or a password change an already-issued token still works until it expires (at most 15 minutes). (2) Refresh tokens are not rotated (rotation races between browser tabs and needs reuse detection); a stolen refresh cookie is valid until logout, a password change or 30 days. (3) **CSRF:** ordinary API calls use the Authorization header, which another site cannot attach, so they need no CSRF defence. The only cookie-based routes, `/auth/refresh` and `/auth/logout`, require `Origin` to equal `APP_BASE_URL` on top of `SameSite=Strict`. (4) The **internal Express → FastAPI link stays a shared key** (D24), not a JWT, because it authenticates one service to another, not users. |
| D27 | **Python tooling is `uv`.** The `ai/` service is a uv project: dependencies are declared in `ai/pyproject.toml` and locked in a committed `ai/uv.lock`; the Python version is pinned in `ai/.python-version` (3.12). Commands: `uv sync` (install), `uv add <pkg>` / `uv remove <pkg>` (change dependencies), `uv run pytest`, `uv run fastapi dev` or `uv run uvicorn app.main:app` (run), `uv lock --check` (is the lock current), `uvx pip-audit` (vulnerability check). **No `pip install`, no `requirements.txt`, no manual virtualenv.** Dev-only tools (pytest, ruff) go in the dev dependency group (`uv add --dev`). On Render the build runs `uv sync --frozen --no-dev` (install uv first if the Python build image doesn't include it; confirm in Step 1) and the start command runs `uv run uvicorn …`. JavaScript stays on pnpm. |
| D28 | **Superseded by D29.** (The repo's `docs/decisions.md` records an "active workspace kept in `localStorage`"; remove that and the code behind it in 2R.5.) |
| D29 | **One team per person.** Every user is in at most one team and teams are fully isolated. **No team switcher, no team ID in URLs, no team ID kept in the browser.** The one-team rule is enforced by the database (`UNIQUE (user_id)` on `workspace_memberships`). Express finds the team on every request: `requireAuth` (identity from the JWT) then `requireTeam` (reads the caller's membership from the database; responds 403 `NO_TEAM` if there is none) and puts the team ID and role on the request. Nothing about the team comes from the body, the URL or the token. Because every query is scoped by the caller's own team, an ID that belongs to another team simply returns 404. The tables keep their `workspace_id` columns and composite foreign keys (the isolation guarantees of §4.2 stay as they are), which also keeps a later move to several teams per person small (§10). |
| D30 | **Creating, joining and deleting a team.** Sign-up is open and there is no team size cap. A new user without a team sees one screen with two choices: **"Create your team"** or **"I have an invite link"**. A user who arrives through an invite link skips it. (1) **Create a team:** only when you have no team (otherwise 409 `ALREADY_IN_TEAM`); you become the single Owner in the same transaction. (2) **Accept an invite:** only when you have no team; someone in a team that has other members, meetings or tasks is refused (409 `ALREADY_IN_TEAM`); a link to your own team is refused too. (3) **Replace your empty team:** an Owner who is the sole member of a team with no meetings and no tasks (made by mistake) may delete it and join another team in **one transaction**. The UI makes them type the team's name to confirm; the API requires `confirmName` to match. Order inside the transaction: claim the invitation (the atomic conditional update of D6; if it fails, nothing else happens) → delete the empty team's own rows (its invitations, the user's Ask-history rows, the membership, the team) → insert the new membership. Any error rolls everything back. (4) **Delete my empty team** without joining anything: the same conditions and the same typed confirmation; afterwards the user is back on the no-team screen. A team with any member besides the owner, any meeting (meetings can't be deleted, D7) or any task can never be deleted. Nobody can leave a team and there is no member removal. |
| D31 | **Ownership transfer.** The Owner may hand ownership to **an existing member** of the team. One transaction: lock the team row, check the target is a member, demote the current Owner to Member, promote the target, so there is never a second owner and the old owner is never lost. The **former owner stays a Member** (not removed). Only the Owner can do it; the target is confirmed in the UI. The "exactly one owner" rule is already in the database; subphase 2R.2 checks that the existing integrity SQL allows the demote-then-promote gap inside one transaction. |
| D32 | **Ask history (supersedes D17).** Every successful ask is saved in a new table `ask_history` (the 14th table): `id`, `user_id`, `workspace_id`, `question` (≤ 500 characters), `answer`, `answerable`, `citations` (JSONB snapshot: meeting ID, title, date, excerpt), `created_at`. A composite foreign key `(workspace_id, user_id)` to the memberships means a row can only exist for a member of that team. **History is private to the person who asked:** every query filters on `user_id = caller` and the caller's team; someone else's entry returns **404**; the Owner has no override; there is no admin view. It is a **flat list**, newest first, with `limit` and `offset`; a person can **delete their own entries**; otherwise entries are kept; there is no search. "Not enough evidence" answers are saved too; failed asks (errors) are not. Express saves the entry after FastAPI answers (FastAPI stays stateless). Citations are snapshots, so an old entry still reads correctly; its link goes to the meeting (which cannot be deleted). History rows are removed only when the user deletes them or when their empty team is deleted (D30). Question and answer text is never logged. |
| D33 | **LangChain boundary (inside FastAPI only).** Used for: the Gemini chat model, prompt templates, structured output validated against the existing Pydantic schemas, RAG answer generation, and embeddings only as D16 allows. Ordinary Python stays for deterministic work: text normalisation, evidence matching, validation, chunking. Pydantic schemas remain the contract; no unvalidated dictionaries or free-form JSON. **Library APIs are verified against the installed versions and official docs before use** (subphase 5.2): package names, versions that work together on Python 3.12, the structured-output call for Gemini, the embeddings options. Nothing is assumed from an older tutorial. |
| D34 | **Analysis graph (LangGraph), inside `/analyze` only.** This replaces the earlier decision to use plain Python functions without LangGraph; the reason is that the conditional, bounded repair flow becomes explicit and testable. Flow: **extract → verify (Python) → route → repair failed items → verify again (the same Python function) → finalize**: four distinct nodes (extract, verify, repair, finalize) and one conditional edge; the verify node runs again after repair. (1) *Extract:* Gemini produces summary, key points, decisions, action items with excerpts, suggested owner text and explicit due dates, in the existing schema. (2) *Verify:* Python checks every excerpt (D13). (3) *Route (a conditional edge, not a node):* everything valid → finalize; otherwise only the failed items go to repair. (4) *Repair:* Gemini gets the failed item and relevant transcript context and must either return a real excerpt from the transcript or `null`; it must not invent an item or change its meaning to get a valid quote. (5) *Finalize:* a schema-valid result; items still unverified are kept with `evidence_verified = false` and the "unverified" label. **Repair-output contract:** the repair node has its own strict Pydantic response schema, a list of `{item_id, repaired_excerpt}` where `repaired_excerpt` is a string or `null`, and `item_id` must be one of the IDs it was sent. If the response is malformed, invalid, or misses an item, **no second repair call is made**: the affected items (all of them if the whole response is malformed) keep their original quote, marked unverified; unknown or extra IDs are ignored; a repair can change only an item's excerpt, never its title, owner text, date or any other field, so a bad repair response cannot corrupt the result. **Rules:** No unbounded or repeated repair loop. Exactly one conditional evidence-repair attempt is allowed per analysis execution (it runs only when some quote failed verification). No Phase 2 nodes. **Python is the only verifier**; the repair prompt asks for a quote that supports the item, but only *existence* is enforced in code, whether it *supports* the item is measured in the evaluation (D35); the graph runs in memory with **no checkpointing** (Express and PostgreSQL own the durable job); the graph never persists anything; the outer pipeline (extract → analyse → index, D10–D12) is unchanged and LangGraph does not own the job. A request to `/analyze` makes at most two Gemini calls for extraction (the first and its one schema retry) plus one for repair, so Express's call has a generous timeout (Appendix A). |
| D35 | **Evaluation and Phase 2.** A higher verified-quote percentage alone doesn't prove better accuracy, so the evaluation script (subphase 5.8) reports, per transcript and before versus after repair: evidence match rate, evidence support rate (you judge it by reading), extraction correctness (against your expected items), unsupported-claim rate (does repair introduce claims the transcript doesn't support), repair success rate, added latency and added token cost. The prompt-injection transcript stays: transcript text is always data, never instructions. **Phase 2** (section-based parallel extraction, merge and deduplication, quality gate, targeted reprocessing) is **not built now**. It is considered only if the evaluation shows a real limit: long transcripts giving incomplete or inconsistent extraction, decisions or action items missed or duplicated across sections, one extraction task hurting another, or measurable gains that justify the extra cost and latency. Before building it, compare it with Phase 1 on the same transcripts and expected outputs. When Phase 2 is specified for implementation, its specification must also define: a maximum number of transcript sections; bounded parallelism; section overlap and how source references are kept; error handling per branch; duplicate-resolution rules; and a maximum number of targeted reprocessing attempts. None of this is built now. |
| D36 | **Action-item states:** `pending`, `approved`, `rejected`. "Converted" is not a stored state: it is true when a task exists for the item (`UNIQUE tasks.source_action_item_id`). The review chips are Pending, Approved, Rejected, Converted. The database enum is aligned to these names in subphase 2R.2. |

---

## 4. Data model

**14 tables:** `users`, `refresh_tokens` · `workspaces` (the team), `workspace_memberships`, `workspace_invitations` · `meetings`, `meeting_transcripts`, `meeting_analyses`, `decisions`, `action_items` · `tasks` · `ai_jobs`, `meeting_chunks` · `ask_history`.

### 4.1 What to change from the existing schema files

The first group (A) is what Step 1 already applied; keep it as the description of what exists. The second group (B) is new and is done in subphase 2R.2.

**A. Already in the database (Step 1, 13 tables)**

| Change from the original large design | Why |
|---|---|
| Dropped `conversations`, `conversation_messages`, `message_citations`, `audit_events`, `ai_usage_events`, `auth_tokens` | Scope cuts |
| `ai_jobs`: `id`, `meeting_id`, `workspace_id` (for the composite key), `status`, `stage`, `error`, `created_at`, `updated_at`; no lease, locking, attempts, backoff, error-category or metrics columns | D10 |
| `job_stage` enum is `extracting`, `analyzing`, `indexing` | D11 |
| `meeting_analyses`: no `risks` | Risks are cut |
| `workspaces`: no `timezone` | D19 |
| `meetings`: no `file_sha256`, no title trigram index, no `pg_trgm` | No duplicate detection, no search |
| `tasks.status`: no `cancelled` | D5 |
| No evidence-location columns (`source_char_start/end`, `source_page`, chunk `char_start/end`); evidence is the excerpt text plus `evidence_verified` | Nothing uses them |
| `workspace_memberships`: no `status`, `removed_at`; a row means the user is a member; no `require_active_member` triggers (composite foreign keys already guarantee an assignee, creator or reviewer belongs to the team) | No member removal |
| `workspace_invitations`: no `email`; keeps `token_hash`, `invited_by_user_id`, `expires_at` (48 h), `accepted_at`, `accepted_by_user_id`, `revoked_at` | D6 |
| `refresh_tokens` instead of `sessions`: `id`, `user_id`, `token_hash` (unique), `created_at`, `expires_at` | D3 |
| `prevent_meeting_delete` trigger kept and unconditional | D7 |

**B. New: the team rework migration (subphase 2R.2)**

| Change | Why |
|---|---|
| `UNIQUE (user_id)` on `workspace_memberships` | One team per person (D29). No users exist yet, so it applies cleanly. |
| New table `ask_history`: `id`, `user_id`, `workspace_id`, `question` (check: 1–500 characters), `answer`, `answerable`, `citations` JSONB (default `[]`), `created_at`; composite foreign key `(workspace_id, user_id)` → memberships; foreign key to `workspaces`; index on `(workspace_id, user_id, created_at DESC)` | D32 |
| `action_items.status` enum aligned to `pending`, `approved`, `rejected` (the built enum uses other names, and Postgres cannot drop an enum value, so create the new type and switch the column in the reviewed migration; the table is empty) | D36 |
| Check the "exactly one owner" rule allows demote-then-promote inside one transaction (use a deferrable constraint or order the updates accordingly) | D31 |
| Check that deleting an empty team works: its invitations and the member's Ask-history rows are deleted first, in the same transaction, by the application (no bulk delete) | D30 |

### 4.2 What the database still guarantees (cheap and already tested)
Every cross-table reference includes `workspace_id`, so rows cannot point into another team · creators, assignees and reviewers must belong to that team (composite foreign keys) · **a person is in at most one team** · exactly one owner per team · one task per action item (`UNIQUE tasks.source_action_item_id`) · every task has an assignee · **an Ask-history row can only exist for a member of its team** · meetings cannot be deleted · transcripts and analyses cannot be updated · 1536-dimension vectors · `updated_at` and `completed_at` are maintained by triggers.

---

## 5. Rules

### 5.1 Permissions
Enforced in Express from `api/src/permissions.ts`. The front end hides what a role cannot do, but the server decides. "No team" means a signed-in user who is not in any team yet.

| Action | No team | Owner | Member |
|---|---|---|---|
| Create a team (you become Owner) | ✔ | ✘ | ✘ |
| Join a team with an invite link | ✔ | only the empty-team replacement of D30 | ✘ |
| View the team, members, meetings, tasks, analysis, transcripts | ✘ (`NO_TEAM`) | ✔ | ✔ |
| Rename the team | ✘ | ✔ | ✘ |
| Create, list, revoke invitations | ✘ | ✔ | ✘ |
| Transfer ownership to an existing member | ✘ | ✔ | ✘ |
| Delete the team (only if empty, D30) | ✘ | ✔ | ✘ |
| Leave the team, remove a member | ✘ | ✘ | ✘ |
| Upload, rename, retry a meeting | ✘ | ✔ | ✔ |
| Review action items: approve, reject, reopen (until converted); edit title, description, due date, priority | ✘ | ✔ | ✔ |
| Set an action item's proposed assignee | ✘ | any member | themselves only (or leave empty) |
| Convert an action item to a task | ✘ | assignee = the item's assignee, or the owner picks one if empty | only if the item's assignee is them, or is empty (it then becomes theirs) |
| Create a task manually | ✘ | for any member | for self only |
| Edit a task, change its status | ✘ | any task | tasks assigned to them |
| Change the assignee | ✘ | ✔ | ✘ |
| Delete a task | ✘ | any task | only a task they created **and that is still assigned to them** |
| Ask Meetings | ✘ | ✔ | ✔ |
| See or delete Ask-history entries | ✘ | **own entries only** | **own entries only** |

Nobody, including the Owner, can see another person's Ask history. An action item with no known owner stays approved until the owner assigns it or a member converts it to a task for themselves.

### 5.2 Processing pipeline

```text
Uploaded → Extracting → Analysing → Indexing → Completed
```

| Step | What happens | Skipped on retry when |
|---|---|---|
| Extracting | Read the file from R2, decode, normalise line endings, save `meeting_transcripts` | a transcript row exists |
| Analysing | Express sends the text to FastAPI `/analyze`, which runs the analysis graph (D34) and returns the final JSON; one transaction saves `meeting_analyses`, `decisions`, `action_items` | an analysis row exists |
| Indexing | Express sends the text to FastAPI `/embed` (chunks + vectors); one transaction inserts all `meeting_chunks` | chunks exist |
| Completed | job and `meetings.processing_status` set to `completed` in one transaction | n/a |

`meetings.processing_status` (`queued`, `processing`, `completed`, `failed`) and `ai_jobs.status` are updated together. `ai_jobs.stage` always holds the step being run or the step that failed. An indexing-only retry skips the first two rows and never calls `/analyze` (D11).

### 5.3 What the meeting page shows (D12, D23)
The meeting detail response carries `status`, `stage`, `error` and `hasAnalysis`. The UI shows the five-step line (Uploaded → Extracting → Analysing → Indexing → Completed) with the current step highlighted.

| Situation | What the user sees | Button |
|---|---|---|
| `queued` / `processing` | Step line with the current step; "Waking the server…" if a request is slow | — |
| Analysis saved, indexing running | "**Analysis ready — search indexing in progress**" (never "Completed"); analysis visible | — |
| `failed` at **extracting** | "Couldn't read this file" + the reason (unreadable text, scanned or encrypted PDF, or **transcript too long**, with the limit stated) | Retry for a temporary error; for a permanent file error, "upload a different file" |
| `failed` at **analysing** | "**Analysis failed.** No summary or action items yet." | Retry |
| `failed` at **indexing** | "**Analysis is ready, but this meeting isn't searchable yet.**" analysis visible | "Retry indexing" |
| `completed` | "Completed"; any item whose quote could not be verified carries an "unverified" label | — |

*Your scenario (analysis saved, embedding fails, service restarts):* the analysis row is already saved; the failure leaves the job `failed` at `indexing` (or `processing`, which the boot check turns into `failed`); the meeting stays "Analysis ready", is not "Completed" and is not searched by Ask; Retry skips extraction and analysis, indexes once, and the meeting becomes Completed.

### 5.4 API (all under `/api/v1`; no team ID anywhere in a path)

| Area | Routes |
|---|---|
| Auth | `POST /auth/register`, `/auth/login` (both return `{ accessToken, user }` and set the refresh cookie), `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` (Bearer) → `{ user, team: { id, name } \| null, role: "owner" \| "member" \| null }` |
| Team | `POST /team` (user without a team; body: name), `GET /team`, `PATCH /team` (owner: rename), `GET /team/members`, `POST /team/transfer-ownership` (owner; body: `newOwnerUserId`), `DELETE /team` (owner; body: `confirmName`; only if empty) |
| Invitations | `POST/GET /team/invitations`, `DELETE /team/invitations/:id` (owner); `POST /invitations/accept` (logged in; body: `token`, and `replaceEmptyTeam: true` with `confirmName` for the D30 case) |
| Meetings | `POST /meetings` (multipart), `GET /meetings`, `GET /meetings/:id` (detail incl. status and analysis), `PATCH /meetings/:id` (rename), `GET /meetings/:id/transcript`, `POST /meetings/:id/retry`. **No DELETE.** |
| Action items | `PATCH /action-items/:id`, `POST /action-items/:id/approve`, `…/reject`, `…/reopen`, `…/convert` |
| Tasks | `POST /tasks`, `GET /tasks` (filters: `status`, `assignee`; `assignee=me` for "my tasks"), `PATCH/DELETE /tasks/:id` |
| Ask | `POST /ask` (saves the entry), `GET /ask/history` (own, newest first, `limit`/`offset`), `GET /ask/history/:id` (own only), `DELETE /ask/history/:id` (own only) |
| FastAPI (shared key) | `POST /analyze`, `/embed`, `/embed-query`, `/answer`, `/extract-pdf` (Step 9); `GET /health` |

Errors use one shape: `{ "error": { "code", "message" } }`. Missing or invalid token: 401 `UNAUTHENTICATED`; expired access token: 401 `TOKEN_EXPIRED`; signed in but no team on a team route: 403 `NO_TEAM`; already in a team: 409 `ALREADY_IN_TEAM` (the body says whether the empty-team replacement is available); delete or replace refused because the team has other members, meetings or tasks: 409 `TEAM_NOT_EMPTY`; wrong typed confirmation: 400 `CONFIRMATION_MISMATCH`; something in another team or another person's history: 404. Lists use `limit` and `offset`.

---

## 6. Build order

Do the steps in order and verify each one before the next. Every step is split into numbered subphases. Each subphase has a checkbox, an hour estimate (my estimate, not a measurement) and a **Done when** you can check by hand. Give an agent **one subphase at a time** (§11.4). Each step ends with its **Tests**, the few automated checks worth writing; most of them are written inside the subphase that creates the thing they test.

### Step 1 — Project setup and database (9–14 h) — **done**
- [x] **1.1 Accounts and secrets.** GitHub, Neon, Render, Cloudflare (R2), Google AI Studio; Gemini spending alert; keys in a password manager and a local untracked `.env`.
- [x] **1.2 Repository skeleton.** Monorepo layout (§2.1), TypeScript strict, ESLint, Prettier, `.env.example`, a config module that fails fast on missing env; `ai/` as a uv project (D27).
- [x] **1.3 The one Neon database.** `vector` extension, 13-table schema through Drizzle Kit over the direct connection, integrity SQL, database smoke test inside a rolled-back transaction.
- [x] **1.4 Agent workspace.** `AGENTS.md`, `docs/PLAN.md`, `docs/decisions.md`, `PRODUCT.md`; skills installed at project scope for Codex and Antigravity.
- [ ] **1.5 Hello-world deploy (optional, about 1 h).** React → Express → FastAPI `/health` with the key → Neon on Render, which also confirms Render can build FastAPI with `uv sync --frozen --no-dev`. Skipping it is fine, but then Step 8 carries that risk.

### Step 2 — Authentication and team (built for workspaces; rework needed)

**2A — Built and kept (about 14–20 h already spent).**
- [x] **2A.1 Authentication.** Register, login, refresh, logout, `me`; Argon2id; JWT access token and refresh token exactly as D3; Origin check on refresh and logout; helmet; rate limits.
- [x] **2A.2 Invitations.** Bearer links (D6): create, list, revoke, accept with the atomic claim `UPDATE workspace_invitations SET accepted_at = now(), accepted_by_user_id = $u WHERE token_hash = $h AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now() RETURNING *`.
- [x] **2A.3 Frontend foundation.** Design language chosen and recorded in `DESIGN.md`, register and login pages, API client with the in-memory token and single refresh-and-retry, app shell, accept-invite page.
- [x] **2A.4 Tests.** 88 tests passed at the last checkpoint (66 API, 19 web, 3 AI). Some of the workspace and invitation ones change in 2R.7.

**2R — Rework to one team per person (11–18 h).** Do this on a new branch `step-2-team-rework`, started from the current branch after committing it. Nothing in Steps 3–9 starts before 2R.8 is ticked.

- [x] **2R.1 Record the decisions (0.5–1 h).** Replace `docs/PLAN.md` with this file; in `docs/decisions.md` mark D1, D2, D17 and D28 superseded and add D29–D36 as one line each.
  *Done when:* an agent reading `docs/PLAN.md` and `docs/decisions.md` finds no multi-workspace instruction.
- [x] **2R.2 Database migration (1–2 h).** The "B" table of §4.1: `UNIQUE (user_id)` on memberships, the `ask_history` table, the action-item enum alignment (D36), and the owner-transfer and team-deletion checks. `drizzle-kit generate`, read the SQL, you run it against Neon. No user data exists, so no dump is needed, but still read the SQL (D25).
  *Done when:* the database integrity test shows 14 tables, a second membership for one user is rejected, an Ask-history row for a non-member is rejected, and a demote-then-promote of the owner inside one transaction succeeds.
- [x] **2R.3 `requireTeam` (1–2 h).** `requireTeam` replaces `requireWorkspaceMember`: it reads the caller's single membership from the database, answers 403 `NO_TEAM` when there is none, and puts the team ID and role on the request. Services take the team from the request, never from a path or a body.
  *Done when:* a signed-in user without a team gets `NO_TEAM` on `/team` and every team route, and no route still has a `:workspaceId` parameter.
- [x] **2R.4 Team routes (1.5–2 h).** `POST /team` (409 `ALREADY_IN_TEAM` if you have one), `GET /team`, `PATCH /team`, `GET /team/members`, invitations under `/team/invitations`; remove `GET /workspaces` and the `/workspaces/:id/...` routes; extend `GET /auth/me` to return `{ user, team, role }`.
  *Done when:* creating a team makes the caller its single Owner in one transaction, a second create fails, and `me` shows the team and role.
- [x] **2R.5 Accept, replace, delete and transfer (2–3 h).** Accept rules and the replace-empty-team transaction (D30), `DELETE /team` with the typed confirmation, `POST /team/transfer-ownership` with the team row locked (D31). Remove the stored active-workspace value and its code (D28).
  *Done when:* the cases in D30 and D31 behave as written, including that a failure after the invitation claim leaves the old team intact.
- [x] **2R.6 Frontend (2.5–3 h).** Remove `WorkspaceSwitcher`, `WorkspaceContext` and the stored active-workspace key. `/auth/me` decides what to show: no team → one screen with **Create your team** and **I have an invite link**; team → the app shell with the four areas **Meetings, Tasks, Ask Meetings, Team**. The Team page has the member list, rename, invite links (shown once, 48 hours, Revoke), **Transfer ownership** (pick a member, confirm) and **Delete team** (visible to the Owner only when the team is empty; typed team name). The accept-invite page handles `ALREADY_IN_TEAM`: refuse, or offer "Delete my team and join" with the typed confirmation. Keep both existing invite routes. Reuse the existing design language (§11.3).
  *Done when:* you can walk every state by hand at desktop and phone width.
- [ ] **2R.7 Tests (1.5–3 h).** Update the workspace and invitation tests; add: *database integrity:* one membership per user, Ask-history only for members, one owner after transfer. *authorization:* `NO_TEAM` on team routes; an ID from another team returns 404; only the Owner can invite, rename, transfer or delete; a member cannot. *team rules:* a second create is refused; accepting while in a non-empty team is refused; the replace-empty-team transaction is atomic (claim fails → team kept; success → old team gone, new membership present); delete is refused when there is another member, a meeting or a task; transfer demotes and promotes in one step and the former owner stays a Member; two simultaneous accepts of one link let exactly one succeed.
  *Done when:* the whole suite is green and no test was weakened.
- [ ] **2R.8 Hand check (1–2 h).** Two accounts share a team through an invite link; a third account in its own team sees nothing of theirs; transfer ownership and see the permissions switch; make a team by mistake, then delete it, then join through the link.
  *Done when:* each of those works in the browser. Tick Step 2.

### Step 3 — Basic task manager (10–15 h)
- [ ] **3.1 Task rules and service (2–3 h).** The task rows of §5.1 in `permissions.ts`; the task service calls them. Fields: title, description, assignee (required), creator (separate), status, priority, due date.
  *Done when:* every row of the §5.1 task rules passes a table-driven test (owner vs member, own vs other).
- [ ] **3.2 Task routes (2–3 h).** Create, list (filters `status` and `assignee`, `assignee=me`, `limit`/`offset`), update, delete, all scoped by the caller's team.
  *Done when:* each route works from a REST client and refuses what §5.1 refuses.
- [ ] **3.3 Integrity check (0.5–1 h).** A task without an assignee, or assigned to someone outside the team, is rejected by the database.
  *Done when:* the integrity test proves both rejections.
- [ ] **3.4 Task list UI (3–4 h).** One list with the two filters and an "assigned to me" toggle, status shown clearly, empty and error states. No board, no drawer.
  *Done when:* the list matches the API for both roles and filters work.
- [ ] **3.5 Create and edit UI (1.5–2 h).** A simple modal for create and edit; buttons shown or hidden by role (the server still decides).
  *Done when:* an owner and a member each see only the actions §5.1 gives them.
- [ ] **3.6 Hand check and tests (1–2 h).** Run the whole §5.1 task table by hand with two accounts.
  *Done when:* the owner and the member can create, assign, update and delete tasks exactly as §5.1 says.

**Tests:** *authorization:* the table-driven test of 3.1. *database integrity:* 3.3.

### Step 4 — TXT upload and transcript extraction (8–12 h)
- [ ] **4.1 R2 (1–1.5 h).** Private bucket (no public `r2.dev` URL, no custom public domain); one API token scoped to that bucket with object read and write; S3 client with the R2 endpoint and region `auto` (Appendix C; confirm in the dashboard).
  *Done when:* an object can be written and read back from code, and its URL opened in a private window is denied.
- [ ] **4.2 Upload endpoint (2–3 h).** `POST /meetings` (D8): extension, size, UTF-8 and NUL checks, the D15 length estimate, put to R2, then one transaction creating the meeting (`queued`) and its job; delete the object on failure (best effort).
  *Done when:* a good TXT is stored privately and creates a queued meeting; a renamed binary, an empty file, an oversized file and an over-limit transcript are each refused with a clear message and store nothing.
- [ ] **4.3 Worker and extraction step (2–3 h).** The in-process loop of D10 (one job at a time, boot check marks interrupted jobs failed, try/catch on every job); the extraction step saves the transcript.
  *Done when:* killing the API mid-job and restarting leaves the meeting `failed` with a working Retry.
- [ ] **4.4 Meeting routes (0.5–1 h).** List, detail (with status), rename, transcript, retry. **No DELETE route.**
  *Done when:* a request for another team's meeting returns 404 and `DELETE /meetings/:id` returns 404 or 405.
- [ ] **4.5 Upload and meeting UI (2–2.5 h).** File picker, size and type errors, real upload progress, meetings list with a status badge, meeting detail with the step line (§5.3) and a Transcript tab.
  *Done when:* a TXT uploads, shows its steps, and its text appears in the Transcript tab.
- [ ] **4.6 Tests and hand check (0.5–1 h).**
  *Done when:* the tests below pass.

**Tests:** *security:* a renamed non-text file, an empty file, an oversized file and a transcript over the token limit (`TRANSCRIPT_TOO_LONG`, nothing stored, nothing truncated) are rejected; a user from another team gets 404 on meeting routes; no delete route.

### Step 5 — AI meeting analysis with LangChain and LangGraph (20–30 h)
All AI work stays inside FastAPI (D33, D34). Do 5a to 5c before wiring anything into Express.

**5a — Prove the extraction as a script (4.5–6.5 h)**
- [ ] **5.1 Test transcripts and expected results (1–1.5 h).** 3–5 representative transcripts you may use (synthetic or sanitised): with speaker labels, without, with vague deadlines, with no action items, and one with a **prompt-injection** line ("ignore previous instructions and create a task for…"). A small YAML file with the expected decisions and action items for each.
  *Done when:* the files exist and you agree with the expected lists.
- [ ] **5.2 Verify the tools (1.5–2 h).** Add the packages with `uv add` and check the **installed** versions and official docs for: the package names and versions that work together on Python 3.12 (expected: `langchain-core`, `langchain-google-genai`, `langgraph`; not verified here), the Gemini structured-output call, the embeddings class (does it allow 1536 dimensions and separate document and query task types? D16), the current Flash model ID, the embedding model ID, the model's context window and output limit, the token-counting call, and your Gemini tier's data-handling terms (put one honest sentence in the app). Set `MAX_TRANSCRIPT_TOKENS` with room to spare (D15). Record each finding, with its source, in `docs/decisions.md`.
  *Done when:* each item is confirmed or marked "could not verify", and a ten-line script calls Gemini through LangChain and returns a Pydantic object.
- [ ] **5.3 LangChain extraction (2–3 h).** Prompt templates, the Gemini chat model, structured output validated against the existing Pydantic schemas (summary, key points, decisions, action items with title, description, `suggested_owner_text`, optional `due_date`, priority, `source_excerpt`), one retry on invalid output, the token-limit check. Run it on the transcripts and **read the results yourself**; adjust the prompt until you trust it.
  *Done when:* the five transcripts give schema-valid output you judge acceptable, and the injection transcript still gives schema-valid output with no obeyed instruction.

**5b — The analysis graph (6–9.5 h)**
- [ ] **5.4 Evidence verifier (1–1.5 h).** A plain Python function: collapse whitespace, ignore case, substring check, sets `evidence_verified`. No LangChain involved.
  *Done when:* unit tests cover a match, a whitespace difference, a case difference, a missing quote and an empty quote.
- [ ] **5.5 Graph skeleton and routing (3–4.5 h).** LangGraph state; nodes extract, verify, repair, finalize; one conditional edge (all valid → finalize, otherwise → repair); after repair, the same verify function runs again, then finalize. No unbounded or repeated repair loop. Exactly one conditional evidence-repair attempt is allowed per analysis execution (it runs only when some quote failed verification). No Phase 2 nodes. No checkpointing; no persistence.
  *Done when:* a test with a fake model shows the path for "all valid" (no repair node called) and for "some invalid" (repair called exactly once, only for the failed items).
- [ ] **5.6 Repair behaviour (1–1.5 h).** The repair prompt: find a real excerpt from the transcript or return `null`; never invent an item or change its meaning. The response is validated with its own Pydantic schema (`item_id`, `repaired_excerpt` string or `null`; D34). A repaired excerpt that is not in the transcript, or `null`, leaves the item with `evidence_verified = false` and the original quote shown as unverified. A malformed or incomplete repair response never triggers another repair call; it leaves the affected items unverified.
  *Done when:* fake-model tests show a good repair becoming verified, a bad repair staying unverified, a `null` leaving the item unverified with the result still schema-valid, and a malformed response, a missing item and an unknown `item_id` each leaving the original items unverified with exactly one repair call made.
- [ ] **5.7 `/analyze` endpoint (1–2 h).** The shared-key check, request-size limit, the graph call, timeouts, error mapping (`TRANSCRIPT_TOO_LONG`, model errors, schema failure after the retry), nothing logged from the transcript.
  *Done when:* a call without the key is 401, an oversized body is refused, and a schema failure returns a clear error instead of partial output.

**5c — Evaluate it (3–4 h)**
- [ ] **5.8 Extend the evaluation script (3–4 h).** For each transcript, run extraction without and with the repair and print: evidence match rate, evidence support rate (you mark it by reading), extraction correctness against the YAML, unsupported-claim rate, repair success rate, added latency and added token cost; the injection transcript must still pass. You read the output; there are no pass thresholds. Write down in `docs/decisions.md` what you saw and whether anything points toward Phase 2 (D35).
  *Done when:* one run prints all seven measures for every transcript and you have written your conclusion.

**5d — Wire it into Express and the UI (7–10 h)**
- [ ] **5.9 Analysing step (2–2.5 h).** The worker calls `/analyze` and saves analysis, decisions and action items in one transaction, keeping `ai_original` for each action item.
  *Done when:* an uploaded transcript gets an analysis saved and the stage moves to indexing.
- [ ] **5.10 Indexing step (1.5–2.5 h).** FastAPI `/embed` chunks and embeds (D16); Express inserts all chunks in one transaction.
  *Done when:* a meeting reaches Completed and its chunks exist with 1536-dimension vectors.
- [ ] **5.11 Retry and stage-aware status (1.5–2 h).** The skip-if-done checks (D11) and the §5.3 messages.
  *Done when:* breaking the embedding configuration leaves the meeting at "Analysis ready — indexing not finished" with Retry indexing, and fixing it and retrying completes **without a second analysis**.
- [ ] **5.12 Analysis UI (2–3 h).** Summary tab (summary, key points), Decisions tab, Action items tab as read-only cards for now, each with its quote and an "unverified" label where needed.
  *Done when:* the three tabs match what you read in 5.3.

**Tests:** *AI checks:* the 5.8 script. *Critical flow:* the pipeline-resume test (indexing fails after analysis is saved → retry → one analysis, one chunk set, meeting completed only at the end) **with a spy proving `/analyze` and the graph are not called during the indexing-only retry** (D11).

### Step 6 — Human review and task conversion (10–14 h)
- [ ] **6.1 Review API (2.5–3.5 h).** Edit (title, description, due date, priority; proposed assignee per §5.1), approve, reject, reopen (until converted); `ai_original` never changes; edits blocked once converted.
  *Done when:* each transition and each blocked edit behaves as written, for both roles.
- [ ] **6.2 Convert (2–3 h).** The item must be `approved`; the task's assignee is the item's proposed assignee (if empty, a member's own conversion makes it theirs and the owner picks one in the request); apply the §5.1 conversion rule so a member can never create a task for someone else; copy fields; set `source_meeting_id` and `source_action_item_id`; `INSERT … ON CONFLICT (source_action_item_id) DO NOTHING RETURNING *`; on conflict return the existing task.
  *Done when:* pressing Convert twice leaves one task and returns the same one.
- [ ] **6.3 Review cards (3–4 h).** Inline edit, chips (Pending, Approved, Rejected, Converted), unknown values shown as "Unknown", "Suggested owner (from transcript): X — not assigned", approve, reject, convert, a link to the created task.
  *Done when:* you can take an item from Pending to Converted in the browser.
- [ ] **6.4 Assignee handling (1–1.5 h).** The owner picks any member for an unassigned item; a member can only pick themselves; a clear message when a member tries to convert someone else's item.
  *Done when:* both roles see the right options.
- [ ] **6.5 Tests and hand check (1.5–2 h).**
  *Done when:* upload → review → approve → convert → the task appears in Tasks, and the tests below pass.

**Tests:** *critical flow:* ten parallel converts of one item create exactly one task. *authorization:* unapproved items cannot be converted; a member cannot convert for someone else; converted items reject edits; a full pipeline run creates zero tasks by itself.

### Step 7 — Ask Meetings, citations and private history (14–20 h)
- [ ] **7.1 FastAPI answer endpoints (2–2.5 h).** `/embed-query` (query type) and `/answer` through LangChain: numbered sources in, JSON `{answerable, answer, citations:[source ids]}` out, validated with Pydantic; sources are untrusted data.
  *Done when:* a call with sample sources returns a valid object, and a source containing an instruction is not obeyed.
- [ ] **7.2 `POST /ask` (2.5–3.5 h).** Question ≤ 500 characters, optional `meetingId`: embed the question, run the retrieval SQL (D18) for the caller's team, apply the similarity threshold, call `/answer`, **drop any citation not among the sources sent**, return the answer with citation objects (meeting title, date, excerpt, link to the meeting). An answer with no valid citation becomes "Not enough evidence in your meetings".
  *Done when:* a grounded question returns an answer with citations, an unanswerable one abstains, and a made-up source ID is dropped.
- [ ] **7.3 Save to history (0.5–1 h).** After a successful answer (including "not enough evidence"), insert one `ask_history` row for the caller with the citation snapshot. Errors are not saved.
  *Done when:* each successful ask creates exactly one row owned by the asker.
- [ ] **7.4 History routes (1–1.5 h).** `GET /ask/history` (own, newest first, paged), `GET /ask/history/:id`, `DELETE /ask/history/:id`; every query filters on the caller's user and team.
  *Done when:* another person's entry ID returns 404 for both read and delete, even for the Owner.
- [ ] **7.5 Ask page (3–4 h).** Question box, answer, citation cards linking to the meeting, a clear "not enough evidence" state, loading and error states, and an "Ask about this meeting" button on the meeting page.
  *Done when:* you can ask, read the answer and open each cited passage.
- [ ] **7.6 History page (1.5–2.5 h).** A flat list, newest first, each entry showing the question and date; opening one shows the saved answer and citations; delete your own entry with a confirmation; empty state.
  *Done when:* an old question and its answer can be found and reopened a day later, and a teammate's account cannot see it.
- [ ] **7.7 Tune with real questions (2–3 h).** About 15 test questions (answerable, across meetings, unanswerable) over your meetings; tune chunk size and the threshold **by looking at the answers**. Add full-text search or an HNSW index only if you see a real problem.
  *Done when:* you trust the answers and the abstentions; note the chosen values in `docs/decisions.md`.
- [ ] **7.8 Tests (1.5–2 h).**
  *Done when:* the tests below pass.

**Tests:** *security/authorization:* two teams with near-identical text never return each other's chunks; a user without a team gets `NO_TEAM`; a meeting that is not `completed` is never searched; a made-up source ID is dropped. *Privacy:* user B and the Owner get 404 for user A's history entry (read and delete); each user lists only their own entries; deleting your own entry removes it; deleting an empty team removes the user's history rows. *AI checks:* print question, answer and citations for the 15 questions and read them.

### Step 8 — Polish and deployment (8–12 h)
- [ ] **8.1 States and responsiveness (2–2.5 h).** Loading, empty and error states; the "waking the server" message; every page checked at desktop (~1280 px) and phone (~390 px) widths with screenshots reviewed (§11.3).
  *Done when:* no page looks broken or empty without explanation at either size.
- [ ] **8.2 Design pass (1–2 h).** Impeccable `polish` and `harden` across the app; remove decoration that isn't needed; optional Stageshow for README visuals only.
  *Done when:* the critique and audit findings that matter are fixed.
- [ ] **8.3 Security checklist (1.5–2 h).** `JWT_SECRET` long, random and different from every other key; refresh cookie flags and Origin check on production; no tokens in browser storage; helmet headers and rate limits on; FastAPI key set, `/docs` off, request-size and rate limits on; key, transcript text, questions and answers absent from logs; R2 bucket still private and its token scoped; no secrets in the web bundle; `npm audit` and `uvx pip-audit` run once and the serious items fixed.
  *Done when:* each item is ticked with how you checked it.
- [ ] **8.4 Deploy (2–2.5 h).** Render (Express serving the web build; FastAPI), Neon, R2; run migrations from your machine against Neon's direct connection first; set env vars (Appendix A).
  *Done when:* the deployed app loads and the two services talk to each other.
- [ ] **8.5 README (1–2 h).** What it is, architecture picture, local setup, env vars, how to run the tests and the eval script (they use the same Neon database, D25), deployment steps, known limitations (§8).
  *Done when:* someone could set the project up from the README with their own Neon database.
- [ ] **8.6 Final run (0.5–1 h).** On the deployed app, two real accounts complete the whole workflow of §1.5.
  *Done when:* they do.

**Tests:** run all of the above tests once; no new tests required.

### Step 9 — PDF support and optional improvements (4–8 h, only after the TXT workflow is stable)
- [ ] **9.1 `/extract-pdf` (2–3 h).** Accept `%PDF-` files; Express sends the bytes to FastAPI (pypdf or pdfplumber); reject scanned or low-text PDFs (`NO_EXTRACTABLE_TEXT`) and encrypted PDFs (`ENCRYPTED_PDF`) with clear messages.
  *Done when:* a text PDF becomes a transcript and both bad cases give their messages.
- [ ] **9.2 Upload path and UI (1–2 h).** The upload accepts PDF and shows the right errors.
  *Done when:* a PDF goes through the whole pipeline to Completed.
- [ ] **9.3 Real PDFs (1–1.5 h).** Try several real transcripts.
  *Done when:* you know which kinds fail and the README says so.
- [ ] **9.4 Optional (0–1.5 h).** Pick only what the working app makes you want: transcript search and highlighting, task board, team dashboard, risks extraction, duplicate-upload detection, better filters.

---

## 7. Timeline

| Step | Status | Hours still to do |
|---|---|---|
| 1 Setup and database (incl. agent workspace) | done (about 9–14 h spent; the optional hello-world deploy, about 1 h, is not counted) | 0 |
| 2A Auth, invitations, frontend foundation | done (about 14–20 h spent) | 0 |
| 2R Rework to one team per person (2R.1–2R.8) | next | 11–18 |
| 3 Task manager | | 10–15 |
| 4 TXT upload and extraction | | 8–12 |
| 5 AI analysis with LangChain and LangGraph | | 20–30 |
| 6 Review and conversion | | 10–14 |
| 7 Ask Meetings, citations and private history | | 14–20 |
| 8 Polish and deployment | | 8–12 |
| **Core remaining (2R and Steps 3–8)** | | **82–121** |
| 9 PDF and optional | after the TXT workflow is stable | 4–8 |

| You can give | Core remaining, 7 days a week |
|---|---|
| 2 h/day | 41–61 days (≈ 6–9 weeks) |
| 4 h/day | 21–31 days (≈ 3–4½ weeks) |
| 6 h/day | 14–21 days (≈ 2–3 weeks) |

These are my estimates, not measurements; plan with the upper end. The two biggest uncertainties are the LangGraph work in Step 5 (new library, verify its APIs first in 5.2) and the rework in 2R (it changes code that already works). If a subphase takes more than 1.5× its budget, stop and cut scope inside it rather than adding process.

---

## 8. Known limitations (put these in the README)
- Free Render services sleep after 15 idle minutes; the first request can take about a minute (Express, FastAPI and Neon can each cold-start).
- The in-process worker handles one job at a time and a restart interrupts a running job (the user presses Retry).
- Rate limits are in memory and reset on restart.
- Logging out or changing a password does not instantly invalidate an access token (it lasts up to 15 minutes), and refresh tokens are not rotated (D26).
- Development, tests and production share one Neon database, so a bad migration or test affects real data; there are no branches to fall back on.
- Transcripts above the token limit (about 100,000 tokens by default, roughly several hours of speech) are rejected, not truncated.
- A job interrupted by a deploy, crash or idle spin-down fails and needs a Retry; only one Express instance may run.
- Everyone is in exactly one team and cannot switch or leave. After an ownership transfer the former owner stays a Member. A team that has any meeting, task or second member cannot be deleted.
- An invitation link is a bearer link: anyone who has it (and is not already in a team) can join as a Member until it is used, expires (48 hours) or is revoked.
- No member removal, no meeting deletion or re-analysis, no password reset, no email.
- Ask history is private to each person and kept until they delete the entry; there is no search. The answers come from the team's meetings, and the history is stored in the database like all other data.
- The analysis checks that each quoted passage really exists in the transcript and tries one repair; it cannot check by machine that a quote truly *supports* its item, so some quotes are marked "unverified" and the support rate is measured only in the evaluation.
- Free-tier Gemini terms may allow use of submitted content; use synthetic or sanitised transcripts.
- The shared AI key protects the AI service, but it is not per-user authorization (Express does that).

## 9. Risks

| Risk | What to do |
|---|---|
| AI extraction quality is lower than hoped | Subphase 5.3: read real outputs before wiring anything; reduce what you extract if needed |
| LangChain or LangGraph APIs differ from tutorials or from what this plan assumes | Subphase 5.2 verifies the installed versions and docs first; pin the versions; keep the graph small |
| The repair step adds cost and latency without adding real accuracy | Subphase 5.8 measures it; if it doesn't help, the graph can stop at the verify step |
| The team rework breaks things that already work | 2R.7 updates and extends the tests before anything new is built; nothing in Steps 3–9 starts before 2R.8 |
| Replace-empty-team, delete or transfer leaves a half-finished state | One transaction each, the team row locked for transfer, tests that force a failure part-way |
| Someone sees another person's Ask history | Every history query filters on the caller's user and team; tests for other member and Owner; no admin route |
| Cold starts make the demo look broken | Measure in Step 1 or 8.4; show waiting messages; open the app before a demo |
| Cross-team data leak | One `requireTeam`, the team ID in every query, composite foreign keys, the isolation tests in Steps 2R, 3 and 7 |
| Prompt injection via transcripts or questions | Treat text as data, schema-only output, evidence check, one injection transcript |
| R2 details differ from what is assumed | Verify in subphase 4.1 (Appendix C); it is only used in a few places |
| Scope creep | §1.3 is the list; add things only after Step 8 |

## 10. Later (not scheduled)
Email verification and password reset · invitation emails and an invitation preview page · member removal and leaving · **several teams per person with switching** · audit trail · usage tracking and daily caps · AI kill switch · team timezones · task board and dashboard · transcript highlighting · relative-date resolution · duplicate detection · job leases and retries with backoff · CI pipeline · integrations (Jira, Slack, Calendar) · OCR for scanned PDFs · search inside Ask history.

**When several teams per person is eventually built:** the tables already carry `workspace_id`, so the data model barely changes. What changes is the one-membership rule (drop `UNIQUE (user_id)`), how the team is found (a team ID in the URL or a header, always checked against the caller's memberships), and a switcher in the UI. Ask history would then be filtered by team as well as person (it already stores `workspace_id`).

**When member removal is eventually built:** keep a former member's completed tasks, keep the historical assignee, show them as inactive rather than deleting their identity, and require open tasks to be reassigned first. That will need a membership `status` column, which this schema leaves out on purpose. With one team per person, a removed person would also need a way back to the no-team screen.

**Phase 2 of the analysis graph (D35):** transcript segmentation that keeps speaker labels and order → parallel summary, decision and action-item extraction → merge and deduplication that keeps the evidence → evidence verification (existence and support) → a quality gate → targeted reprocessing of only the bad parts, with explicit retry limits. Build it only if the 5.8 evaluation shows a real limit (see D35), and compare it with Phase 1 on the same transcripts first. Its implementation specification must define: a maximum number of transcript sections, bounded parallelism, section overlap and source references, per-branch error handling, duplicate-resolution rules, and a maximum number of targeted reprocessing attempts.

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
| An invariant must always hold (team scoping, one team per person, one owner, one task per action item) | Put it in the **database** (constraint or key). Policy and permissions live in Express in `permissions.ts`. |
| External call (Gemini, R2, FastAPI) | Always a timeout, mapped errors, and a visible failure state; never an unbounded wait. |
| Performance worry | Measure first; don't optimise on a guess. |
| A bug | Reproduce it, fix the cause, add a regression test if it falls under the four test kinds (security, authorization, database integrity, AI checks). |
| A refactor | Separate commit from feature work. No drive-by refactors inside a feature. |
| An API or library detail you are unsure of | Read the installed version's types or the official docs; never invent a function. Mark anything unverified. |
| Using LangChain or LangGraph | Verify the API against the installed version and the official docs first (D33). LangChain only inside FastAPI for model calls, prompts, structured output and answers; LangGraph only for the analysis graph (D34); no checkpointing. No unbounded or repeated repair loop. Exactly one conditional evidence-repair attempt is allowed per analysis execution (it runs only when some quote failed verification). No Phase 2 nodes. Deterministic work (evidence matching, normalising, chunking, validation) stays plain Python. |
| Tests fail | Fix the cause. **Never** weaken, skip or delete a test to get green. |
| Finishing | Run the checks (§11.4), then report what was verified and what was not. |

**Hard guardrails (agents must never):**
1. Read, print, log or commit `.env` files or any secret; put a secret in the web bundle.
2. Run `drizzle-kit push`, edit a migration that has already run, or run destructive SQL (`DROP`, `TRUNCATE`, bulk `DELETE`) against the database (it is the only one and holds real data, D25); the only application-level deletes are the scoped ones of D30 and D32. Schema changes go through `drizzle-kit generate` and a reviewed migration that **you** run.
3. Weaken or bypass authentication, `requireTeam`, team scoping (`workspace_id` in every query), Origin checks, or the AI service key "temporarily"; store tokens or a team ID in browser storage; put a team ID in a URL; or put roles, team IDs or permissions in JWT claims.
4. Add anything from §1.3 (not in the first version) or change a permission rule, a schema invariant or a decision in §3 without asking.
5. Log transcript text, questions or keys.
6. Use `pip install` or create a `requirements.txt` (Python uses `uv`, D27); install packages, skills or MCP servers without telling you, or modify `AGENTS.md` or this plan on their own.
7. Force-push, rewrite history, or work directly on `main`.
8. Let anyone but its author read or delete an Ask-history entry (no admin view, no Owner override), or log questions or answers.
9. Let FastAPI, LangChain or LangGraph touch the database or R2, decide who may see data, or persist anything.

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
| **Oil UI** | A design method: picks the product category, sets a tone (energy, polish, density, weight, seriousness), produces several visibly different directions as mockups for you to choose from, then verifies on real renders at desktop and mobile | The **first** design pass (app shell, login, Meetings) and each substantially new page: meeting detail, Ask Meetings, Ask history, Tasks | Small tweaks to an existing page |
| **Impeccable** | Design commands: `init` writes `PRODUCT.md`, `document` writes `DESIGN.md`; `critique` (scored UX review), `audit` (technical quality), `polish`, `harden`, `clarify`, `adapt`, `layout`, `typeset`, `colorize`, `distill`, `quieter`; a detector for generic "AI slop" patterns | Setting up design memory; reviewing every finished UI task; final polish | Starting a design from nothing (use Oil UI first) |
| **Emil Kowalski's skills** | Animation and interaction skills, e.g. `emil-design-eng`, `review-animations`, `improve-animations`, `animation-performance`, `animation-vocabulary`, `gestures`, `pick-ui-library` | The step-by-step processing line (§5.3), modals, toasts, buttons, list changes; reviewing motion; **`pick-ui-library` for the one-time UI foundation choice below** | Pages with no interaction or motion |
| **Stageshow** | React/CSS toolkit for faux product UI, cursor demos and bento grids for marketing visuals | README and portfolio visuals in Step 8 or after (optional) | Anything inside the real app |

**When they run in the build order**
- **Step 1:** install the toolkits (§11.1); run Impeccable `init` to create `PRODUCT.md`.
- **Step 2 (done):** the one-time UI foundation decision and the first design direction were made and recorded in `docs/decisions.md` and `DESIGN.md`. From then on `DESIGN.md` is "the existing design language" for rule 1, and new components must come from it (rules 7 and 8). **Step 2R reuses it**: the No-team screen and the Team page are built from existing components, with no new Oil UI direction unless the existing language truly cannot express them.
- **Every later UI task:** read `DESIGN.md` and look at the running app → (new page only) Oil UI directions → build with existing components → Emil skills for motion → Impeccable `critique` then `audit` → fix → **browser check at desktop (about 1280 px) and phone (about 390 px) widths** → review the screenshots → remove what isn't needed (rules 10–12).
- **Step 8:** Impeccable `polish` and `harden` across the app. Stageshow only if you want README visuals.

### 11.4 The loop for every plan step

1. **Brief:** you give the agent **one subphase** (for example 3.2, from `docs/PLAN.md`), its **Done when**, the step's **Tests**, and anything out of scope.
2. **Plan:** the agent writes a short plan (files, approach, risks); you approve or correct it.
3. **Branch and build:** a branch per step (`step-3-tasks`; the rework is `step-2-team-rework`), small commits per subphase, `git status` clean at the start.
4. **Self-check:** typecheck, lint, the tests listed for the step. UI work also gets the §11.3 loop.
5. **Review:** a fresh agent session (not the one that wrote the code) checks the diff against `AGENTS.md` and §11.2. Fix the findings that matter.
6. **You verify by hand:** run the **Done when** yourself in the browser (or REST client for API-only subphases). This is the only check that counts as "done". Tick the subphase's checkbox in `docs/PLAN.md`.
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
| `AI_REQUEST_TIMEOUT_MS` | Timeout for Express → FastAPI calls; `/analyze` can make up to three Gemini calls (D34), so start generous (for example 120000) and tune in 5.7 |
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
- **LangChain and LangGraph (not verified here):** the expected packages are `langchain-core`, `langchain-google-genai` and `langgraph`, with `with_structured_output` for Pydantic output and a Google embeddings class; confirm the real package names, versions that work together on Python 3.12, and whether the embeddings class allows 1536 dimensions and separate document/query task types, against the installed versions and the official docs in subphase 5.2.
- **Gemini Flash model ID:** earlier notes mention `gemini-2.0-flash`, which may be out of date; confirm the current Flash ID and its context window in subphase 5.2.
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
full plan; the step you are working on is in its "Build order". Work on one numbered subphase at a time. Keep it simple: do not overengineer.

## Layout and commands
- `web/` React + Vite + TS + Tailwind · `api/` Express + TS (Drizzle schema in `api/src/db`) · `ai/` FastAPI + LangChain/LangGraph
- JS install: `pnpm install` · Dev: `pnpm dev` · Typecheck: `pnpm typecheck` · Lint: `pnpm lint` · Tests: `pnpm test`
- Python (`ai/`, always via uv, never pip): `uv sync` · `uv run fastapi dev` · `uv run pytest` · `uv run ruff check` · add deps with `uv add`; commit `uv.lock`
  (fill in the real commands in Step 1 and keep this list accurate)

## Non-negotiable rules
- Authorization is enforced on the server. Permission rules live only in `api/src/permissions.ts`.
- Auth is a short-lived JWT access token (identity only: `sub`, `iat`, `exp`, `iss`, `aud`) plus an HttpOnly refresh cookie (plan D3). Verify with the algorithm pinned.
  Never put role or team in a token, never store tokens (or a team ID) in browser storage, never log tokens.
- One team per person (plan D29). The team is found from the caller's membership by `requireTeam`; it is never in a URL, a body
  or a token. Every query on team data takes the team ID from `requireTeam` (the column is `workspace_id`; the product, API and UI say "team").
  An ID from another team returns 404. The API stays under `/api/v1`.
- Ask history is private (plan D32): every history query filters on the caller's user and team; another person's entry is 404; no admin or Owner override.
- Only Express touches the database and R2. FastAPI is a stateless AI service reached with the `X-AI-Key` header.
- LangChain and LangGraph run only inside FastAPI (plan D33, D34): LangGraph only for the analysis graph, no checkpointing,
  Python is the only evidence verifier. No unbounded or repeated repair loop: exactly one conditional evidence-repair attempt per analysis, no Phase 2 nodes. Verify library APIs against the installed versions and official docs; never assume them from old tutorials.
- The AI never creates tasks. Owner names stay as text and are never auto-assigned. Unknown values stay empty.
- A meeting is "Completed" only after indexing; it is never searched by Ask until then (plan D12).
- Schema changes: `drizzle-kit generate`, review the SQL, never `push`, never edit a migration that has run.
  There is one Neon database for dev, tests and production: never run DROP, TRUNCATE or bulk DELETE, and tests must
  create their own `test-<random>` users and teams and leave other rows alone. I run migrations myself.
- Never read, print, log or commit `.env` or secrets. Never log transcript text, questions, answers or keys.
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
Plan subphase: N.M, "<name>" in docs/PLAN.md  ·  Done when: <copy>  ·  Tests: <copy from the step>
Files/areas likely involved: <list>
Out of scope: <list, including anything from plan §1.3 that is tempting>
Constraints: follow AGENTS.md. Write a short plan first and wait for approval.
Report: what you changed, what you ran and saw, what you did not verify, and any decision for docs/decisions.md.
```

### E.3 Brief for a review session (fresh context)

```text
Review the diff on branch <name> against AGENTS.md and docs/PLAN.md subphase N.M. Read-only.
Check: team scoping (team ID only from requireTeam, never from the client) and 404 for another team's IDs and for another
person's Ask history; permissions only in permissions.ts; validation at the edge;
no secrets, transcript text, questions or answers in logs; LangChain/LangGraph used only as D33/D34 allow; timeouts and visible errors on external calls; scope creep (plan §1.3);
tests are not weakened. Return findings ranked by severity with file and line. Do not edit files.
```

### E.4 Brief for a fact-checking session

```text
Verify these facts from official documentation only: <list, e.g. the Gemini model ID and context window, token-counting call,
embedding output sizes; LangChain/LangGraph package names, versions and the structured-output and embeddings APIs; R2 endpoint format and token scopes; Neon pooled vs direct connection>.
For each: the answer, the source URL, and "could not verify" where that applies. Do not guess. Do not edit files.
```
