# Hack Bots — Freighter Automation Plan

> **Scope of this file.** Comms ▸ Notes, Comms ▸ Hacked Bots, the script editor, seeded freighters, the 30-credit / 50% breach, the hub encounter banner, the StarBot breach and script commands and the PyBot **freighter script target** (`pybot.v1.freighter`, PR #436, merged) already exist. This plan covers the rest: making every freighter **run its own script**, including its movement, and making a hacked freighter earn for the player. Stories are forward-only; HB-11 is done.

## Rules (stated once)

- **Naming.** Player-facing text says **Hacked Bots**, **Freighter Bots** or **Captured Hulls**, never "NPC". Internal ids such as `NPC_DUMMY` may stay. Tests use `expectNoNpcWord` from `src/test/noNpcCopy.ts`.
- **Engine-first.** The engine stays language-blind: it never imports `src/pybot/`. It owns time, movement, trade, settlement, faults and the ledger, and it asks an injected turn evaluator "what does this script do now?". The evaluator lives in `src/lib/` and runs the real PyBot VM. The composition root (`src/game/gameReducer.ts`) injects it into the reducer, and the offline path receives the same evaluator.
- **One stepper.** `advanceHackBots` is the only code that moves freighters. Live `TICK`, `TIME_SKIP_CLICK` and offline catch-up all call it, so they cannot drift.
- **Share with probes.** Probes and freighters share the `npcEngine` turn envelope (canonical order, per-entity RNG scope, fault isolation), the entity run (`runEntityScript`), the VM limits, the fog rule (a script sees only its own port) and the lib-side VM log.
- **No route clock.** A freighter's position is state (`nodeId` or `leg`), changed only by its script's `depart` command.
- **Territory.** Anything in `src/pybot/` goes on a `pybot/` branch and changes no engine, component, hook, lib or minigame file.
- **Tests.** Each story ships unit tests, plus an integration test where it crosses a layer. Property tests use `PROPERTY_RUNS`. Full playthroughs stay nightly.

## How a freighter runs

```mermaid
flowchart TD
  T[TICK / TIME_SKIP / offline] --> A[advanceHackBots]
  A --> Q{next event in window}
  Q -->|arrival| R[dock at port, next run = arrival + dwell]
  Q -->|run due| C[build context from the bot's own port]
  C --> E[turn evaluator: Check + VM]
  E -->|fault| F[bot FAULT, idles at port, one Comms Log line]
  E -->|buy / sell| S[trade at the quote, settle by setting, ledger line]
  S --> C
  E -->|depart| L[leg: arrive after the lane's flight time]
  E -->|None| W[wait one dwell]
  L --> Q
  W --> Q
  R --> Q
```

A run happens when the freighter is idle at a port after a **dwell** of 120 game seconds. A trade runs the script again at the same instant, up to **6 runs per visit session**. `depart` starts a leg and the freighter docks after the lane's flight time. `None`, or the sixth run, waits one more dwell.

## Decisions

| Topic            | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime          | Real PyBot VM through `runFreighterScript`, behind a `HackBotTurnEvaluator` injected into the reducer. Same VM limits as probes (2,000 instructions, 64 frames, 10,000 allocations, 64 KB memory).                                                                                                                                                                                                                                                                                                                                                          |
| Entity model     | A hack bot **composes** the `npcEngine` helpers (`buildTurnQueue`, `compareNpcTurnOrder`, `markNpcFaulted`, `entityTurnRngScope`) instead of becoming an `NpcEntity`: an `NpcEntity` carries a 624-word RNG state and an anchor/budget the freighter does not use, which would blow the save budget.                                                                                                                                                                                                                                                        |
| Script text      | Generated per bot from its saved parameters and the universe (`defaultScriptOf`). Only a player override is stored. It lists every hop (names, light years, flight time) as comments, a `STOPS` list and the trade logic, with explicit named imports.                                                                                                                                                                                                                                                                                                      |
| Settlement       | A bot setting, not text in the script: `dummy` (unhacked default, the player sees nothing), `skim` (default after a hijack: the unlimited dummy account pays the purchases, the player receives the **profit** of each sale), `player` (the player pays the purchases and receives the whole proceeds).                                                                                                                                                                                                                                                     |
| Unaffordable buy | A `player`-settled buy the player cannot pay faults the bot: "insufficient credits".                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Hold             | One commodity at a time, capacity **40** units (`HACK_BOT_CAPACITY`). Seeded batches are 5 to 25.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Market           | Quote-only: buy at the port's ask, sell at its bid. Bots never change stock or prices. `quoteAt` in `hackBotContext.ts` is the single hook where impact would plug in later.                                                                                                                                                                                                                                                                                                                                                                                |
| Faults           | The bot goes `FAULT` and idles at its port. Badge on the Hacked Bots tab, one Comms ▸ Log line, status pill with `Line N`. No banner. A bad command (for example `depart` with no lane) also faults. A fault the engine detects (not a script error) has no script line, so the pill omits `Line N`.                                                                                                                                                                                                                                                        |
| Ledger           | `HACK_BOT_PAYOUT` per sale paid to the player, `HACK_BOT_PURCHASE` per `player`-settled buy, both named by bot. Breach fees stay `HACK_BREACH`.                                                                                                                                                                                                                                                                                                                                                                                                             |
| Offline          | Every missed turn resolves, capped at **24 game hours**. Time beyond the cap is skipped: every freighter re-anchors at its home port (it keeps its cargo) and the last 24 hours are simulated.                                                                                                                                                                                                                                                                                                                                                              |
| Arming           | The editor and StarBot arm through the real Check (`checkSource(src, { target: 'freighter' })`). The reducer only accepts a script for a hijacked bot, and a script Check refuses faults at its first run.                                                                                                                                                                                                                                                                                                                                                  |
| Old saves        | Saves with freighters in an older shape are dropped and re-seeded from the save's seed on load.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Banner           | Hub only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| StarBot          | Read-only status, list, fault and earnings; pause and resume; the settlement command sets the bot's settlement.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Breach           | 30 credits at 50% odds (`HACK_BREACH_COST_CREDITS`, `HACK_BREACH_CHANCE_PERCENT` in `src/engine/hackBreach.ts`). Expected cost to hack a bot: 30 / 0.5 = **60 credits**.                                                                                                                                                                                                                                                                                                                                                                                    |
| Freighter floor  | A universe with at least one profitable port pair offers at least **6** freighters (`MIN_FREIGHTERS`): extra freighters are added to ports that already have a profitable route. A universe where no pair is profitable seeds none (see Known gaps).                                                                                                                                                                                                                                                                                                        |
| Freighter cap    | A universe seeds at most **24** freighters (`MAX_FREIGHTERS`). A map with more Spaceports fills the fleet from a seeded shuffle of its ports, two per port, then puts the fleet back in node order, so the freighters spread over the map. A map with room for everyone (the stock maps seed up to 22) is unchanged.                                                                                                                                                                                                                                        |
| Trip bound       | A seeded trip is at most **14** lane hops one way (`MAX_ROUTE_HOPS`, the longest trip in any of 300 stock seeds), so a freighter's saved loop is at most 28 stops and a full fleet stays near 22 KB of the pretty-printed export at any map size.                                                                                                                                                                                                                                                                                                           |
| Fast path        | A freighter on its unedited generated script is answered by `fastFreighterTurn` (`src/lib/pybotFreighterFastPath.ts`) instead of the VM. It returns an answer only when it is sure, and any odd situation (notes the script did not write, a stop off the loop, a fractional batch) runs on the VM. `pybotFreighterFastPath.test.ts` compares the two for every situation of seeded freighters and over a full 24 hours, including credits and ledger. Keep it in step with `LOGIC_LINES` in `hackBotTemplates.ts`. An edited script always runs on the VM. |
| Editing          | A hacked bot's editor opens from anywhere, because the bot is under remote control. Breaching still needs the ship at the bot's port.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Reused answers   | A script run is a pure function of the script and what it can see, so the evaluator reuses the answer to a repeated situation (same bot, port, hold, prices, lanes, notes). A script that mentions `random` is never reused.                                                                                                                                                                                                                                                                                                                                |

## Expected income per trip

One trip is one buy at the home port and one sale at the away port. For a bot with batch `Q`, home ask `A` and away bid `B`:

```
profit per trip = Q × (B − A)
```

Measured over eight seeded universes with the seeding rule "positive spread only" (before the runtime existed):

| Measure                    | Min   | Median | Max    |
| -------------------------- | ----- | ------ | ------ |
| Profit per loop (credits)  | 5     | 132    | 1,776  |
| Loop length (game seconds) | 1,800 | 18,360 | 56,280 |
| Credits per game hour      | 2     | 32     | 277    |

### Measured on the real runtime (HB-20)

Sixteen seeded universes (`sol`, `x2`, `hack-bot-seed`, `a` to `e`, `andromeda`, `x1`, `x3`, `alpha`, `beta`, `gamma`, `delta`, `budget-seed`), every freighter hacked on the skim settlement, the real stepper and evaluator, one 18,360-second span (5.1 game hours, the median loop). Measured on 2026-12-24, after the fleet cap and the fast path (PR #438); the fast path and the VM alone give the same fleet in every universe.

| Measure                             | Result                                                   |
| ----------------------------------- | -------------------------------------------------------- |
| Freighters per universe             | 6 to 20 (14 of 16 seeds); seeds `sol` and `x2` seed none |
| Credits earned per bot, median      | 130                                                      |
| Credits earned per bot, mean        | 357                                                      |
| Credits earned per bot, 10th / 90th | 0 / 968                                                  |
| Bots that earned nothing in 5.1 h   | 22 of 148 (15%): long loops that have not sold yet       |

The expected cost to hack a bot is 60 credits (30 at 50%), so a median bot repays a breach inside its first loop, and about one bot in seven has not sold anything by then. An earlier run on another seed list, which was not kept, gave a median of 191 and a mean of 598, so read the spread between seeds rather than the difference between the two runs. The estimate of 132 per loop before that was measured before the 120-second dwell and before the 40-unit hold.

To repeat the measurement, for each seed take `createInitialGameState(seed).hackBots`, mark every bot hijacked with settlement `skim`, call `advanceHackBots` with `createPyBotFreighterTurnEvaluator()` for 18,360 seconds and read each bot's `earnedCredits`. Run it again at the new size once the universe grows.

Cost of running the fleet: one real VM run takes about 5 ms (2.9 ms of it is the Check that runs on every run), so a cold 24-game-hour catch-up on the VM alone took about 1.5 s for 14 freighters and about 6 s for 24 freighters on a 300-Spaceport map. A freighter on its generated script now skips the VM: the same catch-up takes 38 ms for 14 stock freighters and about 120 ms for 24 on the 300-Spaceport map. Only a hacked freighter on an edited script pays for the VM. The turn input also works out its quotes, lanes and script text only when an evaluator reads them, because rebuilding them from the whole map was 80% of the remaining time.

## Order of work

```mermaid
flowchart LR
  H12[HB-12 plan + types + save + seeding] --> H13[HB-13 script generator]
  H12 --> H14[HB-14 stepper]
  H13 --> H15[HB-15 evaluator + wiring]
  H14 --> H15
  H15 --> H16[HB-16 UI]
  H15 --> H17[HB-17 StarBot]
  H15 --> H18[HB-18 tests]
  H16 --> H19[HB-19 E2E]
  H17 --> H19
  H18 --> H19
  H19 --> H20[HB-20 balance + PR handoff]
```

## Stories

Every story: change only the listed files; run `npx tsc --noEmit` and the named tests.

### HB-11 — Freighter script target — **done** (PR #436)

`pybot.v1.freighter` (`log`, `notes`, `route`, `trade`), `runFreighterScript`, the Check target and the pure multi-trip test in `src/pybot/host/freighterRoutes.test.ts`.

### HB-12 — Bot state, settlement setting, ledger kinds, save, seeding — **done**

- Files: `hackBot.types.ts`, `hackBotSave.ts`, `hackBotSeeding.ts`, `transitFinancial.types.ts`, `src/lib/saveMigrations.hackBots.ts`, `hackBotConstants.ts`.
- New fields: `seqId`, `nodeId`, `leg`, `cargo`, `settlement`, `nextTurnAtSeconds`, `turnsRun`, `earnedCredits`. `phaseSeconds` is removed.
- Tests: save round trip, hostile records dropped, migration re-seeds, `SAVE_BUDGET_BYTES` holds.

### HB-13 — Script generator — **done**

- Files: `hackBotTemplates.ts` (`defaultScriptOf(bot, world)`), `src/lib/pybotFreighterScript.test.ts`.
- Output: hop comments, `STOPS`, a stop index in `notes` so a path that revisits a port (`A B C B`) does not bounce, explicit `from pybot.v1.freighter import ...`.
- Tests: every seeded script passes `checkSource` (target `freighter`) and runs under `runFreighterScript`.

### HB-14 — The stepper — **done**

- Files: `hackBotStepper.ts`, `hackBotContext.ts`, `hackBotCommands.ts`, `hackBotSettlement.ts`, `hackBotTurn.types.ts`, `npcEngine.ts` (`entityTurnRngScope`).
- `advanceHackBots(state, evaluate, seconds)`: event-driven, canonical order, no `Date`, no `Math.random`, no input mutation.
- Wired into `TICK`, `TIME_SKIP_CLICK` and `resolveOfflineProgression`.
- Tests: arrival, dwell, run cap, each command, each fault, settlement per mode, ledger, cap and re-anchor.

### HB-15 — Evaluator and wiring — **done**

- Files: `src/lib/pybotFreighterRunner.ts`, `src/lib/pybotRng.ts` (shared with probes), `src/game/gameReducer.ts`, `src/engine/engineEnv.ts`, `src/hooks/usePersistentGame.ts`, `src/lib/pybotOfflineRunner.ts`.
- Tests: fog (the host context holds only the bot's own port), TICK vs offline parity, an identical rerun.

### HB-16 — Hacked Bots UI — **done**

- Files: `HackedBotsTab.tsx`, `HackedBotParts.tsx`, `HackBotEditorScreen.tsx`, `HackBotGuidePanel.tsx`, `src/lib/hackBotPresets.ts`, `src/lib/pybotFreighterCheck.ts`, `src/lib/hackBotView.ts`, the sub-tab and desktop-rail fault badge, the Comms ▸ Log line (`stateLogger.ts`, `logDiffMessages.ts`), stories.
- A settlement control, fault surfaces, Arm through the real Check, presets in the new dialect.

### HB-17 — StarBot — **done**

- Follow the `new-starbot-command` skill. Read-only status, list, fault and earnings; pause and resume; settlement.
- Tests: the generated `docs/starbot/COMMANDS.md`, planner tests.

### HB-18 — Engine multi-trip and property tests — **done**

- Files: `src/engine/hackBotTrips.test.ts`, `hackBotAutomation.integration.test.ts`, `hackBot.property.test.ts`.
- Three freighters (3-port loop, 2-port back and forth, 4-port ring) through the real reducer, stepper, ledger and PyBot VM, for 5 then 20 sales each: no faults, stops in order, exact dwell plus lane-time arrivals, cargo conservation, exact books, ledger lines match payouts, TICK vs offline identical, identical rerun.

### HB-19 — E2E — **done**

- Files: `tests/e2e/hack-bots.spec.ts` at 390×844 and 1280×800: breach, arm, watch credits and the Log, fault pill, reload.

### HB-20 — Balance and PR handoff

- Re-measure income on the real runtime (done, above), set the freighter floor (done), fix the SonarCloud finding, rewrite the PR description, run the audit bundle once.

## Known gaps

- Bot trades do not move the market (decided). Add the hook, not the behaviour.
- The encounter banner is hub-only (decided).
- An engine-detected fault has no script line, because `FreighterCommand` does not carry the span of the returned command. Carrying it is a small `pybot/` PR.
- `NPC_DUMMY` remains an internal id.
- A universe with no profitable port pair seeds no freighters (`sol` and `x2` of the sixteen measured seeds). This is a universe-size balance issue: with so few Spaceports the ask-to-bid gap swallows every price difference. A universe with hundreds of Spaceports will always have profitable pairs. Do not paper over it with fallback routes.
- Scale. The cap, the trip bound and the fast path above bound the fleet's save size and catch-up time, and seeding a 1,024-Spaceport map takes about 0.2 s. What is left:
  - **The save budget is the real limit, and the map uses most of it.** A stock new game already exports 120 to 143 KB of the 166 KB `SAVE_BUDGET_BYTES`, nearly all of it the universe (nodes, lanes, markets, bodies). A freighter costs about 760 to 930 bytes of that pretty-printed export, so 24 freighters are 18 to 22 KB. A universe of hundreds of Spaceports will not fit however small the fleet is; it needs a save that regenerates the universe from its seed. That is a bigger piece of work than the fleet and should come first.
  - **Lazy catch-up is not needed at the cap, and would be safe later.** Bots never change a quote (`portMarkets` is written only when a universe is created) and an unhacked bot settles into its own account, so a bot advanced alone from its own last event gives the same state as advancing the whole fleet. If the cap ever rises, advance an unhacked freighter only while the ship is docked on its route, from its own pending event up to now. The stepper is also O(fleet size) per event, so it would need an index before a fleet of hundreds.
  - **Compile once, run many** is still the right fix for freighters on edited scripts (about half of a VM run is the Check). It is a `pybot/` PR.
- Faults that happen during an offline catch-up show on the tab badge and the status pill but write no Log line, because the Log records live reducer actions.
- A freighter's `log.*` output is not kept: the script runs inside the reducer, which writes no VM log.
- A `player`-settled bot can spend the player down to a few credits; only a buy the player cannot afford faults.
