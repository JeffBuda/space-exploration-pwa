# Requirements

Each row has an ID, one sentence, a status, and a workstream. See `README.md` for the status words. The decision that causes a row is in `DECISIONS.md`.

## GOL: Goals

| ID      | Requirement                                                                                                  | Status  | WS  |
| ------- | ------------------------------------------------------------------------------------------------------------ | ------- | --- |
| GOL-001 | A player must be able to win the game with sb alone, using text input and text output.                       | PLANNED | all |
| GOL-002 | sb must reach every player action of the engine. Each `GameAction` type has an intent or is marked internal. | PLANNED | W6  |
| GOL-003 | sb must work with Dictation, Voice Control, a screen reader, and a keyboard.                                 | PLANNED | W10 |
| GOL-004 | sb must say that it is a scripted helper when the player asks. It must not claim to be an LLM.               | DONE    | -   |
| GOL-005 | sb must feel like an agent: free text input, clarifying questions, explanations, proactive notices.          | PLANNED | W9  |

## ARC: Architecture

| ID      | Requirement                                                                                                                          | Status  | WS    |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------- | ----- |
| ARC-001 | `src/starbot/` must not import the reducer or `createInitialGameState`. Its only write path is `dispatch`.                           | DONE    | W2,W3 |
| ARC-002 | `src/playkit/` and `src/starbot/` must not use `Date`, `performance`, timers, `fetch`, storage, `window`, or React.                  | DONE    | W2,W3 |
| ARC-003 | `src/engine/` must not import `playkit`, `starbot`, hooks, or components.                                                            | DONE    | W2    |
| ARC-004 | An `Interpreter(utterance, TurnContext) -> Interpretation` seam must allow a rules, small-LM, or LLM backend.                        | PLANNED | W9    |
| ARC-005 | The tool schema for an LLM must be generated from the intent registry.                                                               | PLANNED | W6    |
| ARC-006 | The intent registry must be an exhaustive `Record<GameAction['type'], Intent \| 'internal' \| 'missing'>`.                           | DONE    | W3    |
| ARC-007 | `playkit/preview` must run the reducer on a copy and must never change real state.                                                   | PLANNED | W6    |
| ARC-008 | sb output must be a `Turn` object. Renderers must turn a `Turn` into text, speech, or DOM.                                           | PLANNED | W10   |
| ARC-009 | sb must reach storage only through a `SessionStore` interface. Hooks supply the adapter.                                             | PLANNED | W10   |
| ARC-010 | The solver in `endgameSimulation.test.ts` must move to `playkit/autopilot` with explicit memory.                                     | DONE    | WI-04 |
| ARC-011 | `src/engine/` must not import `src/minigames/` or name a game. Only `src/game/gameReducer.ts` joins the engine and the game defs.    | PLANNED | MG:B6 |
| ARC-012 | `src/playkit/` and `src/starbot/` must not import `src/minigames/` or `src/game/`. The catalog and the oracles come in by injection. | PLANNED | MG:B3 |
| ARC-013 | `playkit/preview` must take the reducer as a function argument. It must not import the reducer module.                               | PLANNED | W6    |

## ENG: Engine changes for sb

| ID      | Requirement                                                                                                           | Status  | WS  |
| ------- | --------------------------------------------------------------------------------------------------------------------- | ------- | --- |
| ENG-001 | `GameState` can hold an optional `assist.standoff` flag. Old saves must load with a default.                          | DROPPED | -   |
| ENG-002 | A `SET_ASSIST` action must set the flag, also during an ambush.                                                       | DROPPED | -   |
| ENG-003 | When the flag is on, the ambush meter must not drain. The reducer pre-casts a d100 from seed, lane, and elapsed time. | DROPPED | -   |
| ENG-004 | A `PARLEY {burnEnergy}` action must succeed when `roll <= standoffOdds(state, burnEnergy)`.                           | DROPPED | -   |
| ENG-005 | Parley success must reuse the evaded transition. Parley failure must reuse the breach transition and the toll.        | DROPPED | -   |
| ENG-006 | One `standoffOdds` function must serve the pirate screen and sb. Odds must be calibrated with the simulator.          | DROPPED | -   |
| ENG-007 | The pirate screen must show a "Parley" button only when assist is on.                                                 | DROPPED | -   |
| ENG-008 | `UNDO_ROUTE_EDIT` must restore the earlier route from a bounded history. The history clears when a hop starts.        | DROPPED | -   |
| ENG-009 | `UNDO_TRADE` must reverse the last trade at the same port, including discovery and the trade count.                   | DROPPED | -   |
| ENG-010 | `UNDO_TRADE` must refuse when the trade crossed a milestone or when any other action followed.                        | DROPPED | -   |
| ENG-011 | Undo must be DEFERRED if it needs more than a small, low-risk reducer change.                                         | DROPPED | -   |

