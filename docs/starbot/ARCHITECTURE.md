# Architecture

This file describes the target design. `PLAN.md` says which parts exist. The decisions behind it are in `DECISIONS.md`.

## Layers

Imports go one way: from a layer to the layers below it.

```mermaid
flowchart BT
  types[types] --> constants[constants]
  constants --> engine[src/engine]
  engine --> playkit[src/playkit]
  playkit --> starbot[src/starbot]
  starbot --> hooks[src/hooks]
  engine --> hooks
  hooks --> components[src/components]
  components --> app[src/app and App.tsx]
```

| Layer         | Holds                                                            | Must not                                                                    |
| ------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `src/engine`  | Reducer, rules, universe, offline progression. Pure TypeScript.  | Import playkit, starbot, hooks, components. Use `Date` or `Math.random`.    |
| `src/playkit` | Read models, intents, events, autopilot, preview. No framework.  | Use React, the DOM, time, storage, or network. Write state except preview.  |
| `src/starbot` | Interpreter, dialogue, persona, renderers. No framework.         | Import the reducer or `createInitialGameState`. Use time, storage, network. |
| `src/hooks`   | React bindings, the tick loop, saves, the session-store adapter. | Hold game rules.                                                            |
| `src/lib`     | Shared helpers and constants that do not depend on the engine.   | Import hooks or components.                                                 |

`playkit` and `starbot` do not exist yet. W2 adds the lint and import rules for them. W3 adds the folders.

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

- `playkit/observe`: `observe(state)` returns a plain read model: where the ship is, what is legal, what is known. It never leaks unrevealed universe data (fog of war).
- `playkit/intents`: the intent registry. Each intent has a name, a risk class, example phrases, a speech template, `legal(state)`, and `plan(state, args) -> GameAction[]`.
- `playkit/events`: `deriveEvents(before, after)` returns facts such as "scan complete" or "contract expiring".
- `playkit/autopilot`: the solver moved out of the test file. It keeps explicit memory and takes budgets.
- `playkit/preview`: runs a planned action list on a copy and reports whether state changed.
- `starbot/interpreter`: `Interpreter(utterance, TurnContext) -> Interpretation`. The first backend is rules.
- `starbot/dialogue`: builds a `Turn`: narration, glance, numbered choices, interrupt.
- `starbot/persona`: fixed wording rules. Terse. No generic assistant phrases.
- `starbot/render`: turns a `Turn` into plain text, `SpokenText`, or DOM props.

## Turn and choices

A `Turn` has `narration`, `glance`, `choices`, an optional `interrupt`, and `facts`. A choice holds an intent, its arguments, and the state sequence number it was built for. Before a choice runs, sb runs `preview` again. If the result differs, sb says "that changed" and builds a new menu (DLG-003).

Risk classes: `read` runs at once. `navigate` runs after a short echo. `spend` and `risky` ask for a confirm. A fuzzy match always asks for a confirm.

## Pirate standoff assist

- `GameState.assist?.standoff` is a saved rule flag. A default fills it for old saves.
- When the flag is on and an ambush starts, the reducer freezes the meter. It casts one d100 from the seed, the lane, and the elapsed time. The roll is hidden until the player parleys.
- `PARLEY {burnEnergy}` succeeds when `roll <= standoffOdds(state, burnEnergy)`. Success runs the same transition as a full meter (evaded). Failure runs the same transition as a breach (loss and toll).
- `standoffOdds` is one pure function. The pirate screen and sb both call it.
- `SET_ASSIST` also works during an ambush. It freezes the meter where it is. It cannot re-roll, because the roll comes from the ambush start.
- The odds are tuned with the simulator so that parley is neither always right nor always wrong.

## Undo

- `UNDO_ROUTE_EDIT` restores the previous `activeRoute` from a bounded history (20 entries). A hop start clears the history.
- `UNDO_TRADE` reverses only the last trade. It works only at the same port and only if no other action came after it. Prices are static per system (`src/lib/market.ts`), so the inverse is exact.
- A buy adds a codex discovery and raises `tradesCompletedCount`. The trade journal stores the earlier values and restores them. Without this, "buy then undo" would discover elements for free.
- Undo refuses when the trade crossed a milestone or unlocked an achievement.
- New optional fields need defaults for old saves. See `ensureMilestoneDefaults` in `usePersistentGame.ts`.
- If this needs more than a small reducer change, ship route undo only (D-013).

