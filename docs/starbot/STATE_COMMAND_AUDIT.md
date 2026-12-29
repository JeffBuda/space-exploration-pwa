# StarBot state/command audit

Audit date: 2026-12-14. Branch: `t3/starbot-command-state-audit`.

**Question.** For every state the game engine can be in, and for every transition
out of that state, is there a StarBot (Ship Co-Pilot chat) command that performs
it — so a chat-only player can never be stuck on a screen with no way forward?

**Method.** Enumerate the engine's phases and sub-states from
`src/engine/gameStateMachine.types.ts` and every handler that assigns
`gamePhase` (`gameStateMachine.transitions.ts`, `.orbits.ts`, `.transit.ts`,
`.minigames.ts`, `.contracts.ts`, `financials.ts`, and each minigame binding's
`onWin`/`onLose` in `src/minigames/<game>/def.ts`). Then check each transition
against the chat layer: the parser (`shipCopilotParser`, `copilotVocabulary`,
`copilotExactCommands`, the intent catalog) and the planners
(`copilotFlightPlanner`, `copilotPhasePlanner`, `copilotMinigamePlanner`,
`copilotRoutePlanner`, `copilotContractPlanner`, `copilotTimePlanner`,
`copilotInfoPlanner`), cross-checked against the generated reference
`docs/starbot/COMMANDS.md`, which a test keeps honest.

**Verdict.** Before this PR there was one true dead end (END_GAME — victory and
bankruptcy alike had no chat exit), three unreachable transitions (abort for
non-landing/scan minigames, starting Cargo Snag, loading the saved course), and
no command that answered "where am I, sub-state included, and what gets me out
of here?". All of those are fixed here. Everything else either already had a
command, is completion of a run by playing the minigame on screen (the d100
`roll` + `acknowledge result` pair is the chat equivalent), or is an internal
engine action no player dispatches directly. The remaining gaps are listed in
§5 with reasons; none of them can strand a player in a phase.

## 1. Engine state inventory

The reducer's state is `GameState` (`gameStateMachine.types.ts`). Its phase is
one of 11 `GamePhase` values. Phase traits (cadence / on-body / route-locked)
come from `src/engine/phaseTraits.ts`.

| Phase (`gamePhase`)   | Meaning                                        | Traits                  |
| --------------------- | ---------------------------------------------- | ----------------------- |
| `INSTALL_GATE`        | Install screen before a run starts             | locked                  |
| `STAR_SYSTEM_HUB`     | Star system screen (map, bodies, route)        | room                    |
| `SPACEPORT_WELCOME`   | Spaceport concourse (docked)                   | room                    |
| `SPACEPORT_MARKET`    | Market of the docked spaceport                 | room                    |
| `SPACEPORT_JOB_BOARD` | Job Board of the docked spaceport              | room                    |
| `IN_TRANSIT`          | Warp hop in flight (`activeHop` counting down) | timed, transit-family   |
| `PIRATE_LOSS`         | Pirates breached the hold; toll owed           | locked, transit-family  |
| `ORBITING_BODY`       | Orbiting the selected body                     | on-body, idle           |
| `MINIGAME`            | An arcade minigame is on screen                | from the game's binding |
| `LANDED_MINING`       | On the surface, mining loop running            | on-body, timed          |
| `END_GAME`            | Run finished (`endGameOutcome` set)            | locked                  |

### Sub-states that gate transitions

