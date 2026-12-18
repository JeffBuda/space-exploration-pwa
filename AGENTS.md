# Agent Instructions — Space Exploration PWA (summary)

Full project instructions live in `CLAUDE.md` (engine-first architecture, code quality principles, component budgets, TypeScript standards, pre-completion checklist incl. `npm run knip:prod` and `npm run depcruise`).

## Docs-Only Changes (Documentation Only)

- **Minimum checks:** when every changed file is documentation under the shared classifier (`scripts/classify-changes.mjs` — Markdown, `docs/**`, `screenshots/**`, `.claude/**`, `.agents/**`), `npm run verify` runs only `format:check` + `guards`; `--full` forces every gate. CI gates its heavy steps the same way and still reports every required check. Any doubt (empty diff, unknown base, one code file) means the full checklist. Full rules: `CLAUDE.md` § Docs-Only Changes.

## Dev Server & Port Rules (Multi-Agent Safe)

Multiple agents may run concurrently on one machine; a hardcoded port such as Vite's default `5173` will collide.

1. **Background/agent-managed dev servers:** start with `npm run dev:free` (`vite --port 0`, an OS-assigned ephemeral port) instead of `npm run dev` or a hardcoded `--port`. Keep `npm run dev` for single-server/manual use.
2. **Read the printed URL:** parse the actual `http://localhost:<PORT>/` Vite prints to stdout and use that; never guess `5173` (or `4173`/`6006`) is yours.
3. **Clean up:** stop any dev server spawned during a task before concluding the turn, unless explicitly instructed to leave a preview server running.
4. **Separate worktrees:** pair concurrent multi-agent runs with separate git worktrees/branches so agents do not overwrite each other's working-tree changes.

Playwright already follows the same idea: `playwright.config.ts` honours `E2E_PORT` (default `4173`, preview under `/space-exploration-pwa/`) and `playwright.storybook.config.ts` honours `STORYBOOK_PORT` (default `6006`) — set a unique value per agent when running them concurrently.

## Coverage & Architecture Gates

- **Diff coverage >= 85%:** at least 85% of the executable lines a change adds or modifies under `src/` must be covered by unit tests. Run `npm run test:coverage && npm run diff-coverage`; CI enforces it as the `Diff Coverage (>=85%)` check.
- **Dependency graph:** `npm run depcruise` (`.dependency-cruiser.cjs`) must report zero circular dependencies and one-way layering `types -> constants -> engine -> hooks -> components -> App.tsx`.
- **CI layout:** `.github/workflows/ci.yml` runs 8 parallel jobs, one GitHub check per concern (typecheck, lint & format, dead code & dep graph, engine & fuzz tests, UI component tests, diff coverage, production build, browser UAT & geometry), plus the path-gated PyBot IDE Browser UAT.
- **Mutation testing (advisory):** `.github/workflows/mutation.yml` (PR, changed mutation targets: engine, minigame and PyBot core files) and `mutation-weekly.yml` (full sharded run) report Stryker scores in the job summary and never block; see `docs/mutation-testing.md`.

## PyBot Program

- **Read first:** PyBot (in-game Python automation) and PyBot IDE follow `docs/pybot/`. Read `docs/pybot/README.md` and `docs/pybot/PLAN.md` before you change them.
- **Territory:** `src/pybot/`, `src/pybot-ide/`, `pybot-ide/`, `docs/pybot/`, `scripts/pybot/`, `tests/pybot/`, `vite.pybot-ide.config.ts` and `playwright.pybot-ide.config.ts`. Territory changes go on a `pybot/` branch and touch none of the engine, components, hooks, lib or minigames.
- **Functional core:** `src/pybot/` is pure. It has no `useEffect` or other unapproved hook, and no `as`, `!`, suppression or mutation outside the confined files in `docs/pybot/QUALITY.md`. Exceptions need the owner's approval through a `guards/` PR.
- **Gates:** no PyBot reference reaches the mobile game before gate G2 in `docs/pybot/GATES.md`. Every story ships automated tests (`docs/pybot/TESTING.md`); there is no manual QA.

## PR / Handoff Rule

## Protected Guardrail Files

- **Stop and report, never weaken the guard:** if a lint rule, architecture boundary or slop guard blocks your task on a feature/game/fix branch, do **not** edit `eslint.config.*`, `.eslintrc*`, `eslint-rules/**`, `scripts/guards/**`, `scripts/classify-changes.mjs`, `knip.*`, `.dependency-cruiser.*` or `.github/workflows/**` to make it pass — fix the underlying code/test instead. Those files may only change on a `lint/`, `guards/` or `slop-guard/` branch; `scripts/guards/protectedConfigGuard.mjs` enforces this in CI, judged from the base branch.

## Fast Pre-Push Gate & Shared-File Hygiene

- **Before every `git push`:** run `npm run check:fast` (typecheck, lint, format:check, `knip`, `knip:prod`, `depcruise`, `minigames:check`) plus the Vitest tests relevant to the change, and fix every failure locally. Never push a branch that fails a sub-minute static/contract gate and leave CI to find it. `check:fast` does not replace the once-per-PR `npm run verify` (see `CLAUDE.md`).
- **`docs/CODEBASE_SNAPSHOT.md`:** regenerate it only when exported types/signatures in `src/engine/`, `src/types/`, or `src/lib/featureFlags.ts` actually changed. Never regenerate it on routine PRs — no-op timestamp/formatting churn in shared files causes merge conflicts across parallel PRs. (The file is git-ignored and never committed; see `scripts/generate-snapshot.mjs`.)
- **After creating a PR:** immediately arm auto-merge with `gh pr merge --auto --squash` and stop. Never burn turns polling CI (no `gh pr checks --watch`, sleep loops, or repeated status reads); GitHub merges once the required checks pass. Never manually merge or bypass required checks without explicit user approval; if auto-merge cannot be armed, say so in the handoff instead of polling.

## PR / Handoff Rule

Whenever opening a PR, preparing a handoff, or finishing a feature/bugfix task for review, invoke and follow the `pr-audit-handoff` skill before concluding the turn, and include the resulting **Code Review Bundle** in the response/PR description.

- Skill: `.claude/skills/pr-audit-handoff/SKILL.md` (mirrored at `.agents/skills/pr-audit-handoff/SKILL.md`)
- The skill runs `tsc --noEmit`, `npm run lint`, `npm run test:coverage`, `npm run diff-coverage`, `npm run knip` / `knip:prod`, `npm run depcruise`, `npm run format:check`, `npm run build`, performs the AI-slop audit, and emits the compact `## 🔍 Code Review Bundle` that must be the last substantive section of the PR description.
- PR descriptions also include a **Pull Request Explanation** before the bundle: pseudocode for the changed logic, at least one Mermaid diagram, and the risks and gaps (see `CLAUDE.md` PR rule 4).
- On successful completion of work, always create a Draft PR (or push to the existing one) without being asked.
- PRs are created as Draft; immediately after creation, arm `gh pr merge --auto --squash` and do not poll CI (see `CLAUDE.md` § PR Workflow Instructions). Never manually merge or bypass required checks without explicit user approval.
- **Screenshots are never committed to Git.** When a PR changes UI, capture mobile (390×844) and desktop (1280×800) screenshots of the changed game areas into the session scratchpad, outside the repo, and attach them with `gh pr create|edit|comment --attach` (requires `gh` v2.99.0+; warn the user if unavailable). Nemotron and Baidu models skip this entirely. Full steps: `CLAUDE.md` PR rule 5.
