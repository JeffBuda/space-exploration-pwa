# Agent Instructions — Space Exploration PWA (summary)

Full project instructions live in `CLAUDE.md` (engine-first architecture, code quality principles, component budgets, TypeScript standards, pre-completion checklist incl. `npm run knip:prod`).

## PR / Handoff Rule

Whenever opening a PR, preparing a handoff, or finishing a feature/bugfix task for review, invoke and follow the `pr-audit-handoff` skill before concluding the turn, and include the resulting **Principal Dev Audit Bundle** in the response/PR description.

- Skill: `.claude/skills/pr-audit-handoff/SKILL.md` (mirrored at `.agents/skills/pr-audit-handoff/SKILL.md`)
- The skill runs `tsc --noEmit`, `npm run lint`, `npm run test -- --run`, `npx knip || true`, `npm run build`, performs the AI-slop audit, refreshes `docs/CODEBASE_SNAPSHOT.md` via `scripts/generate-snapshot.mjs`, and emits the compact `## 🔍 Principal Dev Audit Bundle` that must be the last substantive section of the PR description.
- On successful completion of work, always create a Draft PR (or push to the existing one) without being asked.
- PRs are created as Draft and never merged without explicit user approval (see `CLAUDE.md` § PR Workflow Instructions).