| Sub-state            | Values                                                                                                                 | Where it lives                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| End-game outcome     | `CODEX_VICTORY` \| `BANKRUPTCY`                                                                                        | `endGameOutcome.outcome`                                                                 |
| Minigame kind        | CARGO_SNAG, CORE_IGNITION, MINING_PROBE_LANDER, ORBITAL_PLANET_SCANR, PASSWORD_HAXR, SIGNAL_JAMMER, SOLDIERING_CIRCUIT | `minigames.active.kind`                                                                  |
| Minigame held result | live \| finished-and-held (`pendingResult`)                                                                            | `minigames.pendingResult`                                                                |
| Minigame practice    | live practice run (debug only)                                                                                         | `minigames.active.practice`                                                              |
| Orbiting scan        | selected body unscanned \| scanned                                                                                     | `scannedBodyIds` vs `selectedBodyId`                                                     |
| Mining element       | none selected \| `miningElement` set                                                                                   | `miningElement`                                                                          |
| Hop                  | none \| in flight (`remainingSeconds > 0`) \| finished-but-unarrived (`<= 0`)                                          | `activeHop`                                                                              |
| Notices (non-phase)  | discovery card, retired-probe notice, expired-contract notices, financial alerts                                       | `lastDiscovery`, `latestRetiredProbeNotice`, `recentExpiredContracts`, `financialAlerts` |

## 2. Transition inventory (out of every state)

Engine actions are the only write path (`GameAction` in
`gameStateMachine.types.ts`); the reducer in `src/game/gameReducer.ts` /
`gameStateMachine.ts` is the single judge. "Dest" is the resulting `gamePhase`.

### INSTALL_GATE

| Action             | Guard          | Dest                                                            |
| ------------------ | -------------- | --------------------------------------------------------------- |
| `COMPLETE_INSTALL` | `isStandalone` | existing run → `STAR_SYSTEM_HUB`; new run → `SPACEPORT_WELCOME` |
| `RESET_NEW_RUN`    | — (any phase)  | `SPACEPORT_WELCOME`, fresh sector                               |

### STAR_SYSTEM_HUB

| Action                         | Guard                                                                                                         | Dest                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `SELECT_BODY`                  | (handler unconditional; UI offers it here and at a spaceport)                                                 | `ORBITING_BODY`                              |
| `ENTER_SPACEPORT`              | here + system has a spaceport (+ docking fee; may end in `END_GAME`/BANKRUPTCY)                               | `SPACEPORT_WELCOME`                          |
| `ENGAGE_WARP`                  | here or `SPACEPORT_WELCOME`, route plotted/valid, first leg affordable, burn does not breach bankruptcy limit | `IN_TRANSIT`                                 |
| `START_OR_ADVANCE_SCAN` (body) | body unscanned                                                                                                | `ORBITING_BODY`, then `MINIGAME` (scan game) |
| `START_MINIGAME`               | game startable here (CORE_IGNITION, SOLDIERING_CIRCUIT, PASSWORD_HAXR practice/debug)                         | `MINIGAME`                                   |
| `COMPLETE_CONTRACT`            | contract due at this system                                                                                   | stays (paid)                                 |
| `TICK`                         | clock always runs (energy, probes, contracts, bills; bankruptcy may end the run)                              | stays; possibly `END_GAME`                   |

Phase-preserving: `PLOT_ROUTE_NODE`, `TAP_ROUTE_NODE`, `CLEAR_ROUTE`,
`SAVE_ROUTE_SLOT`, `LOAD_ROUTE_SLOT`, `SCAN_CURRENT_SYSTEM` (needs energy, not
mid-hop-after-arrival), `CHART_FRONTIER_EDGE` (only for the system the ship is
in: a system is scanned from inside it), `LAUNCH_PROBE`, `BUY_PROBE`
(market-priced), dismissals, toggles.

### SPACEPORT_WELCOME

| Action                      | Guard                                                                                  | Dest                                           |
| --------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `ENTER_MARKET`              | (handler unconditional; UI/planner gate to here)                                       | `SPACEPORT_MARKET`                             |
| `ENTER_JOB_BOARD`           | here                                                                                   | `SPACEPORT_JOB_BOARD`                          |
| `UNDOCK_TO_ORBIT`           | here; ~`UNDOCK_GATE_TRIGGER_PERCENT` of attempts detour via the Password Haxr minigame | direct `STAR_SYSTEM_HUB`, or `MINIGAME` (gate) |
| `ENGAGE_WARP`               | as above                                                                               | `IN_TRANSIT`                                   |
| `SELECT_BODY`               | via undock (UI)                                                                        | `ORBITING_BODY`                                |
| `START_MINIGAME` CARGO_SNAG | here (the "Play Cargo Snag" tile)                                                      | `MINIGAME`                                     |
| `COMPLETE_CONTRACT`         | contract due here                                                                      | stays (paid)                                   |

