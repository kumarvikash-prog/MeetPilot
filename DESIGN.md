# MeetPilot — Design System & Guidelines

## 1. Design Principles
- **Utilitarian & High-Density:** Clean, modern workspace interface tailored for reading transcripts and managing tasks efficiently.
- **Visual Evidence Distinction:** Highlight verified vs. unverified excerpts clearly with explicit badges.
- **Stage Visibility:** Always reflect background worker states explicitly (Uploaded -> Extracting -> Analysing -> Indexing -> Completed).
- **Responsive Simplicity:** Test and maintain layouts at both desktop (~1280px) and mobile (~390px) viewports.

## 2. Core Layout & Navigation
- Four primary sections:
  1. **Meetings:** List of uploaded meetings, status badges, detail view with tabbed outputs (Summary, Decisions, Action Items, Transcript).
  2. **Tasks:** Workspace task manager with status filters (`todo`, `in_progress`, `completed`), assignee filter, and "Assigned to me" toggle.
  3. **Ask Meetings:** Stateless semantic search interface with question input, grounded response view, and citation cards.
  4. **Workspace:** Member directory, invite link generator, workspace settings.

## 3. Visual Tokens (Tailwind)
- **Palette:**
  - Neutral / Slate: Backgrounds (`bg-slate-50`, `bg-white`), borders (`border-slate-200`), text (`text-slate-900`, `text-slate-600`).
  - Primary / Brand: Indigo or Deep Blue (`bg-indigo-600`, `text-indigo-600`, hover states).
  - Status Indicators:
    - Queued / In Progress: Amber / Yellow (`bg-amber-100 text-amber-800`).
    - Completed / Approved / Verified: Emerald / Green (`bg-emerald-100 text-emerald-800`).
    - Failed / Rejected / Unverified: Rose / Red (`bg-rose-100 text-rose-800`).
- **Typography:** Inter or system sans-serif font stack with clear optical hierarchy.
- **Elevation & Radius:** Subtle borders (`border border-slate-200/80`), rounded cards (`rounded-lg`), subtle shadows (`shadow-sm`).