ENG-001 to ENG-007 are DROPPED because D-033 replaced the standoff plan. ENG-008 to ENG-011 and DLG-013 are DROPPED because D-046 dropped undo.

## TIK: Tick cadence, save rate, timer accuracy

| ID      | Requirement                                                                                                                | Status   | WS  |
| ------- | -------------------------------------------------------------------------------------------------------------------------- | -------- | --- |
| TIK-001 | A pure engine function `tickCadenceMs(state)` must return the wanted tick interval for a state.                            | DONE     | W0  |
| TIK-002 | The interval must be 1000 ms when idle or in a pirate ambush, and 250 ms in timed phases.                                  | DONE     | W0  |
| TIK-003 | The tick hook must use timers, not `requestAnimationFrame`. It must stop while the page is hidden.                         | DONE     | W0  |
| TIK-004 | On resume, a hidden gap of 60 s or less must be applied as one tick. A longer gap must be left to offline progression.     | DONE     | W0  |
| TIK-005 | The save must not run inside a `setState` updater. A `TICK` change must save at most once each 2 s.                        | DONE     | W0  |
| TIK-006 | A discrete action (not `TICK`, not `TIME_SKIP_CLICK`) must save right after it commits.                                    | DONE     | W0  |
| TIK-007 | The game must save on `pagehide` and when the page becomes hidden. Listeners must register once, not on each state change. | DONE     | W0  |
| TIK-008 | Splitting a `TICK` into smaller ticks inside one phase must give the same state, within 1e-6.                              | DONE     | W0  |
| TIK-009 | A timer with 1e-6 s or less left must count as ended.                                                                      | DONE     | W0  |
| TIK-010 | Probe legs must follow TIK-009. IndexedDB connections must be reused.                                                      | DEFERRED | -   |

## CLK: Cadence clicker cleanup

| ID      | Requirement                                                                                         | Status   | WS  |
| ------- | --------------------------------------------------------------------------------------------------- | -------- | --- |
| CLK-001 | The combo rules (decay window, tier cap, skip size) must live in one pure engine module.            | DONE     | W1  |
| CLK-002 | Each constant must have one source. `CLICKER_DECAY_MS` must not exist twice.                        | DONE     | W1  |
| CLK-003 | The reducers must clamp an incoming `comboTier` to a whole number from 0 to the cap.                | DONE     | W1  |
| CLK-004 | `CadenceClickerButton` must hold no formula and no rule constant. It must render and forward taps.  | DONE     | W1  |
| CLK-005 | The combo module must have unit and property tests. The solver must still reach victory.            | DONE     | W1  |
| CLK-006 | Tap timing can move into the reducer with timestamps in the payload. It needs the owner's approval. | DEFERRED | -   |

## INT: Intents

| ID      | Requirement                                                                                                   | Status  | WS  |
| ------- | ------------------------------------------------------------------------------------------------------------- | ------- | --- |
| INT-001 | Every intent must declare a risk class: `read`, `navigate`, `spend`, or `risky`.                              | DONE    | W3  |
| INT-002 | Every intent must declare example phrases. Each example must parse back to its own intent (tested).           | DONE    | W3  |
| INT-003 | `legalIntents(state)` must list what the player can do now. It must never return an empty list.               | PLANNED | W6  |
| INT-004 | sb must have an intent for each action that the ledger marks `missing`.                                       | PLANNED | W6  |
| INT-005 | Read intents must run with no confirm. `spend` and `risky` intents must confirm. Reads must not change state. | PLANNED | W4  |
| INT-006 | Dead-end phases (for example `PIRATE_LOSS`, a running minigame, `INSTALL_GATE`) must have a way out.          | PLANNED | W4  |