### SPACEPORT_MARKET

| Action            | Guard                                                                           | Dest                                     |
| ----------------- | ------------------------------------------------------------------------------- | ---------------------------------------- |
| `LEAVE_MARKET`    | —                                                                               | `SPACEPORT_WELCOME`                      |
| `UNDOCK_TO_ORBIT` | handler: from any non-WELCOME phase it lands in the hub directly (no gate roll) | `STAR_SYSTEM_HUB`                        |
| `EXECUTE_TRADE`   | port-quoted price, funds/cargo; a BUY completing the Codex ends the run         | stays; possibly `END_GAME`/CODEX_VICTORY |
| `BUY_PROBE`       | market prices                                                                   | stays                                    |

### SPACEPORT_JOB_BOARD

| Action              | Guard                                             | Dest                  |
| ------------------- | ------------------------------------------------- | --------------------- |
| `LEAVE_JOB_BOARD`   | here                                              | `SPACEPORT_WELCOME`   |
| `UNDOCK_TO_ORBIT`   | as market undock                                  | `STAR_SYSTEM_HUB`     |
| `ACCEPT_CONTRACT`   | board listing here, slot free, deposit affordable | stays (contract held) |
| `COMPLETE_CONTRACT` | due here                                          | stays (paid)          |

### IN_TRANSIT

| Action                     | Guard                                            | Dest                                                                                    |
| -------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `TICK` / `TIME_SKIP_CLICK` | hop remaining; ambush-pending lanes ambush first | arrival → `SPACEPORT_WELCOME` or `STAR_SYSTEM_HUB`; ambush → `MINIGAME` (Signal Jammer) |
| `TRIGGER_PIRATE_AMBUSH`    | non-Sol origin, once per leg                     | `MINIGAME` (Signal Jammer) if a game is registered, else stays with the lane learned    |

There is deliberately **no** manual abort/turn-back action mid-hop; the timed
arrival (or an ambush) is the only way out, by design.

### MINIGAME (per binding; `phase: 'MINIGAME'`)

A run finishes in exactly one way: play and `MINIGAME_SUBMIT`, take the d100
`MINIGAME_ASSIST`, or give it up (`MINIGAME_ABORT` / `PIRATE_BREACH` /
`ABORT_LANDING` for the lander). Every finish is **held**
(`pendingResult` set, phase unchanged) until the player dispatches
`MINIGAME_ACKNOWLEDGE_RESULT`, which applies the binding's ending once:

| Kind                 | Trigger / entry                          | Win →                                | Lose →                               |
| -------------------- | ---------------------------------------- | ------------------------------------ | ------------------------------------ |
| ORBITAL_PLANET_SCANR | `BODY_SCAN` (scan an unscanned body)     | `ORBITING_BODY`, body marked scanned | `ORBITING_BODY`                      |
| MINING_PROBE_LANDER  | `BODY_LANDING` (land on a scanned body)  | `LANDED_MINING`                      | `ORBITING_BODY` (+ energy penalty)   |
| SIGNAL_JAMMER        | `LANE_AMBUSH` (pirates mid-hop)          | `IN_TRANSIT` (hop resumed)           | `PIRATE_LOSS`                        |
| PASSWORD_HAXR        | `SPACEPORT_UNDOCK` gate (leaving a port) | `STAR_SYSTEM_HUB` (undocked)         | `SPACEPORT_WELCOME` (stays docked)   |
| PASSWORD_HAXR        | `FREIGHTER_BREACH` (`HACK_BOT_BREACH`)   | origin phase, freighter hacked       | origin phase, freighter still locked |
| CARGO_SNAG           | `START_MINIGAME` at the concourse        | `SPACEPORT_WELCOME` (+ cargo grant)  | `SPACEPORT_WELCOME`                  |
| CORE_IGNITION        | debug/practice start                     | `STAR_SYSTEM_HUB`                    | `STAR_SYSTEM_HUB`                    |
| SOLDIERING_CIRCUIT   | debug/practice start                     | `STAR_SYSTEM_HUB`                    | `STAR_SYSTEM_HUB`                    |

