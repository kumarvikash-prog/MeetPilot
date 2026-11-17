# MeetPilot

MeetPilot is an AI-powered meeting intelligence and task management platform. Members upload meeting transcripts (TXT first, PDF later) to receive structured summaries, key points, decisions, and proposed action items with verifiable evidence quotes. Workspace members approve and convert action items into tracked tasks, and search across all workspace meetings with grounded natural language Q&A and citations.

## Architecture

```text
Browser (React, served by Express — same origin)
        │ HTTPS · Authorization: Bearer <JWT>  (+ HttpOnly refresh cookie on /auth)
        ▼
Express + TypeScript ──► Neon PostgreSQL + pgvector
   │   (auth with JWT + refresh cookie, (all application data)
   │    workspaces, tasks, uploads, 
   │    job worker, SQL)
   ├──► Cloudflare R2   (private bucket: original transcripts)
   │
   └──► FastAPI (AI only) ──► Gemini API
        shared secret header; no database, no R2
```

## Repository Layout

```text
meetpilot/
  web/          React + Vite + TypeScript + Tailwind CSS
  api/          Express + TypeScript (serves web build; Drizzle schema & migrations in api/src/db)
  ai/           FastAPI (Python 3.12) + pytest + eval scripts
  docs/
    PLAN.md     Master implementation plan
    decisions.md One-line architectural decisions log
  AGENTS.md     Rules for AI coding agents
  PRODUCT.md    Product definition and tone
  DESIGN.md     Design system guidelines
  .env.example  Environment configuration template
  .agents/      Agent skills directory
```

## Getting Started

### Prerequisites
- Node.js (v20+ or v22+) & pnpm
- Python 3.11+ or 3.12+ & uv
- Neon PostgreSQL database with `vector` extension
- Cloudflare R2 bucket with S3-compatible API token
- Google Gemini API key

### Installation

1. Clone the repository and install root workspace dependencies:
```bash
pnpm install
```

2. Configure environment variables:
```bash
cp .env.example .env
# Fill in your database URL, Gemini key, and Cloudflare R2 credentials
```

3. Set up the Python virtual environment and dependencies for `ai/` using `uv`:
```bash
cd ai
uv sync
# or: uv venv && uv pip install -r requirements.txt
cd ..
```

4. Run database migrations:
```bash
cd api
pnpm db:generate
pnpm db:migrate
cd ..
```

5. Run development servers:
```bash
# In separate terminal windows or using root script:
pnpm dev
```

## Known Limitations
- Render free tier instances spin down after 15 minutes of idle time; the initial request may take ~60 seconds to cold start.
- In-process job worker processes one job at a time; interruptions trigger a restart failure state resolvable via the "Retry" button.
- Rate limiting is held in memory and resets across service restarts.
- Single shared Neon database used across development and testing, isolated with `test-*` identifiers.
- Transcripts exceeding `MAX_TRANSCRIPT_TOKENS` (~100k tokens) are rejected cleanly with `TRANSCRIPT_TOO_LONG` rather than silently truncated.
- Invitations are bearer links valid for 48 hours and single-use only.
- Meetings cannot be deleted or re-analyzed once processed.