## DLG: Dialogue

| ID      | Requirement                                                                                            | Status  | WS  |
| ------- | ------------------------------------------------------------------------------------------------------ | ------- | --- |
| DLG-001 | A `Turn` must have `narration`, `glance`, `choices`, `facts`, and optional `interrupt` and `effects`.  | PLANNED | W10 |
| DLG-002 | A numbered choice must bind to an intent and the state sequence it was shown for.                      | PLANNED | W10 |
| DLG-003 | sb must test a choice again before it runs. If the choice changed, sb must say so and must not run it. | PLANNED | W10 |
| DLG-004 | Glance modes must be `off`, `delta`, `full`, with the D-009 default.                                   | PLANNED | W10 |
| DLG-005 | sb must write a welcome-back briefing with a pure `buildBriefing(before, resolution)`.                 | PLANNED | W4  |
| DLG-006 | Reserved commands (D-025) must work in every state and must be handled before any other parsing.       | PLANNED | W9  |
| DLG-007 | Lists must show 3 to 5 items, sorted by pay per energy, with `more` and `filter`.                      | PLANNED | W10 |
| DLG-008 | `map` must return adjacency with distance and energy cost, nearest port, and cheapest path.            | PLANNED | W6  |
| DLG-009 | A fuzzy or ambiguous match must confirm. A pronoun such as "it" or "again" must be echoed back.        | PLANNED | W9  |
| DLG-010 | The persona must be terse. A copy check must ban generic assistant phrases and emoji.                  | PLANNED | W10 |
| DLG-011 | sb must not print the 14-line help wall. It must give a specific hint for the current state.           | PLANNED | W4  |
| DLG-012 | The first sb message must offer accessibility mode (D-015).                                            | PLANNED | W10 |
| DLG-013 | An `undo` intent must run `UNDO_ROUTE_EDIT` or `UNDO_TRADE` and name what it undid.                    | DROPPED | -   |

## SPK: Speech-safe text

| ID      | Requirement                                                                                      | Status  | WS  |
| ------- | ------------------------------------------------------------------------------------------------ | ------- | --- |
| SPK-001 | Text for the live region must be a `SpokenText`, made only by the sanitizer.                     | DONE    | W3  |
| SPK-002 | The sanitizer must say words for `EN`, `CR`, `LY`, and symbols. It must remove markdown and ids. | DONE    | W3  |
| SPK-003 | A property test must prove that no output has markdown, `sys-004` ids, or bare abbreviations.    | DONE    | W3  |
| SPK-004 | Number and locale formatting must not depend on the device. Formatters must fix the locale.      | DONE    | W3  |
| SPK-005 | The matcher must use phonetic keys and ordinals ("the second one").                              | PLANNED | W9  |

## A11: Accessibility rules

| ID      | Requirement                                                                                       | Status  | WS  |
| ------- | ------------------------------------------------------------------------------------------------- | ------- | --- |
| A11-001 | Existing screens must have no visible change (D-008).                                             | PLANNED | all |
| A11-002 | Each new sb control must have an accessible name that says what it does, not "1".                 | PLANNED | W10 |
| A11-003 | New sb UI must not use colour alone to show status.                                               | PLANNED | W10 |
| A11-004 | Accessibility mode must change only sb behavior. It must not change game state.                   | PLANNED | W10 |
| A11-005 | Only the `Announcer` can create `aria-live`, `role=log`, `role=status`, or `role=alert` regions.  | PLANNED | W10 |
| A11-006 | The `Announcer` must de-duplicate, rank by priority, never stream, and never announce countdowns. | PLANNED | W10 |

## AUT: Autopilot

| ID      | Requirement                                                                                                    | Status  | WS  |
| ------- | -------------------------------------------------------------------------------------------------------------- | ------- | --- |
| AUT-001 | Autopilot must not accept contracts, make large trades, use pirate lanes, or land on unsafe bodies by default. | PLANNED | W8  |
| AUT-002 | Autopilot must have an explicit energy budget and credit budget.                                               | PLANNED | W8  |
| AUT-003 | sb must show that autopilot is on. `stop` must always work first.                                              | PLANNED | W8  |
| AUT-004 | sb must say that autopilot does not run while the page is closed.                                              | PLANNED | W8  |