Practice runs (`DEBUG_START_MINIGAME`) apply nothing and return to their
origin phase on acknowledgement.

### PIRATE_LOSS

| Action                    | Guard                                                        | Dest                                                                                                                     |
| ------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `ACKNOWLEDGE_PIRATE_LOSS` | toll applied (cargo seized, or energy penalty if hold empty) | hop remaining → `IN_TRANSIT`; hop finished/no hop → arrival phase (`SPACEPORT_WELCOME`/`STAR_SYSTEM_HUB`, + docking fee) |

### ORBITING_BODY

| Action                  | Guard          | Dest                                  |
| ----------------------- | -------------- | ------------------------------------- |
| `START_OR_ADVANCE_SCAN` | unscanned body | `MINIGAME` (scan); scanned body stays |
| `APPROACH_LANDING`      | body scanned   | `MINIGAME` (lander)                   |
| `BACK_TO_SYSTEM`        | —              | `STAR_SYSTEM_HUB`                     |

### LANDED_MINING

| Action                     | Guard                                                                              | Dest                                     |
| -------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------- |
| `SELECT_MINING_ELEMENT`    | element minable on this body (planner/UI gate)                                     | stays (mining loop targets it)           |
| `TICK` / `TIME_SKIP_CLICK` | extraction cycles complete via `ADVANCE_MINING`; completing the Codex ends the run | stays; possibly `END_GAME`/CODEX_VICTORY |
| `TAKE_OFF`                 | —                                                                                  | `ORBITING_BODY`                          |

### END_GAME

| Action                  | Guard                                                       | Dest                                                   |
| ----------------------- | ----------------------------------------------------------- | ------------------------------------------------------ |
| `CONTINUE_ENDLESS_MODE` | outcome is CODEX_VICTORY (handler refuses bankruptcy)       | `STAR_SYSTEM_HUB` at Sol, `endlessMode`, route cleared |
| `RESET_NEW_RUN`         | — (one of the few actions the bankruptcy gate still allows) | `SPACEPORT_WELCOME`, fresh sector                      |

After BANKRUPTCY the reducer refuses every gameplay action except
`RESET_NEW_RUN`, the clock, overlays, dismissals and debug overrides
(`BANKRUPT_ALLOWED_ACTIONS` in `gameStateMachine.ts`).

### Any-phase / clock

`TICK` runs in every phase (solar regen, probe flight, contract deadlines,
hourly maintenance bills — a bill can end the run in bankruptcy from almost
anywhere). `RESET_NEW_RUN` works from any phase. `TOGGLE_SYSTEM_MENU` /
`TOGGLE_DEBUG_CONSOLE` are UI overlays, not game states.

## 3. StarBot coverage per transition

Covered = a chat phrase plans the action (through the real planner, previewed
through the reducer). "Indirect" = reachable by a two-step chat sequence.
Phrases are the canonical ones from `docs/starbot/COMMANDS.md`.

