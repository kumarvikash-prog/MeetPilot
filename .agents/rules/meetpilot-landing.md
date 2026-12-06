---
trigger: glob
globs: "**/features/landing/**, **/pages/LandingPage.tsx, **/styles/landing.css, **/styles/motion.css, **/docs/landing/**"
description: "Standing rules for building the MeetPilot marketing landing page exactly as designed: sources of truth, non-negotiables, motion, verification."
---

# MeetPilot landing page: standing rules

You are building (or changing) the MeetPilot marketing landing page. The design, copy, motion and behaviour are already approved. Your job is to reproduce them exactly in this codebase, not to redesign them. Read this file at the start of every landing-page task and follow it every time.

## 1. Sources of truth (read before you write code)

All reference material lives in `docs/landing/`:

| File | What it is | Use it for |
|---|---|---|
| `MeetPilot_Landing_Page_Implementation_Plan.md` | The full spec: tokens, copy, components, every section, motion, acceptance criteria | **What** to build and **how it behaves**. Always open the section you are working on. |
| `reference.html` | The approved page exported from the design tool, with working animations | **Exact look and motion.** Open it in the browser and compare section by section. |
| `landing.png` | Full landing page, final state | Visual check of layout, spacing, colour |
| `motion-system.png` | Motion principles, tokens, the 12 motion components, hero timeline, "what plays where" | Motion check |
| `design-system.png` | Colours, type, radii, components | Token check |
| `handoff.png` | Earlier build notes | Lowest priority: its section descriptions and motion table are **outdated** where they disagree with the plan |

**When sources disagree:** Plan > `reference.html` > `landing.png` / `motion-system.png` > `design-system.png` > `handoff.png`. If the plan and `reference.html` disagree on something visible, follow the plan and tell me what differed. Never "average" them or invent a third option.

**Plan sections to open for each kind of task:**
- Tokens, Tailwind config, fonts → §3, §4
- File layout → §2
- Shared components (PillButton, Tag, StatusChip, CitationPill, Avatar, SerifEm, SectionHeader) → §6
- A specific section → §7.x for structure and copy, **plus** §10.5 for that section's animation table
- Copy and sample data → §8 (`content.ts`)
- Motion (CSS, hooks, walkthrough) → §10 (all of it)
- Accessibility → §9
- Order of work → §11
- Done means → §12
- Known errors and fixes → §13

## 2. Stack and boundaries

- React + Vite + TypeScript + Tailwind, inside the existing frontend. Detect the Tailwind major version from `package.json` and use the matching config path in plan §4.4.
- **Do not add dependencies.** No Framer Motion, GSAP, AOS, Lottie, icon packs, UI kits or carousel libraries. Motion is plain CSS (`src/styles/motion.css`) plus the small hooks in plan §10.3.
- Only touch the files listed in plan §2, the route registration, `index.html` (fonts) and the Tailwind config/theme. Don't refactor unrelated app code.
- Use the app's router `<Link>` for internal routes if React Router is present.

## 3. Things in `reference.html` you must never copy

It was exported from a design tool. Do not port:
`<x-dc>`, `<helmet>`, `<sc-for>`, `<sc-if>`, `<dc-import>`, `{{ … }}` holes, `support.js`, `<script type="text/x-dc">`, `class Component extends DCLogic`, `data-props`, `hint-*` attributes, `ref="{{ … }}"`, `data-scene`, and the `.mp-still` rule.
Inline `style="…"` → Tailwind classes or the CSS in plan §4.5 / §10.4. `{{accent}}` means `#5B3FD9` (`violet`). The `!important` on a few hover rules in the export is not needed in React (see plan §10.4 note).

## 4. Non-negotiables

**Copy**
- Use the strings in plan §8 exactly, character for character: curly quotes (’ “ ”), `·`, `→`, `…`, capitalisation, punctuation.
- No invented data: no ratings, logos, user counts, percentages or testimonials. Names (Priya, Daniel, Mei, Arjun), dates (11, 15, 16, 18 Dec) and line numbers (L13–L17, L52) are product sample data and must stay as written.