## SES: Session store

| ID      | Requirement                                                                                             | Status  | WS  |
| ------- | ------------------------------------------------------------------------------------------------------- | ------- | --- |
| SES-001 | The session store must be a separate IndexedDB database with its own version.                           | PLANNED | W10 |
| SES-002 | Records must use the run seed as a key. A new run must not inherit an old transcript.                   | PLANNED | W10 |
| SES-003 | The store must keep at most 50 turns. A pending proposal must expire after a reload.                    | PLANNED | W10 |
| SES-004 | Wiping the session store must leave `GameState` identical. The save export must have no session fields. | PLANNED | W10 |
| SES-005 | A dependency rule must stop `starbot` from importing `lib/persistence`.                                 | DONE    | W2  |

## MGM: Minigames in sb

| ID      | Requirement                                                                                                                         | Status  | WS    |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------- | ----- |
| MGM-001 | sb must let a player finish every minigame with no real-time input. The `assist` and `abort` intents must be legal on frame one.    | PLANNED | W6    |
| MGM-002 | `MINIGAME_SUBMIT` must be `internal` in the intent ledger. A game must submit by itself when it finishes.                           | DONE    | W3    |
| MGM-003 | The `mg` intents must come from the `ParamSpec` list of each game. A new game must need no `starbot` edit.                          | PLANNED | MG:E1 |
| MGM-004 | `mg` intents must be legal only after `debug on`. They must not appear in menus, hints, or `legalIntents`. `debug on` is not saved. | PLANNED | MG:E1 |
| MGM-005 | `mg` replies must be `SpokenText`. A list must show 3 to 5 items with `more`. A number must come with its unit and range.           | PLANNED | MG:E1 |
| MGM-006 | `mg <game> export` must return a `Turn` effect with a button. The file must be built before the tap and shared in the tap.          | PLANNED | MG:E1 |
| MGM-007 | The ledger must classify each minigame action and each `DEBUG_*` action. A `DEBUG_*` action stays `internal` until E1 replaces it.  | DONE    | W3    |
| MGM-008 | Playthrough suite e and the toggle test must run once for each registered minigame.                                                 | PLANNED | W11   |

## TST: Tests

| ID      | Requirement                                                                                                   | Status  | WS  |
| ------- | ------------------------------------------------------------------------------------------------------------- | ------- | --- |
| TST-001 | Each workstream must add unit tests. Pure functions must also have property tests.                            | PLANNED | all |
| TST-002 | Contract tests must cover the intent ledger, example round-trips, dead ends, fog honesty, and speech hygiene. | ACTIVE  | W3  |
| TST-003 | Playthrough suites a to g (see `TESTING.md`) must run in the Engine test job and reach victory.               | PLANNED | W11 |
| TST-004 | A toggle test must switch accessibility mode at every game phase and prove that game state is unchanged.      | PLANNED | W11 |
| TST-005 | New and changed lines must have at least 85% coverage. `playkit` and `starbot` need 90% lines, 85% branches.  | DONE    | W2  |
| TST-006 | A determinism matrix must run the playthroughs under two `TZ` and `LANG` pairs.                               | PLANNED | W11 |

## GRD and PRC

| ID      | Requirement                                                                                    | Status   | WS  |
| ------- | ---------------------------------------------------------------------------------------------- | -------- | --- |
| GRD-001 | The Tier 1 guards in `GUARDS.md` must be active before any StarBot feature code.               | DONE     | W2  |
| GRD-002 | The Tier 2 guards must be active with the Phase 0 skeleton.                                    | ACTIVE   | W3  |
| GRD-003 | The comment policy in `GUARDS.md` must apply to new code.                                      | DONE     | W2  |
| PRC-001 | Each PR must pass the CLAUDE.md checklist and run `pr-audit-handoff`. Each PR must be a Draft. | ACTIVE   | all |
| PRC-002 | Each workstream must have a handoff prompt in `HANDOFF.md` that stands alone.                  | ACTIVE   | all |
| PRC-003 | No agent can merge a PR without the owner saying so.                                           | ACTIVE   | all |
| LM-001  | A small LM must load lazily, have its own size cap, and sit behind the `Interpreter` seam.     | DEFERRED | W12 |