| From → To (action)                                             | StarBot                                                                                                         |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| INSTALL_GATE → hub/welcome (`COMPLETE_INSTALL`)                | `start` ✓                                                                                                       |
| HUB → ORBITING_BODY (`SELECT_BODY`)                            | `orbit <body>` ✓                                                                                                |
| HUB → SPACEPORT_WELCOME (`ENTER_SPACEPORT`)                    | `port` ✓                                                                                                        |
| HUB/WELCOME → IN_TRANSIT (`ENGAGE_WARP`)                       | `warp` ✓                                                                                                        |
| ORBITING (unscanned) → MINIGAME scan (`START_OR_ADVANCE_SCAN`) | `scan` ✓                                                                                                        |
| ORBITING (scanned) → MINIGAME lander (`APPROACH_LANDING`)      | `land` ✓                                                                                                        |
| MINIGAME lander → LANDED_MINING / ORBITING (ack win/lose)      | play, or `roll` then `acknowledge result` ✓                                                                     |
| MINIGAME any kind → held → dest (ack)                          | `roll`, `abort`, then `acknowledge result` ✓ (abort fixed, §4)                                                  |
| MINIGAME scanr → ORBITING (ack)                                | `roll`/`abort` + `acknowledge result` ✓                                                                         |
| WELCOME → MARKET (`ENTER_MARKET`)                              | `market` ✓                                                                                                      |
| MARKET → WELCOME (`LEAVE_MARKET`)                              | `port` (planner special-case) ✓ indirect wording                                                                |
| WELCOME → JOB_BOARD (`ENTER_JOB_BOARD`)                        | via `accept contract <n>` (chains entry); `list contracts` reads the board from the concourse ✓ indirect        |
| JOB_BOARD → WELCOME (`LEAVE_JOB_BOARD`)                        | `port` ✓                                                                                                        |
| WELCOME/MARKET/JOB_BOARD → HUB (`UNDOCK_TO_ORBIT`)             | `undock` ✓ (incl. Password Haxr gate, then `roll`/`abort` + ack)                                                |
| WELCOME → MINIGAME cargo-snag (`START_MINIGAME`)               | `play cargo snag` ✓ (fixed, §4)                                                                                 |
| MARKET trade / buy probe (stay)                                | `buy`/`sell`, `buy <tier> probes` ✓                                                                             |
| JOB_BOARD accept (stay), delivery (stay)                       | `accept contract <n>`, `complete delivery` ✓                                                                    |
| IN_TRANSIT → arrival/ambush (`TICK`)                           | `wait` ✓ (no manual exit exists engine-side)                                                                    |
| MINIGAME jammer → IN_TRANSIT / PIRATE_LOSS (ack)               | `roll`/`abort` + `acknowledge result` ✓                                                                         |
| PIRATE_LOSS → IN_TRANSIT/arrival (`ACKNOWLEDGE_PIRATE_LOSS`)   | `continue` ✓ (destination-spacesport bug fixed, §4)                                                             |
| ORBITING → HUB (`BACK_TO_SYSTEM`)                              | `back` ✓                                                                                                        |
| ORBITING → orbit another body                                  | `back` then `orbit <body>` ✓ indirect                                                                           |
| LANDED → ORBITING (`TAKE_OFF`)                                 | `takeoff` / `take off` ✓                                                                                        |
| LANDED mine (stay)                                             | `mine <element>` ✓; cycles via `wait` ✓                                                                         |
| HUB plot/clear/save route (stay)                               | `select <system>`, `deselect`/`undo`, `clear route`, `save route` ✓                                             |
| HUB load saved course (stay)                                   | `load route` ✓ (fixed, §4); also auto-loads on arrival                                                          |
| HUB scan system (stay)                                         | `scan` ✓                                                                                                        |
| HUB chart a frontier system                                    | `scan` once the ship is there; `scan frontier` only says how to fly there (see §5)                              |
| HUB/WELCOME launch probe, buy probe (stay)                     | `probe <tier> <direction>`, `buy <n> <tier> probes` ✓                                                           |
| any → END_GAME bankruptcy (bills/fees)                         | clock-driven, no command needed ✓                                                                               |
| END_GAME victory → HUB (`CONTINUE_ENDLESS_MODE`)               | `continue endless` ✓ (fixed, §4)                                                                                |
| END_GAME any → WELCOME new sector (`RESET_NEW_RUN`)            | `new run` ✓ (fixed, §4)                                                                                         |
| any → new sector (`RESET_NEW_RUN`)                             | only offered at END_GAME by StarBot (engine allows anywhere; UI also gates it to the end screens) — intentional |

