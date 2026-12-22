---
name: pr-audit-handoff
description: Post-implementation audit and progressive-disclosure PR handoff generator. Invoke after completing any feature or bugfix to verify zero AI slop, enforce architectural rules, run all quality gates, and format a clean progressive-disclosure PR description.
---

# Post-Implementation Audit & PR Handoff

Execute this workflow **immediately after finishing implementation** and **before** concluding your turn or opening a PR. Do not skip any step.

---

## Step 1 — Automated Quality, Coverage & Browser DOM Gates

Run the repository's verification commands sequentially and fix any failures before proceeding. Before **every** `git push` (not just at PR creation), also run the fast pre-push gate plus the Vitest tests relevant to the change, and fix failures locally — never push a branch that fails a sub-minute static/contract gate:

**Docs-only shortcut (check first):** if the change is documentation-only under the shared classifier (`scripts/classify-changes.mjs` reports no code category — Markdown, `docs/**`, `screenshots/**`, agent-skill trees only; `npm run verify` auto-detects it against `--base`), run ONLY the minimum suite: `npm run format:check` and `npm run guards -- --base=origin/<base>`. Skip steps 0–5 and 7–10 below. Still do the Step 2 slop audit. Any doubt (empty diff, unknown base, one code-category file) means NOT docs-only: run everything (`--full` forces it in `verify`). Full rules: `CLAUDE.md` § Docs-Only Changes.

0. **Fast pre-push gate:**

   ```bash
   npm run check:fast   # typecheck + lint + format:check + knip + knip:prod + depcruise + guards
   npx vitest run <test files you touched>
   ```

1. **Full local verification (`npm run verify`):**
   Runs `typecheck`, `lint`, `format:check`, `knip`, `knip:prod`, `depcruise`, `guards`, `test:coverage`, and `diff-coverage` (>= 85% of new/changed executable lines under `src/`). For a stacked PR, pass `-- --base=<base branch>`. Where `npm run verify` already passed on the current tree, quote those results rather than re-running individual commands.

2. **Build verification** (mirrors CI's `Production Build` job):

   ```bash
   npm run build
   npm run check:bundle
   npm run build-storybook   # only when UI/components/stories/CSS changed
   ```

3. **Browser DOM gates (UI/component/hook/style/E2E changes only):**

   ```bash
   npm run test:e2e
   CI=1 npm run test:e2e:storybook   # when components, stories, CSS or Storybook config changed
   ```

   Verify zero `console.error` / `pageerror` events and intact geometry contracts. Never add `toHaveScreenshot()` pixel snapshots.

4. **Mutation testing: CI-only, never local.** Do not run `npm run test:mutation` during PR development (`mutation.yml` / `mutation-weekly.yml` run it in CI).

5. **Minigame changes only (`src/minigames/` or `src/engine/minigames/`):** run `npm run minigames:check` and include the **New Minigame** checklist in the PR body.

**Screenshots are attached to the PR, never committed:** When the PR changes UI, screens, HUD, drawers, maps or styles, capture mobile (390×844 / iPhone 15) and desktop (1280×800) screenshots into the session scratchpad (outside the repository) and attach them via `gh pr create|edit|comment --attach` (requires `gh` v2.99.0+; warn the user if unavailable). Nemotron and Baidu models skip screenshots entirely.

---

## Step 2 — Hard Exclusion ("AI Slop") Audit

Check all changed and created files against the base branch for the following. Fail and remove immediately if any appear in `src/`:

- **Forbidden frameworks:** `solid-js`, `@kobalte/*`, `corvu`
- **Forbidden mechanics:** ship upgrades (engine, hull, shield, weapon, scanner, cargo), alien relics, synthetic/refined alloys, Dark Matter, Overflow Reserve Energy, consumable time-skip chips
- **Forbidden storage/timers:** `localStorage` for game save data (IndexedDB `space_idle_db` only), `setInterval` for core game progression timers
- **Forbidden data rules:** cargo capacity caps (the Cargo Hold is unlimited), non-integer Credits (Credits must use integer `Math.floor`)
- **Architectural boundary check:** `src/engine/` contains zero React/DOM imports (`react`, `react-dom`, `vaul`, `lucide-react`) and mutates zero input state objects.

---

## Step 3 — Progressive-Disclosure PR Description

Format the PR description using `.github/PULL_REQUEST_TEMPLATE.md` (progressive disclosure — fastest scan at the top, technical deep dive collapsed at the bottom). Do **not** paste verbatim `git diff` dumps, `git diff --stat` file listings, or code-review-bundle diff tables.

````markdown
## TL;DR

1–2 sentences: what changed and why it matters.

## What Changed

- 3–5 concise bullets describing behavior and architecture changes.

## Verification

- `npm run verify`: PASS (diff coverage: N%)
- `npm run build` / `check:bundle`: PASS
- Browser / Storybook checks: PASS / skipped (no UI changes)
- Anti-slop audit: CLEAN

## Risks & Gaps

- Upgrade/save impact, untested paths, assumptions, or anything intentionally deferred.

<details>
<summary>Deep Dive: Pseudocode &amp; Diagrams</summary>

### Logic Walkthrough (Pseudocode)

```text
// Concise walkthrough of the new or changed logic
```
````

### Flow / Architecture Diagram

```mermaid
flowchart TD
  Start["Input"] --> End["Output"]
```

</details>
```

---

## Step 4 — Arm Auto-Merge, Then Stop

Immediately after creating the Draft PR, arm auto-merge so GitHub merges it once every required check passes:

```bash
gh pr merge --auto --squash
```

Never burn turns polling CI (`gh pr checks --watch`, sleep loops, or repeated status reads) — arm auto-merge and end the turn. Do not manually merge or bypass required checks without explicit user approval; if auto-merge cannot be armed (permissions, branch protection, draft restrictions), say so in the handoff instead of polling.
