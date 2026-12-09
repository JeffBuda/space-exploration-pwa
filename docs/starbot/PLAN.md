# Plan

Work is split into workstreams. Each has one branch and one Draft PR. PRs are stacked: each branch starts from the one before it. The owner merges from the bottom (D-021). A second program, the minigame program, runs beside this one. Its plan is `docs/minigames/ARCHITECTURE_REVIEW.md`, section 10. StarBot does not wait for it, and its integration comes later (D-049).

## Order and status

| WS  | Name                                                                           | Branch                            | Depends on | Status   |
| --- | ------------------------------------------------------------------------------ | --------------------------------- | ---------- | -------- |
| W0  | Tick cadence, save rate, timer accuracy. These docs.                           | `w0/tick-cadence-and-persistence` | main       | DONE     |
| W1  | Cadence clicker cleanup.                                                       | `w1/cadence-clicker-engine`       | W0         | DONE     |
| W2  | Tier 1 guards, stale lint message, comment policy.                             | `w2/tier1-guards`                 | W1         | DONE     |
| W3  | Skeleton: `playkit` and `starbot` folders, ledger types, `SpokenText`, Tier 2. | `w3/skeleton-and-contracts`       | W2         | DONE     |
| W4  | Immediate reads, dead-end fixes, specific hints, welcome-back briefing.        | `w4/reads-and-briefing`           | W3         | PLANNED  |
| W5  | Dropped: the standoff assist (see D-033) and undo (see D-046).                 | -                                 | -          | DROPPED  |
| W6  | `playkit` observe, intents, preview, `legalIntents`, the missing intents.      | `w6/playkit-core`                 | W3         | PLANNED  |
| W7  | `playkit` events and hook wiring for proactive notices.                        | `w7/playkit-events`               | W6         | PLANNED  |
| W8  | `playkit` autopilot, extracted from the solver.                                | `w8/playkit-autopilot`            | W6         | PLANNED  |
| W9  | Move `src/lib/copilot*` to `src/starbot/`. Interpreter and NLU v2.             | `w9/starbot-migration`            | W6         | PLANNED  |
| W10 | Dialogue, `Turn`, menus, glance, persona, `Announcer`, session store, chat UI. | `w10/dialogue-and-ui`             | W9         | PLANNED  |
| W11 | Playthrough suites a to g, toggle test, determinism matrix.                    | `w11/playthrough-harness`         | W10        | PLANNED  |
| W12 | Optional: small LM experiment, `sb` CLI, MCP server.                           | `w12/lm-and-tools`                | W11        | DEFERRED |

The steps run in order. The minigame program does not gate them (D-049).

Value order, if a quota stop ends the work early: W0, W1, W2, W3, W4 (the first visible win), W6, then the rest.

## Order with the minigame program

StarBot does not wait for the minigame program (D-049). Minigame integration comes later. Both programs edit lint, depcruise, knip, and `CLAUDE.md`, so the second PR to merge rebases over the first.

| Step        | Starts after       | Why                                                                                   |
| ----------- | ------------------ | ------------------------------------------------------------------------------------- |
| MG P1 to B7 | main               | They change no StarBot code. P1 extends the shared guard scripts.                     |
| W3 to W11   | their `Depends on` | None of them waits for a minigame PR (D-049).                                         |
| MG C5 to C7 | main               | They collapse `PIRATE_ENCOUNTER` and `MINING_PROBE_LANDER` into one `MINIGAME` phase. |
| MG E1       | W9                 | E1 needs the intent registry (W6) and the interpreter (W9).                           |

Until C7, StarBot code names the two current minigame phases in three places only: `src/playkit/legalRules.ts` and the intents that use it, `observe` (`activeMinigame`), and the phase fixtures in `deadEnds.test.ts`. Intents use `obs.activeMinigame`, not a phase name, where they can. The PR that merges C7 updates those places and the ledger rows for any action it adds.

A PR that adds a `GameAction` type adds its ledger row in the same PR. The ledger file must be in that PR `owns` list.

## Per-workstream summary