## 4. Gaps found and fixed in this PR

- **G1 — END_GAME was a dead end for chat-only players (critical).** No phrase
  dispatched `CONTINUE_ENDLESS_MODE` or `RESET_NEW_RUN`: `continue` meant the
  pirate toll (blocked here) and `start`/`new game` meant `COMPLETE_INSTALL`
  (blocked outside INSTALL_GATE). The headless autopilot could finish the game
  (playkit intents existed), but a chat-only player who completed the Codex or
  went bankrupt could not leave the screen. **Fix:** whole-line commands
  `continue endless` / `keep playing` / `endless mode` and
  `new run` / `start over`, planned in `copilotPhasePlanner.ts`, refused with
  guidance in the wrong phase/outcome.
- **G2 — `abort` only worked for the scan and the lander.** Signal Jammer,
  Password Haxr, Cargo Snag and the hub activities could be yielded engine-side
  (`MINIGAME_ABORT`/`PIRATE_BREACH`) but StarBot said "Nothing to abort". A
  player ambushed mid-hop who wanted to accept the toll had no direct verb.
  **Fix:** any live minigame can be aborted into its held loss
  (`copilotMinigamePlanner.ts`); `give up` / `abandon run` now parse as abort.
- **G3 — Cargo Snag could not be started from chat.** The concourse tile
  dispatches `START_MINIGAME` but no phrase did. **Fix:** `play cargo snag` /
  `cargo snag` whole-line commands, planned in `copilotFlightPlanner.ts`.
- **G4 — The saved course could not be loaded from chat.** `LOAD_ROUTE_SLOT`
  had a playkit intent but no chat verb (arrival auto-loads, but a cleared or
  edited chart could not be restored mid-system). **Fix:** `load route` /
  `load saved course` (`copilotRoutePlanner.ts`), refused when no slot exists.
- **G5 — No command answered "what state am I in, and what gets me out?"**
  `where` gave a sentence, `status` a card, `help` a phase-hint sample capped
  at four, and `what should i do next` one line that was wrong for held
  minigame results and END_GAME (it told bankruptcy players to use a victory
  screen that no longer answers). **Fix:** new whole-line read `exits`
  (`copilotExits.ts`) — see §6 — plus sub-state-aware next-step text.
- **G6 — Pirate toll priced the wrong system.** `planContinueAfterPirateLoss`
  derived `destinationHasSpaceport` from `currentLocationId`, which during a
  hop is still the _origin_ system; if the hop had finished it could dock (or
  not) at the wrong place. **Fix:** derive it from `activeHop.toNodeId`.
- **G7 — `wait` refused to recharge at the Job Board** although every other
  idle screen allowed it and the engine ticks there identically. **Fix:**
  Job Board joins the recharge phases in `copilotTimePlanner.ts`.

## 5. Remaining gaps (deferred, none strand the player)

