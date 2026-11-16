# MeetPilot — Product Specification & Memory

## 1. Product Summary
MeetPilot is a workspace-centric AI meeting intelligence web application. Users upload raw meeting transcripts (TXT initially, PDF later), and the platform generates structured summaries, key takeaways, recorded decisions, and candidate action items. Action items link directly to evidence excerpts from the transcript, require human approval or modification before conversion, and can be converted idempotently into tracked workspace tasks. Team members can query the workspace's meeting history using natural language and receive grounded answers backed by verified source citations.

## 2. Target Audience & Personas
- **Engineering & Product Leads (Workspace Owners):** Require reliable documentation of meeting discussions, clarity on team commitments, and accountability without manual note-taking overhead.
- **Team Members:** Review their own commitments, edit proposed action items, track assigned tasks, and search previous discussions for context.

## 3. Product Tone & Principles
- **Clarity over Cleverness:** Present clear, verifiable information rather than verbose prose.
- **Accountability with Evidence:** Never hallucinate task ownership; quote verifiable meeting excerpts.
- **Human in the Loop:** AI proposes, humans review, approve, and convert. The AI never creates tasks automatically.
- **Deterministic and Honest:** If evidence is lacking, state clearly that there is insufficient context.

## 4. Core User Journeys
1. **Workspace Setup & Onboarding:** Owner registers, creates workspace, invites colleagues via secure, single-use 48-hour bearer links.
2. **Transcript Processing:** Member uploads transcript (`.txt`), monitors pipeline progress (Extracting -> Analysing -> Indexing -> Completed).
3. **Review & Conversion:** Members inspect summary, verified decisions, and proposed action items. Owners assign tasks; members approve and convert their own tasks.
4. **Task Execution:** Workspace tracks tasks across states (`todo`, `in_progress`, `completed`).
5. **Cross-Meeting Q&A (Ask Meetings):** Natural language questions retrieve grounded snippets and present answers with clickable meeting citations.
