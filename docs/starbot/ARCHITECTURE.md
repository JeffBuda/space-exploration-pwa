# Architecture

This file describes the target design. `PLAN.md` says which parts exist. The decisions behind it are in `DECISIONS.md`.

## Layers

Imports go one way: from a layer to the layers below it.

```mermaid
flowchart BT
  types[types] --> constants[constants]
  constants --> engine["src/engine<br/>reducer and minigame port"]
  engine --> core["src/minigames core<br/>game slices and kit"]
  engine --> playkit[src/playkit]
  playkit --> starbot[src/starbot]
  core --> game["src/game<br/>composition root"]
  engine --> game
  game --> hooks[src/hooks]
  starbot --> hooks
  hooks --> components[src/components]
  components --> mgui["src/minigames UI<br/>host and game views"]
  core --> mgui
  mgui --> app[src/app and App.tsx]
```

| Layer                  | Holds                                                                        | Must not                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `src/engine`           | Reducer, rules, universe, offline progression, the game-blind minigame port. | Import `src/minigames`, `src/game`, playkit, starbot, hooks, components. Name a game. Use `Date` or `Math.random`. |
| `src/minigames` (core) | One slice for each game: types, sim, def, oracle. Also `kit/`. Pure code.    | Import React, the DOM, `lib`, the reducer, another game, playkit, or starbot.                                      |
| `src/game`             | The composition root. It builds the reducer from the engine and the defs.    | Import hooks, components, or any UI.                                                                               |
| `src/playkit`          | Read models, intents, events, autopilot, preview. No framework.              | Use React, the DOM, time, storage, or network. Import `src/minigames` or `src/game`. Write state except preview.   |
| `src/starbot`          | Interpreter, dialogue, persona, renderers. No framework.                     | Import the reducer, `createInitialGameState`, `src/minigames`, or `src/game`. Use time, storage, network.          |
| `src/hooks`            | React bindings, the tick loop, saves, the session-store adapter.             | Hold game rules.                                                                                                   |
| `src/minigames` (UI)   | Game views, the generic host, the sandbox, the debug panel, the log export.  | Import another game or the reducer.                                                                                |
| `src/lib`              | Shared helpers and constants that do not depend on the engine.               | Import hooks or components.                                                                                        |

This table is the target design (D-039). Today `src/playkit` holds only `autopilot` (D-030), `src/starbot` does not exist, and `src/minigames` and `src/game` do not exist. W3 adds the StarBot folders. The minigame plan adds the other two in PRs B2 to B6 (`docs/minigames/ARCHITECTURE_REVIEW.md`, section 10). Until then, the minigame code is in `src/engine/minigames/`.

### How playkit and starbot reach minigames

They never import a game. The hook layer builds three things and passes them in:

- `MinigameCatalog`: a read-only list of each registered game, with its name, trigger, `ParamSpec` list, and assist threshold. `observe` reads it.
- Oracles and `balanceReport`: the `solve` function of each game, loaded on demand, and the pure balance check. `playkit/autopilot` and the `mg check` intent call them (D-041).
- `reduce`: the reducer from `src/game`. `playkit/preview` calls it on a copy.

This keeps D-002. Only `preview.ts` runs a reducer, and `starbot` writes only through `dispatch`.

## Data flow for one player turn

```mermaid
sequenceDiagram
  participant P as Player
  participant UI as Chat UI (hook)
  participant SB as starbot
  participant PK as playkit
  participant E as Engine reducer
  P->>UI: text or voice
  UI->>SB: utterance + TurnContext (observation, session)
  SB->>PK: legalIntents(observation)
  SB->>PK: preview(intent) on a copy
  PK->>E: reducer on copy
  E-->>PK: next state
  PK-->>SB: result facts
  SB-->>UI: Turn (narration, glance, choices, effects)
  UI->>E: dispatch(GameAction) after confirm
  UI-->>P: render Turn (text, live region)
```

## Modules

