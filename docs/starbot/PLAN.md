# Plan

Work is split into workstreams. Each has one branch and one Draft PR. PRs are stacked: each branch starts from the one before it. The owner merges from the bottom (D-021).

## Order and status

| WS  | Name                                                                           | Branch                            | Depends on | Status   |
| --- | ------------------------------------------------------------------------------ | --------------------------------- | ---------- | -------- |
| W0  | Tick cadence, save rate, timer accuracy. These docs.                           | `w0/tick-cadence-and-persistence` | main       | DONE     |
| W1  | Cadence clicker cleanup.                                                       | `w1/cadence-clicker-engine`       | W0         | DONE     |
| W2  | Tier 1 guards, stale lint message, comment policy.                             | `w2/tier1-guards`                 | W1         | DONE     |
| W3  | Skeleton: `playkit` and `starbot` folders, ledger types, `SpokenText`, Tier 2. | `w3/skeleton-and-contracts`       | W2         | PLANNED  |
| W4  | Immediate reads, dead-end fixes, specific hints, welcome-back briefing.        | `w4/reads-and-briefing`           | W3         | PLANNED  |
| W5  | Engine: standoff assist, parley, undo.                                         | `w5/engine-assist-undo`           | W3         | PLANNED  |
| W6  | `playkit` observe, intents, preview, `legalIntents`, the 16 missing intents.   | `w6/playkit-core`                 | W3         | PLANNED  |
| W7  | `playkit` events and hook wiring for proactive notices.                        | `w7/playkit-events`               | W6         | PLANNED  |
| W8  | `playkit` autopilot, extracted from the solver.                                | `w8/playkit-autopilot`            | W6         | PLANNED  |
| W9  | Move `src/lib/copilot*` to `src/starbot/`. Interpreter and NLU v2.             | `w9/starbot-migration`            | W6         | PLANNED  |
| W10 | Dialogue, `Turn`, menus, glance, persona, `Announcer`, session store, chat UI. | `w10/dialogue-and-ui`             | W9         | PLANNED  |
| W11 | Playthrough suites a to g, toggle test, determinism matrix.                    | `w11/playthrough-harness`         | W10        | PLANNED  |
| W12 | Optional: small LM experiment, `sb` CLI, MCP server.                           | `w12/lm-and-tools`                | W11        | DEFERRED |

W5 and W6 do not depend on each other after W3. They can run at the same time with two delegates (D-021). All other steps run in order.

Value order, if a quota stop ends the work early: W0, W1, W2, W3, W4 (the first visible win), W5, W6, then the rest.

## Per-workstream summary

- **W0** (TIK-001 to TIK-009): the engine sets the tick interval. The tick hook uses timers. Saves leave the `setState` updater and become throttled. Timers snap to zero. A property test proves tick-size invariance. This folder is the first commit.
- **W1** (CLK-001 to CLK-005): pure combo module in the engine. One source for each constant. Reducers clamp `comboTier`. The button renders only. The travel dock had a second copy of the rules and now uses the same hook. Its "Go Faster" label now falls back to ×1 after the combo window, as the Time-Skip button already did.
- **W2** (GRD-001, GRD-003): see `GUARDS.md`, Tier 1. Also fixes the `Math.random` lint message that points to a file that does not exist (`src/utils/rng.ts`). Also removes two debug `console.log` calls from `WelcomeScreen` and two empty tests that `eslint-plugin-vitest` found. CI now also runs on pull requests that target a `wN/...` branch, so stacked PRs get checks.
- **W3** (GRD-002, ARC-006, SPK-001 to SPK-004, INT-001, INT-002): empty-but-wired folders, the exhaustive intent ledger, `SpokenText`, the generated `COMMANDS.md`, the Tier 2 guards, and `knip` entries for the new folders.
- **W4** (INT-005, INT-006, DLG-005, DLG-011): read commands run at once. Every phase has a way out. Hints replace the help wall. A pure `buildBriefing` feeds a welcome-back message in chat.
- **W5** (ENG-001 to ENG-011, DLG-013): one sequential engine workstream. Assist and parley first, then undo if low risk.
- **W6** (INT-003, INT-004, ARC-005, ARC-007, DLG-008, GOL-002): the read model and the full intent set. Adds the dead-end detector as a test.
- **W7**: `deriveEvents` and a throttled hook effect. Proactive notices: scan done, arrival, contract expiring.
- **W8** (AUT-001 to AUT-004, ARC-010): the solver moves to `playkit/autopilot`. The endgame test imports it from there.
- **W9** (ARC-004, DLG-006, DLG-009, SPK-005): `git mv` first, with no behavior change. Then the `Interpreter` seam and phonetic matching.
- **W10** (DLG-001 to DLG-004, DLG-007, DLG-010, DLG-012, A11-002 to A11-006, SES-001 to SES-004, ARC-008, ARC-009): the large UI and dialogue step.
- **W11** (TST-003, TST-004, TST-006): the playthrough harness.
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
- `knip:prod` flags exports that only tests use. Add entry points for `src/playkit/index.ts` and `src/starbot/index.ts`.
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
