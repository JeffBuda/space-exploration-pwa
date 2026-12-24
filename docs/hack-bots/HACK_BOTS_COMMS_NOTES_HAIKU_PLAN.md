# Hack Bots — Automation Plan (remaining work)

> **Scope of this file.** Only work that is **not yet built**. Comms ▸ Notes, Comms ▸ Hacked Bots, the script editor, the seeded freighters with their route clock, the 1000-credit / 15% breach, the hub encounter banner, the StarBot breach and script commands, and the save fields all shipped in PR #433. Read that PR for what exists; this plan covers what makes a hacked freighter **earn**.

## Rules (stated once)

- **Naming.** Player-facing text says **Hacked Bots**, **Freighter Bots** or **Captured Hulls**, never "NPC". Internal ids such as `NPC_DUMMY` may stay. Tests use `expectNoNpcWord` from `src/test/noNpcCopy.ts`; do not paste the regex again.
- **Engine-first.** The engine stays language-blind: it never imports `src/pybot/`. The VM runs in a driver in `src/lib/`, the way probes and AutoPylot run, and the driver dispatches an action carrying the result. Components never call the engine; they get props from `src/app/`.
- **Territory.** Anything in `src/pybot/` goes on a `pybot/` branch and changes no engine, component, hook, lib or minigame file.
- **Settlement is checked where it happens.** A trade settles to an account only after `resolveSettlementAccount` accepts the account **at the verb, at run time**. Scanning script text for account names is not a defence and is removed (HB-18).
- **Tests.** Each story ships unit tests, plus an integration test where it crosses a layer. Property tests use `PROPERTY_RUNS`. Full playthroughs stay nightly.

## Decisions already made

| Topic           | Decision                                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Runtime         | Real PyBot VM through a new bot host. Bot scripts move to real PyBot syntax.                                                      |
| Prerequisite PR | A stacked `pybot/` PR (HB-11) merges first; #433 is rebased on it.                                                                |
| Market          | Bots settle at the quoted bid and ask. They never change port stock or prices. Leave one documented hook for impact later.        |
| Offline         | All missed bot turns resolve deterministically on return, capped at 24 game hours.                                                |
| Faults          | Bot goes `FAULT` and idles at its node. Badge on Comms ▸ Hacked Bots, one Comms ▸ Log line, status pill with `Line N`. No banner. |
| Ledger          | One line per bot payout, named by bot. One line per breach fee (done: kind `HACK_BREACH`).                                        |
| Funds           | A player-settled buy the player cannot pay faults the bot with "insufficient credits". The bot's own dummy account is unlimited.  |
| Old saves       | A save with no `hackBots` field gets the freighters its seed generates (done).                                                    |
| Banner          | Hub only.                                                                                                                         |
| StarBot         | Read-only status, list, fault and earnings; plus pause and resume.                                                                |
| VM limits       | Same as probes: 2,000 instructions, 64 frames, 10,000 allocations, 64 KB memory.                                                  |
| Breach balance  | 15% and 1000 credits stay, in `src/engine/hackBreach.ts`. See the numbers below before tuning.                                    |

## Balance numbers to tune against

Measured over eight seeded universes, with the current seeding (positive spread only):

| Measure                    | Min   | Median | Max    |
| -------------------------- | ----- | ------ | ------ |
| Profit per loop (credits)  | 5     | 132    | 1,776  |
| Loop length (game seconds) | 1,800 | 18,360 | 56,280 |
| Credits per game hour      | 2     | 32     | 277    |

Expected breach cost is 1000 / 0.15 ≈ **6,667 credits**. At the median bot that is about **208 game hours** to pay back; at the best bots about 24. Seeded universes held between **2 and 20 freighters**, so a seed can offer very few. Treat both as the first things to tune once bots really trade (HB-20).

## Order of work

```mermaid
flowchart LR
  P[HB-11 pybot/ PR: bot host] --> R[HB-12 driver and turn action]
  R --> S[HB-13 settlement and ledger]
  R --> D[HB-14 script dialect and presets]
  S --> O[HB-15 offline catch-up]
  S --> F[HB-16 fault surfaces]
  S --> B[HB-17 StarBot status, pause, resume]
  D --> V[HB-18 remove text validator]
  O --> I[HB-19 integration and E2E]
  F --> I
  B --> I
  V --> I
  I --> T[HB-20 balance and PR handoff]
```

HB-11 is its own `pybot/` PR. HB-12 to HB-20 are commits on PR #433 after it is rebased on HB-11.

## Stories

Every story: change only the listed files; run `npx tsc --noEmit` and the named tests; stop and report after two failed attempts at the same gate. Use Haiku 5.5 (medium) unless a story says Sonnet 5.5.

### HB-11 — Bot host in the PyBot VM (`pybot/` branch) — Sonnet 5.5

Read `src/pybot/host/probeHost.ts`, `probeRecords.ts` and `src/pybot/limits.ts` first; the bot host mirrors the probe host.

