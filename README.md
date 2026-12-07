# MeetPilot

**Turn meeting transcripts into verified decisions, human-approved tasks, and cited answers.**

MeetPilot is an AI-powered meeting intelligence and team task workspace. Upload a meeting transcript (`.txt`), review AI-extracted summaries, decisions, and proposed action items backed by direct transcript quotes, approve the ones you want into tracked team tasks, and ask plain-English questions across your completed meetings with verifiable citations and strictly private question history.

---

## Architecture (Two-Service Microservice Design)

MeetPilot separates user/data management from AI processing using a **two-service microservice architecture**:

1. **Core Backend Service (`api/` — Node.js + Express + TypeScript):**
   - Serves the React frontend in production and owns all business logic: authentication, team isolation, permission checks, task management, file uploads, background jobs, **Neon PostgreSQL (`pgvector`)**, and private **Cloudflare R2** file storage.
2. **Stateless AI Service (`ai/` — Python + FastAPI + LangChain & LangGraph):**
   - Focuses purely on AI work with **Google Gemini**: summarizing transcripts, checking quotes against source text, splitting transcripts into vectors, and generating cited answers. It holds **no database credentials and no R2 access**, and never tracks users or teams.

### How Both Services Talk Safely (`X-AI-Key`)

- **Browser → Express Only:** Browsers never talk to FastAPI directly. Users authenticate with Express using a short-lived JWT access token (`Authorization: Bearer`) and an `HttpOnly` refresh cookie.
- **Express → FastAPI via Shared Service Key:** Whenever Express needs AI analysis or search embeddings (`/analyze`, `/embed`, `/embed-query`, `/answer`), it sends text to FastAPI with the **`X-AI-Key`** HTTP header matching `AI_SERVICE_KEY` configured in both services.
- **Verification & Data Ownership:** FastAPI checks `X-AI-Key` in constant time on every route (except `/health`) and returns structured JSON back to Express—leaving Express solely responsible for team access control and saving results to Postgres.

---

## Application Flowcharts

### 1. How the System Connects

```mermaid
flowchart TD
    U["Web App (React)\nWhat the user sees & clicks"]:::web
    API["Main Backend (Express API)\nHandles login, teams, uploads, tasks & permissions"]:::core

    DB[("Database (Neon PostgreSQL)\nSaves users, tasks & searchable text")]:::data
    AI["AI Service (FastAPI)\nReads transcripts & writes answers"]:::ai
    R2[("File Storage (Cloudflare R2)\nKeeps uploaded .txt files private")]:::data

    LLM["Google Gemini AI\nSummarizes meetings & searches passages"]:::llm

    U -->|"Sends requests securely"| API
    API -->|"Reads & saves data"| DB
    API -->|"Sends text for AI analysis"| AI
    API -->|"Saves original files"| R2
    AI -->|"Calls AI models"| LLM

    classDef web fill:#DBEAFE,stroke:#2563EB,stroke-width:2px,color:#1E3A8A
    classDef core fill:#5B3FD9,stroke:#3A22A6,stroke-width:2px,color:#FFFFFF
    classDef ai fill:#ECE8FD,stroke:#5B3FD9,stroke-width:2px,color:#2A1A80
    classDef data fill:#D1FAE5,stroke:#059669,stroke-width:2px,color:#064E3B
    classDef llm fill:#FEF3C7,stroke:#D97706,stroke-width:2px,color:#78350F
```

### 2. How a Meeting Flows Through MeetPilot

```mermaid
flowchart TD
    A["1. Sign In & Join a Team\nCreate an account, start a team, or join via invite link"]:::auth
    B["2. Upload & Process a Transcript\nUpload a .txt file -> AI writes summary & extracts items with quotes"]:::pipe

    C["3A. Review & Turn Into Tasks\nCheck quotes -> Approve or edit items\nCreate team tasks for people"]:::review
    D["3B. Ask Questions About Meetings\nAsk in plain English -> AI reads matched\npassages -> Answer with source links"]:::ask

    E["4. Track Work & Revisit Past Answers\nWhole team tracks tasks (/tasks) · Only you see your Ask history (/ask)"]:::done

    A --> B
    B -->|"Ready for team review"| C
    B -->|"Indexed for search"| D
    C --> E
    D --> E

    classDef auth fill:#DBEAFE,stroke:#2563EB,stroke-width:2px,color:#1E3A8A
    classDef pipe fill:#ECE8FD,stroke:#5B3FD9,stroke-width:2px,color:#2A1A80
    classDef review fill:#D1FAE5,stroke:#059669,stroke-width:2px,color:#064E3B
    classDef ask fill:#FEF3C7,stroke:#D97706,stroke-width:2px,color:#78350F
    classDef done fill:#E9F8C8,stroke:#65A30D,stroke-width:2px,color:#2F4200
```

