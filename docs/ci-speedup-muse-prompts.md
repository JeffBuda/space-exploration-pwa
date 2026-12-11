# Prioritized Muse Prompts: Cut PR CI Time While Preserving Full Automated QA (Install → Endgame)

Use these prompts in priority order (each in its own clean PR/worktree) to shave ~10–15+ minutes off pull request builds while keeping 100% automated verification from ⁠INSTALL_GATE⁠ through ⁠CODEX_VICTORY⁠.

## Priority 1: Path-Filter & Decouple ⁠Storybook & Accessibility Audit⁠ (~7m 50s Savings on Non-UI PRs)

Why #1: Currently marked as a required PR check running ~7m 50s on every PR, even when only engine, simulation, NLU/copilot, or script files change. Moving it to path-filtered / advisory or conditional execution gives an immediate ~8-minute wall-clock reduction on logic PRs without losing accessibility coverage on UI changes.

## Priority 2: Trim & Parallelize ⁠Browser UAT & Geometry⁠ (~10m 25s → ~2–3m Target)

Why #2: ⁠CI / Browser UAT & Geometry⁠ is your single longest required check at 10m 25s. Auditing redundant browser tests, migrating pure UI state assertions to Vitest (⁠*.test.tsx⁠), reusing the built ⁠dist/⁠ artifact from ⁠Production Build⁠, and tuning Playwright worker parallelism/timeouts cuts this dramatically while keeping full browser + IndexedDB + Service Worker + endgame UAT coverage.

## Priority 3: Deduplicate Vitest Runs Across ⁠Engine⁠, ⁠UI Component⁠, and ⁠Diff Coverage⁠ (~2m+ Savings)

Why #3: Right now, ⁠Engine & Fuzz Tests⁠ (1m 36s), ⁠UI Component Tests⁠ (1m 18s), and ⁠Diff Coverage (>=85%)⁠ (2m 57s) run overlapping Vitest suites independently. Running V8 coverage once in a single job (or splitting node/jsdom coverage artifacts and merging ⁠lcov.info⁠) eliminates running the entire Vitest suite twice on every PR.

## Priority 4: Add Pre-Push Local Gate & Shared-File Conflict Prevention

Why #4: Saves full 10+ minute CI round-trips caused by avoidable failures like the two red checks in your screenshot (⁠CI / Dead Code & Dep Graph⁠ failing at 46s and ⁠CI / Minigame Contract⁠ failing at 54s) and prevents cascading CI reruns from merge conflicts on shared generated files (⁠docs/CODEBASE_SNAPSHOT.md⁠, ⁠docs/starbot/DECISIONS.md⁠).

## Priority 5: Verify Complete Zero-Manual-QA Funnel (Install → Endgame)

Why #5: Once Priorities 1–4 cut your PR turnaround down, run this audit/gap-fill prompt to verify there are zero blind spots between ⁠INSTALL_GATE⁠ (fresh PWA launch) and ⁠CODEX_VICTORY⁠ (all 118 elements discovered) across engine, persistence, UI, and browser layers.
