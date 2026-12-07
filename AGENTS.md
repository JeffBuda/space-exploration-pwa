# Agent Instructions — Space Exploration PWA (summary)

Full project instructions live in `CLAUDE.md` (engine-first architecture, code quality principles, component budgets, TypeScript standards, pre-completion checklist incl. `npm run knip:prod` and `npm run depcruise`).

## Coverage & Architecture Gates

- **Diff coverage >= 85%:** at least 85% of the executable lines a change adds or modifies under `src/` must be covered by unit tests. Run `npm run test:coverage && npm run diff-coverage`; CI enforces it as the `Diff Coverage (>=85%)` check.
- **Dependency graph:** `npm run depcruise` (`.dependency-cruiser.cjs`) must report zero circular dependencies and one-way layering `types -> constants -> engine -> hooks -> components -> App.tsx`.
- **CI layout:** `.github/workflows/ci.yml` runs 8 parallel jobs, one GitHub check per concern (typecheck, lint & format, dead code & dep graph, engine & fuzz tests, UI component tests, diff coverage, production build, browser UAT & geometry).
- **Mutation testing (advisory):** `.github/workflows/mutation.yml` (PR, changed engine files) and `mutation-weekly.yml` (full sharded run) report Stryker scores in the job summary and never block; see `docs/mutation-testing.md`.

## PR / Handoff Rule

Whenever opening a PR, preparing a handoff, or finishing a feature/bugfix task for review, invoke and follow the `pr-audit-handoff` skill before concluding the turn, and include the resulting **Code Review Bundle** in the response/PR description.

- Skill: `.claude/skills/pr-audit-handoff/SKILL.md` (mirrored at `.agents/skills/pr-audit-handoff/SKILL.md`)
- The skill runs `tsc --noEmit`, `npm run lint`, `npm run test:coverage`, `npm run diff-coverage`, `npm run knip` / `knip:prod`, `npm run depcruise`, `npm run format:check`, `npm run build`, performs the AI-slop audit, refreshes `docs/CODEBASE_SNAPSHOT.md` via `scripts/generate-snapshot.mjs`, and emits the compact `## 🔍 Code Review Bundle` that must be the last substantive section of the PR description.
- PR descriptions also include a **Pull Request Explanation** before the bundle: pseudocode for the changed logic, at least one Mermaid diagram, and the risks and gaps (see `CLAUDE.md` PR rule 4).
- On successful completion of work, always create a Draft PR (or push to the existing one) without being asked.
- PRs are created as Draft and never merged without explicit user approval (see `CLAUDE.md` § PR Workflow Instructions).
- **Screenshots are never committed to Git.** When a PR changes UI, capture mobile (390×844) and desktop (1280×800) screenshots of the changed game areas into the gitignored `artifacts/pr-screenshots/` folder and attach them with `gh pr create|edit|comment --attach` (requires `gh` v2.99.0+; warn the user if unavailable). Nemotron and Baidu models skip this entirely. Full steps: `CLAUDE.md` PR rule 5.
