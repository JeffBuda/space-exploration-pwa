# StarBot v3 handoff: PR 6 (detailed probe status and history)

Resume the second-phase StarBot program on the long-lived branch. Do not start a new branch.

## Where you work

- Worktree: `/home/jeff/.t3/worktrees/space-exploration-pwa/starbot-v3`
- Branch: `t3/starbot-v3` (push with `git push -u origin t3/starbot-v3`)
- Base: `origin/main`. The draft PR for this branch is #203 and already carries PRs 1 to 5. Push to it and update its description. Do not open a second PR.
- Do not touch the main checkout at `/home/jeff/space-exploration-pwa`.
- Dependencies are installed (`npm ci`). If `node_modules` is missing, run `npm ci`.

## Read first, in this order

1. `docs/starbot/starbot-second-phase-implementation-plan.md`: section 1 (the 12 rules), section 2 **PR 6** (the heading "PR 6 — Detailed space-probe status and history", around line 358), and section 4 (cross-PR definition of done). The file is LF in git and CRLF in some checkouts; `tr -d '\r'` helps when grepping.
2. `CLAUDE.md` at the repo root: engine-first, lint and layering rules, comment policy, the pre-completion checklist, and the PR rules.
3. "PR 5 outcome" in `starbot-v3-pr5-handoff.md`, and "Carried into PR 6" below. Do not re-derive them.

## Current code (checked against the branch after PR 5)

Probe model, `src/engine/probe.types.ts`:

- `ProbeSpec` (per tier, `PROBE_SPECS` in `src/lib/probeView.ts`): `name`, `costCredits`, `maxRangeLY`, `secondsPerLY`, `scansSystems`.
- `ActiveProbe` (one entry of `GameState.activeProbes`, in flight order): `id`, `tierId`, `direction`, `originNodeId`, `currentNodeId`, `legToNodeId` (the leg in flight), `legEdgeId`, `legDistanceLY`, `legRemainingSeconds` (time to the next system), `remainingRangeLY` (range left, in light-years), `visitedNodeIds` (origin first, every system the probe has been at), `discoveredCount` (systems reached, origin not counted).
- `RetiredProbeNotice` (`GameState.latestRetiredProbeNotice`, one slot, or null): `id`, `tierId`, `direction`, `systemsRevealedCount`, `lastSystemId`, `lastSystemName`, `reason` (`out_of_range` or `dead_end`). The player dismisses it, which sets it to null (`probeEngine.ts` around line 299).
- `GameState.probes` is the owned, unlaunched count per tier. There is no number on a probe the player can see.
- Probe ids are internal: `probe-${tier}-${direction}-${origin}-${seconds}-${index}` (`probeEngine.ts` around line 253). They are not player-facing.

What the engine keeps and what it throws away:

- **Kept:** the route history of an active probe (`visitedNodeIds`), its range left, its time to the next system, and the count of systems it reached.
- **Discarded:** the history of a retired probe. Only the latest notice survives, and dismissing it clears it. Nothing records which systems a probe revealed, so "what has probe 2 found?" cannot name the systems it revealed.
- **Not modeled:** a total operation time, and a separate fuel item. Range (`remainingRangeLY` out of `maxRangeLY`) is the only fuel-like value. Say so in the reply rather than inventing a unit.

Discovery, `src/engine/probeDiscovery.ts`: `applyArrival` learns each lane (`learnProbeFlight`), reveals the arrived system (`revealArrivedSystemOnly`), and, for a scanning tier, scans it (`revealAdjacentOnSystemScan`). Discoveries are written to the shared map state (`revealedNodeIds`, `scannedSystemIds`, `probeChartedEdgeIds`, lane intel), not to any per-probe record.

The copilot today (`src/lib/copilotInfoPlanner.ts`):

- `probes` is an `InfoCommand` (`planProbes`). It prints `probeLine` ("Recon Probe × 2, Survey Probe × 0 (1 in flight)") and one `probeFlightRows` row per active probe: tier, heading, and the countdown to its next system.
- Launch: `probe recon NE` (`resolveProbe` in `src/lib/shipCopilotParser.ts`). Buy: `buy 2 recon probes` (`buy_probe`, a `FlightCommand`).
- Verbs: "probes", "probe inventory", "probe count" (`copilotVocabulary.ts`). Intents: `check_probes` (`copilotIntentCatalog.ts`).
- Read-only: `planProbes` is a read-only plan. `copilotReadOnly.ts` treats every intent of `probes` as read-only, so queries already skip confirmation.

Fog of war: a probe can only have reached systems that the reveal rules made known, so `visitedNodeIds` names revealed systems. Re-check that on any fixture you build. Hidden findings, such as a lane the probe did not chart, must stay hidden.

## PR 6 scope (from the plan, section 2, PR 6)

Turn the existing probe status into a summary plus drill-down, read-only.

Forms to support:

- "Probe status", "Show my probes" (the summary of all probes, including none, one and several).
- "Status of probe 2".
- "What has probe 2 found?"
- "Where has this probe been?" (and "Where has probe 2 been?").
- "How much fuel does probe 2 have left?"

Required information, from what the game actually stores:

- Current status: in flight, or retired (with the reason).
- Current or last-known location: `currentNodeId` for an active probe; `lastSystemName` for a retired notice.
- Visited route: `visitedNodeIds` (active probes only, see the decision below).
- Findings: only what is stored (see the decision below).
- Remaining fuel: range left, `remainingRangeLY` out of `maxRangeLY`, in light-years.
- Current task: the leg in flight, `legToNodeId`, and the time to it, `legRemainingSeconds`.
- Remaining operation time: not modeled. Say so honestly.

Rules that apply on top of the plan:

- Do not fabricate history. If a field is not stored, say it is not tracked.
- Probe queries are read-only: no pending proposal, no confirmation, no engine action.
- The fog rules hold: no reply names an unrevealed system or body, and no count reveals a hidden finding.
- Probe selection by number follows the decision below. Ambiguous references ("the probe") ask which one when more than one is flying, and say so when none is.

## Decisions to make first (write each one into the PR 6 outcome)

1. **Numbering.** Proposed: "probe 2" is the second entry of `activeProbes` in flight order, 1-based, the order the flight rows already use. Owned-but-unlaunched probes have no number. Say so in the reply when the number is out of range.
2. **Retired history.** The engine keeps one retired notice and clears it on dismiss, so a retired probe's route and findings are lost. Decide whether PR 6 needs the smallest state change to keep them. Proposed: an optional, capped `retiredProbes` list on `GameState`, filled when a probe retires, read by the copilot only, and absent from old saves (treat a missing field as empty, the way `lastDiscovery` is handled). Keep it separate from presentation: the planner reads it, and no UI changes. If you add it, add a save and load round-trip test (`gameStateMachine.properties.saveload.test.ts` and the save migration path), and state the change in the risks section.
3. **Findings.** Only `discoveredCount` is stored per active probe. Either record the revealed system ids per probe (a state change, which belongs with decision 2), or answer "reached N systems" and say the names are not recorded. Do not guess names from the current map.
4. **Fuel wording.** Range is the only fuel-like value. Use "range left: X of Y LY" and do not call it fuel in a way that implies a unit the game does not have.

## Carried into PR 6 (from PR 5)

- **Luna in Sol.** A body is matched by its real id (`sol-luna`) or its name. A "Luna in Sol" locator is not supported. It stays deferred. Do not add it unless a probe query needs it.
- **Per-element price drill-down.** "What does iron cost here?" is not supported. The market reply counts quotes only. It stays deferred to the market work, not PR 6.
- **Wrong target on an action verb** ("Scan Ghost" scans the current system; "Warp to Ghost"): PR 8 (parser-error recovery). PR 6 does not change it.
- **`ambiguous_target-011`, `-019`, `-023`** (vague targets: "Warp to somewhere.", "Buy probes of any kind.", "Scan the other one."): still open. "The other one" needs a list from the last reply, which is PR 7.
- **`entity_before_verb` and `entity_after_verb`**: PR 12.
- **Misspelled command verbs** (`typo_misspelling`): PR 8.

## Gates and commands

Run from the worktree root, in this order:

1. While iterating: `npx tsc --noEmit` and only the test files you touched.
2. `npm run format` (writes files), then `npm run verify -- --base=origin/main` once. Fix every FAIL as one batch, then run verify once more. Read full logs in `artifacts/verify/<gate>.log`.
3. **Known machine flake.** On this 8-core machine the `test` gate fails with 5 to 15 second timeouts in unrelated UI and engine property tests (`App.probes`, `App.wipToggle`, `gameStateMachine.properties.*`, `endgameSimulation`). PR 5 showed the same failures on a clean `origin/main` (see the PR 5 outcome). If only the `test` gate fails on timeouts, run `npm run test:coverage` and then `npm run diff-coverage` on their own, with nothing else running, and say so in the PR. Do not claim the test gate passed when it did not.
4. `npm run build` and `npm run check:bundle`. The main chunk is 247.1 KB gzipped against a 250 KB budget after PR 5 (244.7 KB after PR 3). Only 2.9 KB of headroom is left. Keep new copilot and probe code small, and if the budget fails, say so and report the size before you change the budget.
5. `npm run format:check` **last**, after every step that writes files, including the handoff docs.

PR 6 changes the UI only if a component changes. If it touches `src/components/`, run the UI-only gates in CLAUDE.md. Otherwise there are no Playwright, Storybook or screenshots.

Do not run `pkill -f "vite preview"`. Kill preview servers by PID.

## Git and PR rules

- Commit only on `t3/starbot-v3`. Commit messages end with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Push to the same branch and update PR #203's description (`gh pr edit 203 --body-file`). The description order is: a natural-language summary, then a "Pull Request Explanation" (pseudocode, a Mermaid diagram, risks and gaps), then the `pr-audit-handoff` Code Review Bundle as the last section. Keep the PR 1 to PR 5 sections, and add a PR 6 section before the bundle. End the description with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Never merge. Never mark the PR ready for review.

## Definition of done for PR 6

- Every PR 6 acceptance criterion in the plan is met and tested: no probes, one probe, several probes; probe selection works; ambiguous references ask; history and discoveries match stored data; fuel values and units are correct; hidden findings stay hidden; all probe queries are read-only.
- The probe decisions above are written into the PR 6 outcome, each with its reason.
- Each carried-forward item above is either fixed (its marker removed) or stated as deferred, with the reason.
- `npm run verify -- --base=origin/main` passes, or each failing gate is named and proven unrelated.
- Diff coverage is at least 85%.
- The handoff is updated with a "PR 6 outcome" section, in the same format as the PR 5 outcome.
