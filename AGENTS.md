# MeetPilot — agent rules

MeetPilot is a personal portfolio app: upload a meeting transcript, get an AI summary, decisions and
proposed action items, approve them into tasks, and ask cited questions. Read `docs/PLAN.md` for the
full plan; the step you are working on is in its "Build order". Work on one numbered subphase at a time. Keep it simple: do not overengineer.

When working on the landing page, first read `.agents/rules/meetpilot-landing.md` and `docs/landing/MeetPilot_Landing_Page_Implementation_Plan.md`.

## Layout and commands
- `web/` React + Vite + TS + Tailwind · `api/` Express + TS (Drizzle schema in `api/src/db`) · `ai/` FastAPI + LangChain/LangGraph
- JS install: `pnpm install` · Dev: `pnpm dev` · Typecheck: `pnpm typecheck` · Lint: `pnpm lint` · Tests: `pnpm test`
- Python (`ai/`, always via uv, never pip): `uv sync` · Dev: `uv run uvicorn app.main:app --reload --port 8000` · Tests: `uv run pytest` · Lint: `uv run ruff check` · Format: `uv run ruff format --check` · add deps with `uv add`; commit `uv.lock`

## Non-negotiable rules
- Authorization is enforced on the server. Permission rules live only in `api/src/permissions.ts`.
- Auth is a short-lived JWT access token (identity only: `sub`, `iat`, `exp`, `iss`, `aud`) plus an HttpOnly refresh cookie (plan D3). Verify with the algorithm pinned.
  Never put role or team in a token, never store tokens in localStorage/sessionStorage, never log tokens.
- Team isolation: every query on team data takes the team ID explicitly from `requireTeam` (database lookup). Never trust user, team or role from a request body or URL.
  Non-members get 404. Ask history is private to the person who asked (D32).
- Only Express touches the database and R2. FastAPI is a stateless AI service reached with the `X-AI-Key` header.
- LangChain and LangGraph live only inside FastAPI (D33, D34). The analysis graph runs in memory inside `/analyze` with no checkpointing, exactly one bounded evidence-repair attempt, and no Phase 2 nodes. Verify library APIs against the installed versions and official docs; never assume them from old tutorials.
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