---

## Core Design Principles

- **One Team per Person:** Every user creates or joins one isolated workspace via a single-use, 48-hour invite link (`Owner` or `Member` roles). Teams never see each other's data.
- **Human-in-the-Loop Action Items:** The AI **never** auto-creates tasks or auto-assigns people. Every extracted decision and action item carries a transcript quote (`Verified` vs `Unverified`), and a human explicitly approves or edits it before converting it into a task.
- **Grounded Answers or Honest Abstention:** Ask Meetings answers strictly from indexed passages of `Completed` meetings and drops invalid citations. If the transcripts don't contain direct evidence, MeetPilot responds with `"Not enough evidence in your meetings."`
- **Private Ask History:** Past questions and citation snapshots are saved exclusively for the person who asked them—even a team Owner gets `404` when trying to access a teammate's Ask history.
- **Stateless AI Service:** Only Express touches Neon PostgreSQL and Cloudflare R2. FastAPI (`ai/`) holds no database or storage credentials and runs purely as an internal stateless AI service authenticated via `X-AI-Key`.

---

## Core Features

| Area | What It Does |
| --- | --- |
| **Auth & Security** | Email + password login (hashed with Argon2id), short-lived in-memory access tokens + secure cookie session refresh, centralized team permission checks in [api/src/permissions.ts](api/src/permissions.ts), input validation, and rate limits. |
| **Teams & Invitations** | One isolated workspace per user with `Owner` and `Member` roles, 48-hour single-use invite links, ownership transfer, empty-team replacement when accepting an invite, and empty-team deletion. |
| **Meetings & AI Pipeline** | Private file uploads (`.txt` up to 5 MB / ~100,000 tokens), step-by-step live status (`Uploaded → Extracting → Analysing → Indexing → Completed`), automatic quote verification with one AI self-repair attempt, and a **Retry** button if any stage fails. |
| **Review & Tasks** | Side-by-side summary, key points, decisions, and proposed action items marked `Verified` or `Unverified`. Teammates review and approve items into tracked tasks (`/tasks`) with role-aware assignment (Owners can assign anyone; Members assign themselves). |
| **Ask Meetings & History** | Chat-style Ask workspace (`/ask`) where you can query all completed meetings or focus on one meeting, expand source quotes linking back to the meeting, see live step-by-step progress, and browse or delete your own private Q&A history (`/ask/history/:id`). |

---

## Tech Stack & Repository Layout

```text
MeetPilot/
├── web/                  # React 18, Vite, TypeScript, Tailwind CSS (SPA served by Express in prod)
├── api/                  # Express, TypeScript, Drizzle ORM, Postgres client, AWS S3 SDK (R2)
│   └── src/db/           # Drizzle schema & SQL migrations
├── ai/                   # FastAPI (Python 3.12, uv), LangChain, LangGraph, Google GenAI, pytest
│   ├── app/              # Chunking, embeddings, LangGraph extraction/repair, RAG answering
│   └── eval/             # Extraction & Ask evaluation scripts + sample transcripts
├── docs/
│   ├── PLAN.md           # Full phased architecture & build specification
│   └── decisions.md      # One-line log of architectural decisions (D1–D52+)
├── render.yaml           # Two-service Render deployment blueprint (meetpilot + meetpilot-ai)
├── .env.example          # Environment configuration template
├── AGENTS.md             # Guardrails & engineering rules for coding agents
├── DESIGN.md             # Application design system guidelines
└── PRODUCT.md            # Product scope and tone
```

---

## Getting Started Locally

### Prerequisites

- **Node.js** `v20+` and **pnpm** (`v12.x` workspace)
- **Python** `3.12` and **uv** (for `ai/`)
- **Neon PostgreSQL** database with the `pgvector` extension enabled
- **Cloudflare R2** private bucket with an S3-compatible API token
- **Google Gemini API key**

### 1. Install Dependencies

```bash
# Install JavaScript dependencies (root, api, and web)
pnpm install

# Install Python dependencies for the AI service
cd ai
uv sync
cd ..
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Fill in `.env` with your credentials (see [`.env.example`](.env.example) for the complete list):
- **Auth & App:** `JWT_SECRET` (32+ random bytes), `APP_BASE_URL` (`http://localhost:5173` in local dev)
- **Database:** `DATABASE_URL` (Neon pooled URL) and `DATABASE_URL_DIRECT` (Neon direct URL for migrations)
- **AI Service Bridge:** `AI_SERVICE_URL` (`http://localhost:8000`), `AI_SERVICE_KEY` (32+ random bytes shared between `api/` and `ai/`)
- **Gemini:** `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`), `GEMINI_EMBEDDING_MODEL` (default `gemini-embedding-001`)
- **Cloudflare R2:** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`

### 3. Run Database Migrations

```bash
cd api
pnpm db:generate
pnpm db:migrate
cd ..
```

### 4. Start Local Development Servers

Run the Node/React workspace and the Python AI service concurrently:

```bash
# Terminal 1: React frontend (http://localhost:5173) + Express API (http://localhost:4000)
pnpm dev