- Files: `src/pybot/host/botHost.ts`, `botRecords.ts`, `src/pybot/verbs/table.ts` (bot verbs), `src/pybot/limits.ts` (`BOT_VM_LIMITS` equal to the probe limits), docs and tests under `tests/pybot/`.
- Verbs: `buy(symbol, qty, account)`, `sell(symbol, qty, account)`, `travel(node_id)`, plus read-only `bot.node`, `bot.cargo`, `quote(symbol)`. The `account` argument is passed to the host as a string and is not interpreted by the VM.
- Check mode rejects unknown verbs and missing arguments with the same diagnostics the probe host uses.
- Tests: host run (ok, fault, over-budget), Check rejections, determinism (same memory and seed give the same result), and no access to game state outside the records passed in (copy the `noGameStateEscape` pattern).

### HB-12 — Driver and turn action

- Files: `src/lib/hackBotRuntime.ts`, `src/hooks/` driver call from the existing tick path, `src/engine/gameStateMachine.hackBots.ts` (`HACK_BOT_TURN`), `src/engine/commands.ts`.
- One pure step per bot: read the bot's node and quotes, run the VM with `BOT_VM_LIMITS`, return the planned trade or move and the new `memory`. The action applies it; the VM never mutates state.
- A hacked, `ACTIVE` bot at a node it can act on takes one turn per dwell. Unhacked bots only follow their route.
- Tests: step is pure (deep-frozen input), a fault leaves the other bots untouched, `HACK_BOT_TURN` is a no-op for an unhacked, paused or faulted bot.

### HB-13 — Settlement and ledger

- Files: `src/engine/hackBotSettlement.ts`, `src/engine/hackBotExecutor.ts`, `transitFinancial.types.ts` (`HACK_BOT_PAYOUT`).
- Each trade settles at the quote. `resolveSettlementAccount` runs at settlement; `null` faults the bot. Full redirection pays the player on both legs; net skim charges the unlimited dummy account on the buy and pays the player on the sell.
- A player-settled buy with too few credits faults the bot ("insufficient credits"). One ledger line per trade, named by bot, through `applyCreditDelta`.
- Tests: both modes, an unknown account, low funds, ledger balance equals credits, `totalCreditsEarned` counts sell income only, no change to port stock or prices.

### HB-14 — Script dialect and presets

- Files: `src/engine/hackBotTemplates.ts`, `src/lib/hackBotPresets.ts` and their tests.
- Rewrite the generated script and the six presets in the HB-11 syntax. Every preset must pass the real Check.
- Tests: each preset passes Check and runs one turn on a fixture bot without a fault; the generated script for a seeded bot trades its own symbol between its own ports.

### HB-15 — Offline catch-up

- Files: `src/engine/offlineProgression.ts`, `src/lib/hackBotRuntime.ts`.
- On return, run every missed turn through the same step as a live tick, up to 24 game hours.
- Tests: a property test that live ticks and offline catch-up over the same span give the same bot state and ledger; the cap holds; a save with no hacked bots is unchanged.

### HB-16 — Fault surfaces

- Files: `src/lib/shellTabs.ts` and `ShellTabTrigger` badge wiring, Comms ▸ Log formatting (`logPybot.ts` or a new `logHackBots.ts`), `HackedBotsTab.tsx`.
- Badge counts faulted bots; a Log line is written once per fault; the row keeps its status pill and `Line N`. Restoring the default script or re-arming clears the badge.
- Tests: badge appears and clears; one log line per fault, not per tick; geometry at 390×844.

### HB-17 — StarBot status, pause and resume

- Follow the `new-starbot-command` skill. Files: `src/lib/copilotHack*.ts`, `src/starbot/reference/referenceHacks.ts`, `docs/starbot/COMMANDS.md` (generated), engine actions `HACK_BOT_PAUSE` and `HACK_BOT_RESUME` in `commands.ts`.
- Read-only: list hacked bots, one bot's status and last fault, recent earnings. Pause and resume ask for confirmation.
- Tests: the generated command reference, planner plans for each command, reducer actions.

### HB-18 — Remove the text validator

- Files: `src/engine/hackBotExecutor.ts`, `src/lib/hackBotScriptCheck.ts`, the editor wiring.
- Delete the regex account scan and `retargetSettlementAccount`'s text rewrite. The editor's Arm uses the real Check; "replace settlement account" becomes an edit to the account argument made through the real parser.
- Tests: the reassignment bypass (`ACCT = "EVIL"` then a conditional `ACCT = "PLAYER_ACCT"`) is refused at run time, not by text scanning.

### HB-19 — Integration and E2E

- Files: `src/engine/hackBotAutomation.integration.test.ts`, `tests/e2e/hack-bots.spec.ts`.
- Integration: breach, arm, tick, trade, ledger line, save and reload, offline catch-up, and a legacy save.
- E2E at 390×844 and 1280×800: breach a freighter, arm a preset, watch credits and the Log, reload, see the same state; no `console.error`.
- Property: map visibility (`revealedNodeIds`, `scannedSystemIds`, `universeEdges`) is identical before and after any bot turn.

### HB-20 — Balance and PR handoff

- Re-run the income measurement above on the real runtime, then choose breach cost, odds and dwell; keep them in one constants block.
- Decide the minimum freighters per universe (a seed with 2 freighters is too few).
- Investigate the SonarCloud "Reliability Rating on New Code" failure on #433.
- Rewrite the PR description (summary, pseudocode, diagrams, risks) and run the audit bundle once.

## Known gaps

- Bot trades do not move the market (decided). Add the hook, not the behaviour.
- The encounter banner is hub-only (decided).
- A universe can seed very few freighters; HB-20 owns this.
- `NPC_DUMMY` remains an internal id.