- `playkit/observe`: `observe(state, minigames)` (the games are injected) returns a plain read model: where the ship is, what is legal, what is known. It never leaks unrevealed universe data (fog of war).
- `playkit/intents`: the intent registry. Each intent has a name, a risk class, example phrases, a speech template, `legal(state)`, and `plan(state, args) -> GameAction[]`.
- `playkit/events`: `deriveEvents(before, after)` returns facts such as "scan complete" or "contract expiring".
- `playkit/autopilot`: the solver moved out of the test file. It keeps explicit memory and takes budgets.
- `playkit/preview`: runs a planned action list on a copy and reports whether state changed.
- `starbot/interpreter`: `Interpreter(utterance, TurnContext) -> Interpretation`. The first backend is rules.
- `starbot/dialogue`: builds a `Turn`: narration, glance, numbered choices, interrupt.
- `starbot/persona`: fixed wording rules. Terse. No generic assistant phrases.
- `starbot/render`: turns a `Turn` into plain text, `SpokenText`, or DOM props.

## Turn and choices

A `Turn` has `narration`, `glance`, `choices`, `facts`, and an optional `interrupt` and `effects`. An effect is an action that the player must trigger with a tap, such as a file export. A choice holds an intent, its arguments, and the state sequence number it was built for. Before a choice runs, sb runs `preview` again. If the result differs, sb says "that changed" and builds a new menu (DLG-003).

Risk classes: `read` runs at once. `navigate` runs after a short echo. `spend` and `risky` ask for a confirm. A fuzzy match always asks for a confirm.

## Session store

- A separate IndexedDB database (for example `starbot_session`) holds the last 50 turns, preferences, and pending proposals. It uses the run seed as a key.
- `starbot` sees only a `SessionStore` interface. A hook supplies the IndexedDB adapter.
- Preferences such as accessibility mode and glance mode live here. Rule flags such as `debug.minigameTuning` live in `GameState`, because replay needs them (D-043).
- A dependency rule stops `starbot` from importing `lib/persistence`.

## Tick cadence and saves (W0)

- `tickCadenceMs(state)` is a pure engine function. It returns 250 ms in timed phases (transit, scan in progress, landing, mining), and 1000 ms otherwise, including a pirate ambush (D-035).
- `useCentralizedTick` runs a timer chain with that interval. It measures real elapsed time, so a late timer still gives a correct delta. It stops while the page is hidden.
- On resume, a hidden gap of 60 s or less becomes one tick. A longer gap is left to offline progression, which the visibility handler already runs. This avoids counting the gap twice.
- `createSaveScheduler` saves a `TICK`-only change at most once each 2 s. A discrete action saves at once. `pagehide` and hidden flush the latest state.
- `countDown` in `src/engine/clock.ts` snaps a timer to zero when 1e-6 s or less is left. Tick size then cannot change when a timer ends.
- Tick-size invariance holds inside one phase. It does not hold across a phase change in one tick: the old phase drops the rest of the tick, and the new phase never receives it.

## Arcade minigames

The mechanics are in `docs/minigames/ARCHITECTURE_REVIEW.md`, sections 6.1 to 6.10. This section holds what the StarBot layers need.

### The game model (D-031 to D-034, D-039)

- A minigame is a pure sim: an enumerated `mode`, integer context, and one fixed 1/60 s step as the transition input. It lives in `sim.ts` in the game slice. Until minigame PR B4, it is a `*.sim.ts` file in `src/engine/minigames/`.
- The UI plays the sim with `useMinigameRunner` and logs inputs. It paints from the sim step count and never owns a game timer.
- `MINIGAME_SUBMIT` carries the log. The reducer calls `replay` and applies the outcome. `replayTo(step)` stops early, to debug a submitted run.
- One rule defines how inputs meet steps (`run.ts`): an input logged at step N is applied by the transition from step N to N+1, and the last input at the same step wins. The UI and the replay both use it.
- A game is a `MinigameDef`. `MINIGAME_DEFS` lists every def, and `src/game/gameReducer.ts` builds the reducer from that list. Until PR B4, `bindMinigame` and `MINIGAMES` in `registry.ts` play that part. `registry.test.ts` runs the shared contract suite on each game (D-033, D-034).
- Entering a minigame burns an attempt per lane. The key `seed::kind::lane::attempt` seeds the config and the assist roll. A practice run burns none (D-043).
- The golden hash changes when any verdict changes. Treat that as a review signal. A change needs a new row in `DECISIONS.md` in the same PR (GRD-055).
- The generated diagram is `docs/minigames/TRANSITIONS.md`.

### Phases and triggers (D-040)