**Visual**
- Fonts: Plus Jakarta Sans everywhere; Instrument Serif **italic** only for the one phrase per headline (`SerifEm`); JetBrains Mono only for line numbers, citations, step numbers and file tags.
- Colours only from the tokens in plan §4.1. Violet `#5B3FD9` is the only saturated colour; pastels are backgrounds and always use their matching `*-ink` text colour. There is no red.
- Radii, shadows, gradients, glass and mesh exactly as specified (plan §4.3, §4.5). Mesh gradients live inside tiles only.
- Container `max-w-[1200px] mx-auto px-6`. Section top padding 140px (Problem 72px).
- Never build Tailwind class names with template strings (`bg-${tone}`); map tones to full class strings.

**Motion** (plan §10 is the full spec)
- Every section is a `<Scene>`; the page wrapper is `<MotionRoot>`. Use the class names from §10.4 **unchanged**, with the `--d` / `--sd` / `--step` / `--mark` / `--strike` values from the §10.5 tables, via the `d()`, `sd()`, `mark()`, `strike()` helpers.
- Entrance animations use `animation-fill-mode: backwards`, never `forwards` or `both` (otherwise hover transforms break).
- Each scene plays **once** when 12% visible; it never replays on scroll.
- The hero story plays on load in order 01 Upload → 02 Read → 03 Find → 04 Approve and ends at about 3.4s.
- How it works: the walkthrough starts at step 01 when the section first appears, advances every 5s with the lime `mp-tourbar`, and stops for good on any step click or "Approve as task". Pause/Play button required. `key={step}` on the preview wrapper and the tour bar. `aria-live` is `"off"` while touring, `"polite"` otherwise.
- Looping motion only on hover (Ask orbit). Pulse and shimmer run 3 times, then stop.
- `prefers-reduced-motion: reduce` → everything visible in its final state, no autoplay, no hover movement.
- Without JavaScript, all content must be visible. Hide-before-reveal only applies under `.mp-on`, added in `useLayoutEffect`.
- Animate only `transform`, `opacity`, `clip-path` (and `box-shadow` for the pulse). No layout shift.
- Inline elements that animate (`SerifEm`, the "Fixed" pill, struck words) must be `inline-block`.

**Accessibility**
- One `<h1>`. Each section `aria-labelledby` its `<h2>`. Real `<a>` and `<button type="button">` only, never `div onClick`.
- Decorative visuals `aria-hidden="true"`; hero collage wrapper is `role="img"` with the exact label in plan §7.2.
- 3px violet focus ring, 3px offset, on every control. Touch targets ≥ 44px.

## 5. How to work on any landing-page task

1. **Read first.** Open this file, then the plan sections for the task (see §1 above). If you are building a section, read its §7.x **and** its §10.5 motion table before writing anything.
2. **Look at the reference.** Open `docs/landing/reference.html` in the browser, scroll to the same section, watch the animation, and screenshot the final state at 1440px wide.
3. **Build one section at a time**, in the order of plan §11. Don't start the next section until the current one passes step 5.
4. **Copy from `content.ts`**, never retype strings in components.
5. **Verify before you say done:**
   - `tsc --noEmit`, lint and `npm run build` pass with zero errors and no new warnings; no console errors in dev.
   - Screenshot your section at **1440px** and **390px** and compare side by side with `reference.html` / `landing.png`: same copy, colours, radii and roughly the same spacing (±4px). Fix differences before moving on.
   - Reload the page and scroll to the section: its animation plays once, in the order of its §10.5 table, and hover still works afterwards.
   - Emulate `prefers-reduced-motion: reduce` (DevTools → Rendering): everything visible immediately, nothing moves.
   - Check 360px width: no horizontal scroll.
6. **Report** what you built, the screenshots you compared, and anything that didn't match, with the reason. Never claim a check you didn't run.

## 6. When something is unclear

- If the plan, the HTML and the images don't answer it, **ask me**. Don't guess and don't "improve" the design.
- If a spec value would break the build (e.g. a Tailwind class name clash), use the fix in plan §4.3 / §13 and tell me.
- If you think something in the design is wrong, say so in your report, but build it as specified unless I approve the change.

## 7. Definition of done (whole page)

Everything in plan §12 is checked: build quality, visual match at 1440 / 1024 / 768 / 390 / 360, behaviour (How it works default step, Approve flow, anchors, CTA routes), motion (hero story, once-only reveals, walkthrough with pause, hover, reduced motion, no-JS visibility, CLS 0) and accessibility (keyboard, focus ring, Lighthouse Accessibility ≥ 95).