| Gap                                                                                                                                                                                                 | Severity  | Why deferred / why it does not strand                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dismiss discovery card (`ACK_DISCOVERY`), retired-probe notice (`DISMISS_PROBE_NOTICE`), expired-contract notices (`DISMISS_EXPIRED_CONTRACT_NOTICE`), financial alerts (`DISMISS_FINANCIAL_ALERT`) | low       | Notices are non-modal overlays; no phase transition depends on them and play continues around them. Playkit intents exist for the autopilot. Follow-up: same whole-line pattern as G1/G3.       |
| `CHART_FRONTIER_EDGE` (scan a non-current frontier system from the map)                                                                                                                             | removed   | By design the ship scans only where it is: the engine refuses a scan of another system, so there is no remote scan to expose. `scan frontier` names the frontier systems and how to fly to one. |
| `TAP_ROUTE_NODE` (map edit-mode taps)                                                                                                                                                               | none      | Semantically covered by `select`/`deselect`/`undo`/`clear route`, which plan the same route states.                                                                                             |
| `TIME_SKIP_CLICK` (⚡ button)                                                                                                                                                                       | none      | Chat uses `wait` (`TICK`), which the planner previews through the same reducer paths (transit arrival, mining cycles, ambush).                                                                  |
| `MINIGAME_SUBMIT` (playing a minigame by chat)                                                                                                                                                      | by design | Playing is the on-screen game; `roll` (d100) + `acknowledge result` is the supported chat-only path out of every minigame, win or lose.                                                         |
| `ADVANCE_MINING`, `TRIGGER_PIRATE_AMBUSH`                                                                                                                                                           | internal  | Engine-internal consequences of `wait`/hop timers; never player-dispatched.                                                                                                                     |
| `START_MINIGAME` for CORE_IGNITION / SOLDIERING_CIRCUIT                                                                                                                                             | none      | No player-facing button exists (debug practice only); not player transitions.                                                                                                                   |
| `COMPLETE_INSTALL` with `existingRun: true` (resume a save at the gate)                                                                                                                             | none      | The UI install button also always passes `existingRun: false`; parity, not a chat-only loss.                                                                                                    |
| `TOGGLE_SYSTEM_MENU`, `TOGGLE_DEBUG_CONSOLE`, `DEBUG_*`                                                                                                                                             | n/a       | UI overlays / developer tools, not game states a player must escape.                                                                                                                            |
| Undock from MARKET/JOB_BOARD skips the Password Haxr gate roll                                                                                                                                      | note      | Engine behavior (`handleUndockToOrbit` gates only from WELCOME); StarBot mirrors the engine. Undocumented quirk, not a coverage hole.                                                           |
| `job board` as a bare phrase                                                                                                                                                                        | low       | Known unsupported phrase (see `docs/starbot/COMMANDS.md`): listing/accepting contracts from the concourse enters the phase as a side effect of `accept contract <n>`.                           |

## 6. The new `exits` command

Whole-line read (Lane A in the `new-starbot-command` skill):
`exits`, `where can i go`, `what are my options`, `options`.
It answers with the current screen and sub-state in one line — e.g. "Minigame:
Signal Jammer, live", "END_GAME: bankruptcy", "orbiting Earth, unscanned",
"in transit Sol → Kepler-186 (30s left)" — then bullet-lists every phrase that
moves the ship out of that state (or settles its sub-state), each with what it
does and where it lands. The list is built from the same guards the planners
use (route plotted + affordable for `warp`, spaceport present for `port`,
scan state for `land`/`scan`, deliverable contract for `complete delivery`,
outcome for END_GAME), and a held minigame result's destination is previewed
through the real reducer (`MINIGAME_ACKNOWLEDGE_RESULT` folded over the state,
never dispatched). Concrete phrases are offered as tappable quick prompts.
`copilotExits.test.ts` asserts at least one exit per phase and pins the
sub-state gating above.

## 7. Regression tests

- `src/lib/copilotExits.test.ts` — per-phase exit coverage, sub-state gating,
  END_GAME/Cargo Snag/load-route/abort planning, pirate-toll destination,
  Job Board recharge, phrase parsing.
- `src/test/starbot/commandReference.ts` rows + regenerated
  `docs/starbot/COMMANDS.md` — every new phrase runs through the real parser
  and session in the scenario where its engine action really fires
  (`endgame_victory`, `saved_route`, `ambush_run` scenarios added).
- `src/lib/copilotIntentCatalog.test.ts` — new intent ids classified
  read-only/mutating; every command kind represented in the catalog.
- Step-0 suite (NLU benchmark + StarBot/parser/session tests) green with no
  benchmark changes: the new whole-line phrases cannot steal another sentence,
  and `give up`/`load route` were proven against the 500+-utterance corpus.
