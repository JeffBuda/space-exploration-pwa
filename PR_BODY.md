## Summary

Adds a reusable AI skill, `.claude/skills/repo-inventory/SKILL.md`, that generates a paste-ready repo context inventory for onboarding another AI on this codebase without dumping every line of code.

The skill produces a structured markdown inventory covering:

1. **Tech stack & scripts** (from `package.json`)
2. **Nested folder & file tree** (source only; `storybook-static/`, `dist/`, `node_modules/`, `.git/` summarized, not enumerated)
3. **Function index by file** — every function, component, hook, reducer, and test helper with abbreviated signature; exported items marked `[exported]`; source separated from tests/stories
4. **CI checks** — `package.json` scripts plus each GitHub Actions job (lint-and-typecheck, build, accessibility, elemental-e2e, deploy-pages, manual-deploy-pages) with exact commands
5. **Tests** — vitest unit tests under `src/**/*.test.ts` and Playwright e2e specs under `tests/e2e/`, with how to run each locally and in CI

## What changed

- **Created** `.claude/skills/repo-inventory/SKILL.md` — the reusable skill definition (auto-discovered by the `Skill` tool as `repo-inventory`)
- No source, engine, type, component, or test files were modified
- Pre-existing uncommitted changes on `main` (`src/components/screens/StarSystemScreen.tsx`, `src/lib/game.ts`) are intentionally left out of this branch

## Verification run locally

- `npm run typecheck` — **PASS** (exit 0)
- `npm run lint` — 1 error / 41 warnings, all **pre-existing on `main`** (the lone error is a duplicate `@/lib/game` import in `src/lib/game.ts`, which I did not touch; `.md` skill files are not linted)
- `npm run format:check` — style issues are **pre-existing across 110 files** on `main`; my `.md` addition introduces no new formatting violations

Because this change adds no game/engine/component/type code, there are no `src/engine/` or `src/types/` diffs to audit, and the `pr-audit-handoff` skill's forbidden-mechanics / engine-boundary checks are not applicable. If you'd like a full Principal Dev audit bundle before merge, say so and I'll run `pr-audit-handoff`.

## PR workflow notes

- Created as **Draft** per CLAUDE.md — not ready for review by default.
- **Do not merge without explicit approval.** Say "merge" or "proceed" and I'll move it to ready for review / merge.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)