- The engine names situations, not games. `LANE_AMBUSH` and `BODY_LANDING` are triggers. The registry maps a trigger and the attempt key to a def. Several games can share a trigger, and the seed picks one.
- One `MINIGAME` phase hosts every game. Until minigame PR C7, the two games still use `PIRATE_ENCOUNTER` and `MINING_PROBE_LANDER`.
- `observe` reports the phase, the game name, and which of `assist` and `abort` are legal. sb does not branch on a game id.

### Assist and abort for the voice player (D-033, MGM-001)

- The assist is always on offer. `MINIGAME_ASSIST` casts a seeded d100 roll, salted with the attempt. The roll stays hidden until the player accepts it. A roll at or above the game threshold wins. The threshold is 50 for both games today.
- sb offers the assist as the intent `assist` and the exit as `abort`. Both are legal on the first frame of every minigame. A voice or screen-reader player never needs real-time input.
- `MINIGAME_SUBMIT` is `internal` in the intent ledger, because speech cannot produce an input log. A game submits by itself when it finishes (D-042).
- Autopilot plays a game with an injected oracle only where AUT-001 allows the encounter.

### Debug intents for balance tuning (D-043 to D-045)

- The commands are `debug on`, `debug off`, and `mg list`, `mg <game> params`, `set`, `reset`, `start`, `check`, `force`, `last`, and `export`. The full table is in the review, section 6.9. The generated `COMMANDS.md` lists the real set (GRD-054).
- The registry builds the intents from each game `ParamSpec` list. A new game adds no `starbot` code.
- Risk classes: `list`, `params`, `last`, `check`, and `export` are `read`. `set`, `reset`, and `start practice` are `navigate`. `start live` and `force` are `risky` and need a confirm (Q-003).
- `debug on` is a session flag in the sb session. It is not in `GameState`, and it ends with the session.
- The write path is `dispatch` of `DEBUG_SET_MINIGAME_PARAM`, `DEBUG_RESET_MINIGAME_PARAMS`, `DEBUG_START_MINIGAME`, or `DEBUG_FORCE_MINIGAME_OUTCOME`. The reducer checks every value against the `ParamSpec`, so sb cannot write a bad number.
- `mg <game> export` returns a `Turn` effect that holds a button. A tap builds and shares the file. iOS allows a share only from a tap, so sb never shares by itself (MGM-006).
- The Debug tab has the same controls and ships first (D-045). The `mg` intents wait for the registry (W6) and the interpreter (W9).

## Cadence clicker (W1)

- A pure module in `src/engine` owns the combo rules: decay window, tier cap, skip size, and the tracker functions.
- The `TIME_SKIP_CLICK` payload stays `{comboTier}`. The reducer clamps it.
- A hook holds the tracker for a button. `CadenceClickerButton` renders it and forwards taps.
- Tap timing stays outside the reducer. Moving it in needs timestamps in the payload and changes the solver (CLK-006).

## Determinism rules

- Engine and `playkit` code must give the same output for the same input on every device.
- Number formatting must fix the locale. Do not call `toLocaleString()` without a locale in `playkit` or `starbot`.
- A seeded random source is the only random source. Use `createScopedRng`.
- A minigame sim uses integers only (D-034). A tuning override is checked, clamped, and copied into the run at entry, so a replay never reads later tuning (D-043).
- A playthrough test must produce the same transcript twice.

## What exists today

- StarBot code: `src/lib/copilot*.ts`, `src/lib/shipCopilotParser.ts`, `src/hooks/useCopilotSession.ts`, `src/components/layout/drawer/ChatTab.tsx`, `ChatBubble.tsx`.
- sb proposes every command except `identity`, `win`, `location`, and `howto`. Read commands such as `status` also ask "Proceed?" today.
- Legacy sb has no path to 26 of the 45 `GameAction` types. The intent ledger classifies each one: an intent, `internal` (never a player command), or `missing` (a player action that needs an intent). `COMMANDS.md` lists them.
- Minigame code is in `src/engine/minigames/`, and its UI is spread over `app`, `components`, `hooks`, and `lib`. The solver `src/playkit/autopilot/solver.ts` imports the registry `MINIGAMES` today. Minigame PR B3 replaces that import with injection (D-041).
- The solver is `src/engine/endgameSimulation.test.ts`. It uses module-level memory (`botContractIds`, `lastPick`, caches).
- The welcome-back path is `usePersistentGame` -> `resolveOfflineProgression` -> `WelcomeBackModal`. The modal opens after 60 s away.
