# Minigame program plan

Status table and resume rules for the minigame architecture program. The design is `ARCHITECTURE_REVIEW.md`, section 10. This file is the single place that says which PR is done, which is next, and what stopped.

Every PR is a Draft, stacked on the PR above it in this table. The owner merges from the bottom up. A PR adds or updates its own row here, and the PR above it adds the number of this one.

## Resume after a quota stop

1. Open this file and find the first PR that is not `DONE`, `DRAFT` or `SKIPPED`.
2. Read its branch and its last commit: `git log --oneline origin/main..<branch>`.
3. Open `handoff/<ID>.md` and continue from its "Steps".
4. Run `npm run guards -- --base=<previous branch>` before pushing.

## Rules in short

- One PR, one concept. About 15 hand-edited files and 600 changed lines at most. Do mechanical work with a throwaway script, never by hand.
- Tests first. Pin today's behavior with a characterization test before any move.
- A behavior-neutral PR proves it: `MINIGAME_GOLDEN_HASH` unchanged, `TRANSITIONS.md` unchanged, existing suites green. The PRs that change behavior are marked **Δ**: A1, A5, C6, C7, D2.
- Stop and ask the owner when: the golden hash changes in a PR not marked Δ; a file outside `owns` must change; a new dependency is needed; a visible screen changes; a save format changes outside a Δ PR; a failing test is not understood.
- Model: Sonnet 5.5 at high effort. Move to Opus only after a PR stalls twice, and write the stall in "Stalls and stops" below.

## Status

Status values: `PLANNED`, `IN PROGRESS`, `DRAFT` (Draft PR open), `DONE` (merged), `BLOCKED`, `SKIPPED`.

| ID  | Name                                               | Branch                        | Depends on | Status  | PR   |
| --- | -------------------------------------------------- | ----------------------------- | ---------- | ------- | ---- |
| P1  | Handoff program, ownership gate for `mg/` branches | `mg/p1-handoff-program`       | PR 116     | DRAFT   | #120 |
| P2  | Golden-path docs, PR template, stale comments      | `mg/p2-golden-path-docs`      | P1         | DRAFT   | #121 |
| A1  | **Δ** Persistence round trip                       | `mg/a1-persistence-roundtrip` | P2         | DRAFT   | #122 |
| A2  | Determinism lint scope                             | `mg/a2-determinism-lint`      | A1         | DRAFT   | #123 |
| A3  | Boundary scope                                     | `mg/a3-boundary-scope`        | A2         | DRAFT   | #125 |
| A4  | Runner finish-once                                 | `mg/a4-runner-finish-once`    | A3         | DRAFT   | #126 |
| A5  | **Δ** Input budget                                 | `mg/a5-input-budget`          | A4         | DRAFT   | #127 |
| A6  | Coverage ratchets                                  | `mg/a6-coverage-ratchets`     | A5         | DRAFT   | #129 |
| A7  | Golden guard and `minigames:check`                 | `mg/a7-golden-and-check`      | A6         | DRAFT   | #130 |
| B1  | Thread the registry                                | `mg/b1-thread-registry`       | A7         | DRAFT   | #131 |
| B2  | Composition root `src/game/`                       | `mg/b2-composition-root`      | B1         | DRAFT   | #132 |
| B3  | Engine without games                               | `mg/b3-engine-without-games`  | B2         | DRAFT   | #134 |
| B4  | Move the sims                                      | `mg/b4-move-sims`             | B3         | DRAFT   | #135 |
| B5  | Move the UI                                        | `mg/b5-move-ui`               | B4         | DRAFT   | #136 |
| B6  | Flip lint, depcruise, knip, Stryker scopes         | `mg/b6-flip-scopes`           | B5         | DRAFT   | #140 |
| B7  | Amend `CLAUDE.md` and docs                         | `mg/b7-amend-docs`            | B6         | DRAFT   | #141 |
| C1  | `ParamSpec` and params snapshot                    | `mg/c1-paramspec`             | B7         | DRAFT   | #143 |
| C2  | Typed course profile                               | `mg/c2-typed-profile`         | C1         | DRAFT   | #145 |
| C3  | Debug state and `DEBUG_*` actions                  | `mg/c3-debug-state`           | C2         | DRAFT   | #146 |
| C4  | Triggers plumbing                                  | `mg/c4-triggers-plumbing`     | C3         | DRAFT   |      |
| C5  | `MINIGAME` phase beside the legacy phases          | `mg/c5-phase-beside`          | C4         | PLANNED |      |
| C6  | **Δ** Migrate the Jammer to `MINIGAME`             | `mg/c6-phase-migrate-jammer`  | C5         | PLANNED |      |
| C7  | **Δ** Migrate the Lander to `MINIGAME`             | `mg/c7-phase-migrate-lander`  | C6         | PLANNED |      |
| C8  | Outcomes for the Jammer                            | `mg/c8-outcomes-jammer`       | C7         | PLANNED |      |
| C9  | Outcomes for the Lander                            | `mg/c9-outcomes-lander`       | C8         | PLANNED |      |
| C10 | Practice mode                                      | `mg/c10-practice-mode`        | C9         | PLANNED |      |
| D1  | Host with the Jammer                               | `mg/d1-host-jammer`           | C10        | PLANNED |      |
| D2  | **Δ** Host with the Lander, auto-submit            | `mg/d2-host-lander`           | D1         | PLANNED |      |
| D3  | Sandbox and playable stories                       | `mg/d3-sandbox-playable`      | D2         | PLANNED |      |
| D4  | Debug panel                                        | `mg/d4-debug-panel`           | D3         | PLANNED |      |
| D5  | Log export                                         | `mg/d5-log-export`            | D4         | PLANNED |      |
| D6  | Replay fixtures                                    | `mg/d6-replay-fixtures`       | D5         | PLANNED |      |
| D7  | Registry tests                                     | `mg/d7-registry-tests`        | D6         | PLANNED |      |
| D8  | Contract additions                                 | `mg/d8-contract-additions`    | D7         | PLANNED |      |
| E1  | StarBot `mg` commands (needs StarBot W9)           | `mg/e1-starbot-mg-commands`   | D8         | BLOCKED |      |
| F1  | Deterministic kit                                  | `mg/f1-kit`                   | D8         | PLANNED |      |
| F2  | Generator and skill                                | `mg/f2-generator-skill`       | F1         | PLANNED |      |
| F3  | Lazy chunks                                        | `mg/f3-lazy-chunks`           | F2         | PLANNED |      |
| F4  | Frame source                                       | `mg/f4-frame-source`          | F3         | PLANNED |      |
| F5  | Soak and save size                                 | `mg/f5-soak-and-save-size`    | F4         | PLANNED |      |
| F6  | Registry doc and CI job                            | `mg/f6-registry-doc-ci`       | F5         | PLANNED |      |
| F7  | Standalone pages (only if a trigger in 6.8 fires)  | `mg/f7-standalone-pages`      | F6         | SKIPPED |      |

## Stalls and stops

Write each Opus escalation, each stop-and-ask case and each reversible default here, with the PR id and the date.

| Date | PR  | What happened | Resolution |
| ---- | --- | ------------- | ---------- |