# Terminal 2: Stateless FastAPI AI service (http://localhost:8000)
cd ai && uv run uvicorn app.main:app --reload --port 8000
```

> **Tip:** Vite on port `5173` proxies `/api/*` requests directly to Express on port `4000`.

---

## Testing, Linting & Evaluation

> **Note:** Development and integration tests share one Neon database. Tests create isolated `test-*` users and workspaces and leave existing rows untouched—never run `DROP`, `TRUNCATE`, or bulk `DELETE`.

```bash
# Typecheck & Lint across TypeScript packages
pnpm typecheck
pnpm lint

# Frontend unit & API client tests
pnpm --filter meetpilot-web test

# Backend integration, security & authorization tests
pnpm --filter meetpilot-api test

# Python AI service tests & formatting/lint checks
cd ai
uv run pytest
uv run ruff check
uv run ruff format --check
```

### AI Quality Evaluation Scripts

```bash
cd ai
# Evaluate transcript extraction & quote verification accuracy
uv run python -m eval.run_extraction

# Evaluate Ask Meetings RAG retrieval & abstention behavior
uv run python -m eval.run_ask
```

---

## Production Build & Deployment

MeetPilot is configured via [`render.yaml`](render.yaml) as two web services on Render connected to Neon PostgreSQL and Cloudflare R2:

1. **`meetpilot-ai` (Python Web Service):** Built with `uv sync --frozen --no-dev`, exposes `/analyze`, `/embed`, `/embed-query`, and `/answer` behind `X-AI-Key` (with `/docs` disabled in production).
2. **`meetpilot` (Combined Node Web Service):** Built with `pnpm install --frozen-lockfile && pnpm --filter meetpilot-api build` (which compiles the React production bundle into `web/dist` and serves it directly from Express on the same origin alongside `/api/v1/*`).

---

## Known Limitations

- **Single-Process Worker:** Background meeting jobs run sequentially in-process inside Express. An interrupted deploy or crash marks an in-flight job as `failed` so a teammate can resume it with **Retry**. (Never scale the Express web service above 1 instance under this worker design.)
- **In-Memory Rate Limits:** Request rate limits in Express and FastAPI live in memory and reset when a service restarts.
- **Token & File Bounds:** Transcripts are validated up to `5 MB` and `100,000` tokens (`TRANSCRIPT_TOO_LONG` rejects oversized files rather than truncating silently). Ask questions are capped at `500` characters.
- **Single-Turn Ask Q&A:** Ask embeds each question independently without multi-turn conversation memory, retrieves up to `8` dense vector chunks (`similarity >= 0.60`) without hybrid full-text search yet, and keeps history as a flat unsearchable list private to each user.
- **Workspace Constraints:** Users belong to one team at a time (`Owner` or `Member`), invitations are 48-hour bearer links (no email verification), meetings cannot be deleted or re-analyzed once processed, and access tokens stay valid up to 15 minutes after logout/password change.
- **Free Gemini Terms:** When using free-tier Gemini keys, submitted transcript data may be subject to provider terms—use synthetic or sanitized transcripts.

---

## Future Roadmap

### Next Up (Near-Term)
- **PDF Transcript Support:** Add `/extract-pdf` inside FastAPI (`pypdf`) with clear user errors for encrypted or scanned/low-text PDFs.
- **Transcript Search & Highlighting:** Search inside long meeting transcripts and jump directly to the cited passage.
- **Duplicate Upload Detection:** Detect identical transcripts before consuming storage and AI quota.
- **Risks Extraction & Task Views:** Extract project risks alongside decisions/action items, plus richer filtering, sorting, and a visual task board.

### Longer-Term Plans
- **Conversational Follow-Ups & Hybrid RAG:** Support multi-turn chat context in Ask Meetings, searchable/filterable Ask history, `pgvector` HNSW indexes, and hybrid full-text + semantic retrieval for large workspaces.
- **Multi-Team Switching & Member Lifecycle:** Allow users to belong to and switch across multiple teams, leave teams, and deactivate/remove members while preserving task history.
- **Email & Account Recovery:** Email verification, password reset flows, and direct invitation emails instead of copy-paste bearer links.
- **Platform Hardening & Integrations:** Phase 2 segmented LangGraph extraction for very long meetings, background job leases with exponential backoff, workspace audit trails, usage caps, OCR for scanned PDFs, automated CI, and external sync with Slack, Jira, and Google Calendar.