- **W0** (TIK-001 to TIK-009): the engine sets the tick interval. The tick hook uses timers. Saves leave the `setState` updater and become throttled. Timers snap to zero. A property test proves tick-size invariance. This folder is the first commit.
- **W1** (CLK-001 to CLK-005): pure combo module in the engine. One source for each constant. Reducers clamp `comboTier`. The button renders only. The travel dock had a second copy of the rules and now uses the same hook. Its "Go Faster" label now falls back to ×1 after the combo window, as the Time-Skip button already did.
- **W2** (GRD-001, GRD-003): see `GUARDS.md`, Tier 1. Also fixes the `Math.random` lint message that points to a file that does not exist (`src/utils/rng.ts`). Also removes two debug `console.log` calls from `WelcomeScreen` and two empty tests that `eslint-plugin-vitest` found. CI now also runs on pull requests that target a `wN/...` branch, so stacked PRs get checks.
- **W3** (GRD-002, ARC-006, SPK-001 to SPK-004, INT-001 to INT-004, GOL-002, TST-002, MGM-002, MGM-007): the folders, the exhaustive intent ledger with an intent for every player action, `SpokenText`, the generated `COMMANDS.md`, the reserved commands, `observe` and `legalIntents`, and all Tier 2 guards. The owner moved the read model, the dead-end test, and the no-oracle test here from W6 (D-049).
- **W4** (INT-005, INT-006, DLG-005, DLG-011): read commands run at once. Every phase has a way out. Hints replace the help wall. A pure `buildBriefing` feeds a welcome-back message in chat. A running minigame has a way out (`assist` and `abort`).
- **W5** (dropped): D-033 replaced the standoff assist, and D-046 dropped undo. The row keeps its ID.
- **W6** (ARC-005, ARC-007, DLG-008, MGM-001): `preview`, `map`, and the tool schema. The read model, the intent set, and the dead-end test moved to W3. Adds the `assist` and `abort` intents (MGM-001). `observe` reads an injected `MinigameCatalog`, and `preview` takes the reducer as an argument (ARC-012, ARC-013).
- **W7**: `deriveEvents` and a throttled hook effect. Proactive notices: scan done, arrival, contract expiring.
- **W8** (AUT-001 to AUT-004, ARC-010): the solver moves to `playkit/autopilot`. The endgame test imports it from there. The oracles stay an injected argument (D-041).
- **W9** (ARC-004, DLG-006, DLG-009, SPK-005): `git mv` first, with no behavior change. Then the `Interpreter` seam and phonetic matching.
- **W10** (DLG-001 to DLG-004, DLG-007, DLG-010, DLG-012, A11-002 to A11-006, SES-001 to SES-004, ARC-008, ARC-009): the large UI and dialogue step. A `Turn` can carry an effect that the chat shows as a button (MGM-006).
- **W11** (TST-003, TST-004, TST-006, MGM-008): the playthrough harness. Suite e and the toggle test run once for each registered minigame.
- **W12** (LM-001): optional.

## Evidence (measured on 2026-12-07 and 2026-12-08)

These numbers come from the headless solver on 5 seeds, with pirate and unsafe-landing adversity. Scratch tests produced them. They are not in the repo.

- A win takes about 1,060 actions and about 27 game hours.
- The solver made 3,175 decision-phase steps and 1,763 waiting steps. The average wait was 128 s per decision.
- At a decision point, a delay of 10 s changed the offered choices in 0 of 3,175 cases. A delay of 60 s changed 6 (4 additions, 2 removals). A delay of 600 s changed 28 (15 additions, 13 removals). No delay changed the phase.
- The 60 Hz tick loop dispatched `TICK` about 60 times each second. Each dispatch called `persistRun` inside the `setState` updater. Each call opened an IndexedDB connection and wrote the full state (62 to 69 KB of JSON).
- A 30 s scan, ticked as 1,800 steps of 1/60 s, leaves 4.2e-13 s. It then ends one frame late. Ticks of 1 s matched one big tick in all 167 sampled states. Ticks of 1/60 s differed in all 112 scan and mining samples.
- Market prices are static per system. An exact trade inverse is possible.

## Risks and open items

- Moving about 700 lines of tests with `git mv` (W9) can break imports. Do a pure move first.
- `formatCredits` uses `toLocaleString(undefined, ...)`. Transcripts would differ by device. Fix the locale in `playkit` formatters.
- The JS bundle budget is 350 KB gzipped. A small LM must be a lazy asset.
- `knip:prod` flags exports that only tests use. Add entry points for `src/playkit/index.ts` and `src/starbot/index.ts`. The minigame plan adds `src/minigames/index.ts`, `ui.index.ts`, and `src/game/gameReducer.ts` in PR B6.
- Two programs edit the same config files. Follow the gates (D-047).
- iOS can remove a backgrounded PWA. The session store must survive this.
- The `?a11y=1` idea is dropped (R-003). Offer accessibility mode in the first sb message only.
- Not yet verified: how well a virtual screen reader handles live regions. No such package is approved (R-006).
- Not yet verified on a device: the battery and CPU gain from W0. Measure it when a device is available.

## PR stack procedure

1. Branch from the previous workstream branch. Name it as in the table.
2. Run the CLAUDE.md checklist. Run the `pr-audit-handoff` skill.
3. Open a Draft PR against the previous branch. Use `gh pr create --draft --base <previous branch>`.
4. Put the natural-language summary first, the Pull Request Explanation second, and the Code Review Bundle last.
5. Wait for the owner to merge. After a bottom merge, retarget the next PR to `main`.
6. Minigame PRs use branches `mg/<id>-<slug>` and their own stack. Do not stack a `wN` PR on an `mg` PR.