## Session store

- A separate IndexedDB database (for example `starbot_session`) holds the last 50 turns, preferences, and pending proposals. It uses the run seed as a key.
- `starbot` sees only a `SessionStore` interface. A hook supplies the IndexedDB adapter.
- Preferences such as accessibility mode and glance mode live here. Rule flags such as `assist.standoff` live in `GameState`, because replay needs them.
- A dependency rule stops `starbot` from importing `lib/persistence`.

## Tick cadence and saves (W0)

- `tickCadenceMs(state)` is a pure engine function. It returns 250 ms in timed phases (transit, scan in progress, landing, mining), and 1000 ms otherwise, including a pirate ambush (D-035).
- `useCentralizedTick` runs a timer chain with that interval. It measures real elapsed time, so a late timer still gives a correct delta. It stops while the page is hidden.
- On resume, a hidden gap of 60 s or less becomes one tick. A longer gap is left to offline progression, which the visibility handler already runs. This avoids counting the gap twice.
- `createSaveScheduler` saves a `TICK`-only change at most once each 2 s. A discrete action saves at once. `pagehide` and hidden flush the latest state.
- `countDown` in `src/engine/clock.ts` snaps a timer to zero when 1e-6 s or less is left. Tick size then cannot change when a timer ends.
- Tick-size invariance holds inside one phase. It does not hold across a phase change in one tick: the old phase drops the rest of the tick, and the new phase never receives it.

## Arcade minigames

- A minigame is a pure sim in `src/engine/minigames/*.sim.ts`: an enumerated `mode`, integer context, and one fixed 1/60 s step as the transition input (D-032).
- The UI plays the sim with `useMinigameRunner` and logs inputs. It paints from the sim step count and never owns a game timer.
- `MINIGAME_SUBMIT` carries the log. The reducer calls `replay` and applies the outcome (D-031). `replayTo(step)` stops early, to debug a submitted run.
- One rule defines how inputs meet steps (`run.ts`): an input logged at step N is applied by the transition from step N to N+1, and the last input at the same step wins. The UI and the replay both use it.
- `bindMinigame` closes a typed sim behind a type-erased binding. `MINIGAMES` in `registry.ts` lists every binding, and `registry.test.ts` runs the shared contract suite on each (D-033, D-034).
- Entering a minigame burns an attempt per lane. The key `seed::kind::lane::attempt` seeds the config and the assist roll.
- The golden hash in `src/lib/minigameGolden.ts` changes when any verdict changes. Treat that as a review signal.
- The generated diagram is `docs/minigames/TRANSITIONS.md`.

## Cadence clicker (W1)

- A pure module in `src/engine` owns the combo rules: decay window, tier cap, skip size, and the tracker functions.
- The `TIME_SKIP_CLICK` payload stays `{comboTier}`. The reducer clamps it.
- A hook holds the tracker for a button. `CadenceClickerButton` renders it and forwards taps.
- Tap timing stays outside the reducer. Moving it in needs timestamps in the payload and changes the solver (CLK-006).

## Determinism rules

- Engine and `playkit` code must give the same output for the same input on every device.
- Number formatting must fix the locale. Do not call `toLocaleString()` without a locale in `playkit` or `starbot`.
- A seeded random source is the only random source. Use `createScopedRng`.
- A playthrough test must produce the same transcript twice.

## What exists today

- StarBot code: `src/lib/copilot*.ts`, `src/lib/shipCopilotParser.ts`, `src/hooks/useCopilotSession.ts`, `src/components/layout/drawer/ChatTab.tsx`, `ChatBubble.tsx`.
- sb proposes every command except `identity`, `win`, `location`, and `howto`. Read commands such as `status` also ask "Proceed?" today.
- sb cannot run 16 of the 45 `GameAction` types. W3 produces the exact list as the intent ledger.
- The solver is `src/engine/endgameSimulation.test.ts`. It uses module-level memory (`botContractIds`, `lastPick`, caches).
- The welcome-back path is `usePersistentGame` -> `resolveOfflineProgression` -> `WelcomeBackModal`. The modal opens after 60 s away.
