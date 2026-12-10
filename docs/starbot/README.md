# StarBot program

This folder holds the plan, the decisions, and the handoff context for the StarBot program. Any person or AI agent must read it before they change StarBot, `playkit`, or the tick and save code.

Last update: 2026-12-08. Owner: Jeff Buda.

## What the program does

StarBot ("sb") is the Ship Co-Pilot chat. The program makes sb a complete second front end for the game engine. A player must be able to win the game with sb alone, with text or voice. This includes use with a screen reader, Dictation, Voice Control, or a keyboard.

sb is a UI. It does not live in the engine. The engine stays a pure reducer.

## Read in this order

1. `README.md` (this file): rules, ID scheme, glossary.
2. `DECISIONS.md`: what the owner decided, and why. Do not reverse a decision without a new row.
3. `REQUIREMENTS.md`: every requirement with an ID and a status.
4. `ARCHITECTURE.md`: layers, modules, data flow.
5. `PLAN.md`: workstreams, order, PR stack, status.
6. `TESTING.md` and `GUARDS.md`: how we prove the work and block bad code.
7. `HANDOFF.md`: how to start a workstream, and the prompt for each one.
8. `.claude/skills/new-minigame/SKILL.md`: read it before you change minigames, `src/game`, or the minigame port.

## Writing rules for these docs

The docs use a simplified form of ASD-STE100.

- Write one idea in each sentence. Keep procedure sentences to 20 words or fewer. Keep description sentences to 25 words or fewer.
- Use the active voice and the present tense.
- Use "must" for a requirement. Use "can" for a permission. Use "must not" for a ban.
- Use the same word for the same thing. Do not use idioms or slang.
- Give each requirement an ID. Give each decision an ID.
- Do not repeat a fact. Link to the ID instead.

## ID scheme

An ID has the form `AREA-NNN`. The number never changes. A dropped item keeps its ID and gets status DROPPED.

| Area | Meaning                                  |
| ---- | ---------------------------------------- |
| GOL  | Program goals                            |
| ARC  | Architecture and layering                |
| ENG  | Changes to the game engine for sb        |
| TIK  | Tick cadence, save rate, timer accuracy  |
| CLK  | Cadence clicker cleanup                  |
| INT  | Intents (commands) and the intent ledger |
| DLG  | Dialogue, turns, menus, glance, persona  |
| SPK  | Speech-safe text                         |
| A11  | Accessibility rules                      |
| AUT  | Autopilot                                |
| SES  | Session store                            |
| MGM  | Minigames as sb sees them                |
| TST  | Tests                                    |
| GRD  | Guards against low-quality code          |
| PRC  | Process                                  |
| LM   | Optional language model experiment       |

Decision IDs have the form `D-NNN`. A new one is one more than the highest ID on `origin/main` or in your branch's file (`scripts/decisionIds.mjs`), so fetch first. A minigame keeps its own ledger, `docs/starbot/decisions/minigames/<slug>.md`, and numbers its rows `MG-<FULL-SLUG>-NNN` (for example `MG-CARGO-SNAG-001`), so each game counts its own rows. Workstream IDs have the form `W<n>`.

## Status words

- PLANNED: not started.
- ACTIVE: work is in progress.
- DONE: merged to `main`, or merged to its stack base.
- DEFERRED: valid, but moved to a later workstream.
- DROPPED: the owner rejected it.

## Rules for a change

- A PR that finishes a requirement must set its status in `REQUIREMENTS.md` in the same PR.
- A PR that changes a decision must add a new row to `DECISIONS.md`. A minigame's verdict change adds a row to that game's ledger instead. Do not edit an old row except its status.
- A PR that adds a workstream step must update `PLAN.md`.
- A PR that adds a `GameAction` type must add its row to the intent ledger in the same PR (D-047).
- A PR in either program must follow the gates in `PLAN.md`, section "Order with the minigame program".
- Do not add a code comment that repeats a requirement ID unless the code has a non-obvious rule. See `GUARDS.md` for the comment policy.

## Glossary

| Term               | Meaning                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Engine             | `src/engine/`. The pure reducer, all game rules, and the game-blind minigame port.        |
| playkit            | `src/playkit/`. Framework-free helpers that read engine state and list legal actions.     |
| starbot            | `src/starbot/`. Conversation: interpreter, dialogue, persona, renderers.                  |
| Intent             | A named player command, such as `warp` or `sell`. It maps to one or more engine actions.  |
| Turn               | The structured output of sb for one input: narration, glance, choices, facts.             |
| Glance             | A short state summary that sb can add to a Turn.                                          |
| Assist             | A minigame action that is always on offer. A hidden seeded d100 roll decides the run.     |
| Minigame           | An arcade game that the player plays in real time. The reducer judges its input log.      |
| Def                | The `MinigameDef` of one game: sim, params, trigger, outcomes, and assist threshold.      |
| Oracle (minigame)  | The exact `solve` function of a game. It wins every seed. Not the no-oracle test.         |
| Practice run       | A debug-started minigame. It burns no attempt and applies no outcome.                     |
| Tuning             | Debug overrides of the `ParamSpec` values of a game. They are saved in `GameState.debug`. |
| Composition root   | `src/game/gameReducer.ts`. The one file that joins the engine and the game defs.          |
| Session store      | A separate IndexedDB store for sb data. It never holds game state.                        |
| Tick               | A `TICK` action. It moves game time forward by a measured number of seconds.              |
| Clock-gated        | A turn-based game where time is the cost. The game does not need fast input.              |
| Accessibility mode | A sb mode with speech-safe text and numbered choices. Turned on by a sb command only.     |
