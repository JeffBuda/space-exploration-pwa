# Minigame Architecture Review: readiness for minigame number three and beyond

|          |                                                                                                                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reviewer | Senior Game Architect (read-only review of `main` at `060bab3`, 2026-12-08)                                                                                                                                                    |
| Scope    | The two merged arcade minigames (Signal Jammer #106/#107, Mining Probe Lander #112) and everything that carries them                                                                                                           |
| Question | Can dozens more real-time arcade minigames be added to this turn-based game with a consistent, safe, AI-friendly path?                                                                                                         |
| Method   | Read all minigame code, tests, lint, CI and docs. Ran a full coverage run, a production build, lint probes and runner probes. See [Appendix A](#appendix-a-evidence).                                                          |
| Revision | 2 (2026-12-08): adds the owner requirements R1 to R5 (separate `src/minigames` tree, playable Storybook games, StarBot tuning commands, per-game log export, model cost plan). One earlier recommendation is reversed: see 6.5 |

## Contents

1. [Executive summary](#1-executive-summary)
2. [Architecture as built](#2-architecture-as-built)
3. [What is already excellent](#3-what-is-already-excellent-keep-it)
4. [Findings](#4-findings)
5. [SOLID and DRY scorecard](#5-solid-and-dry-scorecard)
6. [Target architecture](#6-target-architecture)
7. [Codifying it: lint rules, static checks and fitness tests](#7-codifying-it-lint-rules-static-checks-and-fitness-tests)
8. [Testing, CI/CD and PR integration scorecard](#8-testing-cicd-and-pr-integration-scorecard)
9. [A consistent path for humans and AI agents](#9-a-consistent-path-for-humans-and-ai-agents)
10. [Roadmap: follow-up PRs before game number three](#10-roadmap-follow-up-prs-before-game-number-three)
11. [Decisions the owner needs to make](#11-decisions-the-owner-needs-to-make)
12. [Pattern references](#12-pattern-references)
13. [Appendix A: evidence](#appendix-a-evidence)
14. [Appendix B: touchpoints for one new minigame, today](#appendix-b-touchpoints-for-one-new-minigame-today)

---

## 1. Executive summary

**Verdict: the simulation core is production-grade; everything around it is still copy-and-adapt.**

The team built the hard part correctly. A minigame is a pure integer state machine. The UI plays it in real time and logs inputs. The reducer replays the log and is the only judge. That design is deterministic, testable, headless-playable and cheat-resistant, and it keeps the Engine-First rule intact. One shared contract suite, a cross-engine golden hash, a generated state diagram and a closed-world lint block already protect every sim.

The weak point is the seam between a minigame and the turn-based game. The code says "a new minigame is one binding added here" (`registry.ts`). In reality the second game changed **29 existing production files** and added **15 new ones in 7 directories**. Twenty-six production files mention `PIRATE_ENCOUNTER` or `MINING_PROBE_LANDER`. Five of the hand-maintained phase lists are not checked by the compiler, and one of them silently deletes a player's save. With dozens of games coming, every one of these seams multiplies.

### The six risks that matter most

| #   | Risk                                                                                                                                                                                                                                                         | Evidence                          | Fix                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | --------------------- |
| 1   | **Silent save wipe.** A new phase that is missing from `VALID_PHASES` compiles, passes every test, and makes the app discard the player's whole run on next load.                                                                                            | F-01, `persistence.ts:22,108,322` | PR M0.1               |
| 2   | **Determinism lint has holes.** `window`, `document`, `localStorage` pass lint inside a sim. `Math.sin`, `**` and `while` pass in a binding. Shared helpers and nested folders are unchecked.                                                                | F-02, probe table in Appendix A   | PR M0.2               |
| 3   | **Open/Closed violation at scale.** Phase classification, log text, HUD text, bot logic and outcomes are scattered `if`s and `Set`s keyed by game.                                                                                                           | F-03, F-12, Appendix B            | PR M1.1, M1.2, M1.4   |
| 4   | **The UI half has no contract.** Each game ships a bespoke container, screen, painter, controls hook and dock, spread over seven folders, with duplicated glue and no shared outcome flow.                                                                   | F-06                              | PR M1.5               |
| 5   | **No golden path for people or AI agents.** No scaffold, no how-to, no design-brief template, and the registry comment under-states the work by an order of magnitude.                                                                                       | F-10                              | PR M0.4, M2.2         |
| 6   | **The engine is not closed to game content.** The reducer imports the concrete `MINIGAMES` registry, game names are engine types and phases, and game tuning lives in `engine/constants.ts`. Dozens of games would make the pure engine mostly game content. | F-16, Appendix A.7                | PR M1.0a, M1.0b, M1.1 |

### Direct answers to the questions asked

| Question                                                                                 | Short answer                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How well was SOLID/DRY applied when integrating the two games?                           | Engine half: very well (S, L and D are strong). Integration half: S/O/I weak, with the DRY breaks listed in F-06 and F-12. See [section 5](#5-solid-and-dry-scorecard).                                                                       |
| Can lint rules or static checkers codify the architecture?                               | Yes. Twenty concrete rules, tests and ratchets (G-01 to G-20) in [section 7](#7-codifying-it-lint-rules-static-checks-and-fitness-tests), including four (G-01 to G-04) that close real gaps found by probing the current config.             |
| How do we make later games follow one pattern?                                           | A typed `MinigameDef` v2, a UI `MinigameUi` descriptor plus one `MinigameHost`, a `PHASE_TRAITS` table, a deterministic game-math kit, a generator and a skill. See [sections 6 and 9](#9-a-consistent-path-for-humans-and-ai-agents).        |
| Are the two games fully integrated into tests, lint, CI/CD and PRs at the same standard? | **Engine code: yes** (100% line coverage, mutation scope, contract suite, golden hash). **UI code: mostly.** **Process (PR template, floors, scaffolding, per-game e2e): no.** See [section 8](#8-testing-cicd-and-pr-integration-scorecard). |
| Are follow-up PRs needed before game three?                                              | Yes. Five small safety-net PRs (wave M0) and eleven separation and consolidation PRs (wave M1), starting with the move out of the engine. See [section 10](#10-roadmap-follow-up-prs-before-game-number-three).                               |

### Revision 2: five owner requirements

After reading revision 1, the owner added five requirements. They change the target architecture, so they are folded into the sections below and not bolted on at the end.

| #   | Requirement                                                                 | Answer                                                                                                                                                                                                                                                                                                                                            | Where                                |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| R1  | Minigames live in a completely separate folder so the engine stays pure     | **Yes.** A new tree `src/minigames/<game>/`. The engine keeps a small, game-blind port and receives the registry by injection (`createGameReducer`). Nothing under `src/engine/` may import a game, and a PR that adds a game may not touch `src/engine/`. Both rules are machine-checked.                                                        | 6.6, F-16, G-12 to G-15, G-20, M1.0a |
| R2  | Every game fully playable in Storybook; if impossible, one Pages URL a game | **Possible. No blocker found.** One shared `MinigameSandbox` plus a generated `Playable` story per game. Storybook already deploys to Pages, and its `iframe.html?id=...` URL is already unique per game and full screen on a phone. The per-game dist fallback is specified, but not recommended now.                                            | 6.8, F-17, M1.7                      |
| R3  | StarBot debug commands to tune balance on iOS without a redeploy            | **Yes.** Generic `mg` commands driven by a typed `ParamSpec` list on each game, so a new game gets them for free. Overrides live in saved debug state and are snapshotted when a run starts, so replay stays deterministic. The Debug tab gets the same controls first, because StarBot's intent ledger (W3) is not on `main` yet.                | 6.9, F-18, M1.3, M1.8, M1.9          |
| R4  | An "Export Minigame {name} logs" button in the Debug menu                   | **Yes.** One button per registry entry, generated from the registry. It shares a versioned JSON file (params, device, every recent attempt with its input log and verdict) through the iOS share sheet. An export replays on a desktop and can be kept as a regression fixture.                                                                   | 6.10, F-19, M1.8                     |
| R5  | What costs less: several Sonnet runs at extra-high effort, or fewer Opus?   | **Neither as a blanket rule.** At list prices Opus 5.5 costs exactly twice Sonnet 5.5 per token, so Opus wins only if it needs fewer than half the tokens for the same merged PR. Use Sonnet at `medium` or `high` for well-specified work and one Opus run for the few design-sensitive PRs. Extra-high on Sonnet is rarely worth its cost here. | 9.4                                  |

One earlier recommendation is **reversed** because of R1: revision 1 said to keep one `GamePhase` per game. The engine cannot list game phases and also stay game-blind, so section 6.5 now recommends a single `MINIGAME` phase.

No screenshots are included. This is an architecture review of code and tooling, and the project rule is never to commit screenshots. The diagrams are Mermaid so GitHub renders them.

---

## 2. Architecture as built

### 2.1 Layers and files

```mermaid
flowchart TB
  subgraph ENGINE["src/engine (pure, deterministic)"]
    TYPES["minigame.types.ts<br/>leaf types"]
    SIM["*.sim.ts<br/>pure integer state machine"]
    BINDING["*.binding.ts<br/>configFor, solve, onWin, onLose"]
    BIND["bind.ts<br/>bindMinigame: erases C, S, I"]
    REG["registry.ts<br/>MINIGAMES by kind"]
    RUN["run.ts + replay.ts<br/>one input rule, judge"]
    RED["gameStateMachine.minigames.ts<br/>begin, submit, assist"]
  end
  subgraph UI["UI layers"]
    HOOK["useMinigameRunner<br/>fixed step, input log"]
    CONT["app/*Container.tsx<br/>one per game"]
    SCREEN["components/screens + components/lander<br/>one set per game"]
  end
  BOT["playkit/autopilot<br/>uses solve oracle"]
  SIM --> BINDING --> BIND --> REG
  RUN --> BIND
  REG --> RED
  REG --> BOT
  SIM --> HOOK
  RUN --> HOOK
  HOOK --> CONT --> SCREEN
  CONT -- "MINIGAME_SUBMIT log" --> RED
```

### 2.2 One run, end to end

```mermaid
sequenceDiagram
  participant W as World (tick or action)
  participant R as Reducer
  participant C as Container + useMinigameRunner
  participant S as Sim (pure)
  W->>R: TRIGGER_PIRATE_AMBUSH or descent timer ends
  R->>R: beginMinigame: burn attempt, fix key seed::kind::context::n
  R-->>C: gamePhase = minigame phase, minigames.active
  C->>S: init(configFor(key))
  loop every 1/60 s step (rAF, fixed-step accumulator)
    C->>S: step(config, state, input or null)
    C->>C: log input at step N (last write at N wins)
  end
  C->>R: MINIGAME_SUBMIT { steps, events }
  R->>S: replay(configFor(key), normalizeLog(log))
  S-->>R: verdict { won, finalMode, trace }
  R->>R: settle: onWin or onLose, clear active, record lastResult
```

### 2.3 How the games sit in the turn-based phase graph

```mermaid
stateDiagram-v2
  direction LR
  IN_TRANSIT --> PIRATE_ENCOUNTER: ambush (interrupt)
  PIRATE_ENCOUNTER --> IN_TRANSIT: jammed
  PIRATE_ENCOUNTER --> PIRATE_LOSS: failed or abandoned
  PIRATE_LOSS --> IN_TRANSIT: acknowledge toll
  ORBITING_BODY --> LANDING_APPROACH: approach
  LANDING_APPROACH --> MINING_PROBE_LANDER: descent timer ends (gate)
  MINING_PROBE_LANDER --> LANDED_MINING: landed
  MINING_PROBE_LANDER --> ORBITING_BODY: crashed or aborted
```

The two games already show two different **integration archetypes**: an _interrupt_ (pirates can fire in the middle of a transit) and a _gate_ (landing is a mandatory step between two phases). Dozens more games will bring more archetypes (optional _activities_, reward _modifiers_). Today the archetype is not a concept in the code: entry, abort, time policy and failure cost are re-invented per game. See F-07.

### 2.4 Footprint of one game today

| Layer      | Signal Jammer (10 files, 6 dirs)                                               | Mining Probe Lander (15 files, 7 dirs)                                                            |
| ---------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Engine     | `signalJammer.{types,sim,binding}.ts`                                          | `lander.{types,sim,binding}.ts`, `gameStateMachine.lander.ts`                                     |
| App        | `PirateEncounterContainer.tsx`                                                 | `LanderContainer.tsx`                                                                             |
| Components | `screens/{PirateScreen,SignalJammerScreen}.tsx`, `game/SignalOscilloscope.tsx` | `screens/MiningProbeLanderScreen.tsx`, `lander/{Briefing,Canvas,Outcome,Telemetry,Thrusters}.tsx` |
| Hooks      | `useScopePainter.ts`                                                           | `useLanderControls.ts`, `useLanderPainter.ts`                                                     |
| Lib        | `jammerView.ts`, `waveform.ts`                                                 | `landerView.ts`, `landerDraw.ts`                                                                  |

On top of its own files, the Lander PR (#112) edited 29 existing production files (Appendix A.4).

The engine half is a tidy vertical slice (`src/engine/minigames/<game>.*`). The UI half is sliced by _layer_, so an agent or a person working on one game must load and edit files in seven folders. That is the opposite of the "co-locate related components" guidance in `CLAUDE.md`.

---

## 3. What is already excellent (keep it)

These are the load-bearing decisions. The roadmap below must not weaken any of them.

| Strength                                                                                           | Where                                              | Why it matters at scale                                                                                      |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Replay-verified judging: the UI never decides an outcome                                           | `replay.ts`, `handleMinigameSubmit`, D-031         | Keeps "all game logic in the engine" true even for 60 Hz arcade play. An empty or junk log is a loss.        |
| One input-meets-step rule shared by live play and replay                                           | `run.ts`                                           | A run and its replay cannot drift apart.                                                                     |
| Pure integer sims with an exhaustive `switch (mode)` and a declared `transitions` list             | `*.sim.ts`, D-032                                  | Readable by humans and agents; a generated Mermaid diagram stays in sync by test.                            |
| Type erasure through a closure (`bindMinigame`)                                                    | `bind.ts`                                          | Typed `C, S, I` inside each game, one uniform `MinigameBinding` outside, no casts.                           |
| Auto-applied contract suite: oracle always wins, AFK loses, junk is total, replay is deterministic | `src/test/minigameContract.ts`, `registry.test.ts` | Adding a registry entry gives 7 checks per game for free. This is the best idea in the codebase for AI work. |
| Cross-engine golden hash (Node, Chromium, WebKit)                                                  | `minigameGolden.ts`, `determinism.spec.ts`         | Catches float or engine drift the linter cannot.                                                             |
| Closed-world sims: lint block plus dependency-cruiser `minigame-sim-closed`                        | `eslint.config.js`, `.dependency-cruiser.cjs`      | Sims cannot import anything that varies by device. (Gaps in F-02.)                                           |
| Injected `FrameSource`, pure `advanceFixedSteps`, stalled-frame clamp                              | `frameSource.ts`, `fixedStepLoop.ts`               | "Fix your timestep": a slow device gets slower sim time, never a different verdict.                          |
| Always-on assist (seeded d100) plus an oracle for every game                                       | D-033                                              | A built-in accessibility alternative and a way for the headless bot to finish the game.                      |
| Minigame engine files at 100% line coverage; all of `src/engine` inside Stryker scope              | coverage run, `stryker.config.mjs`                 | New sims and bindings are mutation-tested with no extra setup.                                               |

In pattern terms, the sim is **The Elm Architecture / MVU** (`(state, input) -> state`), the log is **Event Sourcing**, the runner is a **Hexagonal adapter** around a **Fix-Your-Timestep** game loop, and the contract suite is a **Template Method** test. See [section 12](#12-pattern-references).

---

## 4. Findings

Severity: **High** can lose player data or let a defect pass every gate. **Medium** will make games 3 to 10 slow, inconsistent or error-prone. **Low** is hardening.

| ID   | Sev    | Finding                                                                                    | Fix PR           |
| ---- | ------ | ------------------------------------------------------------------------------------------ | ---------------- |
| F-01 | High   | A phase missing from `VALID_PHASES` silently wipes saves; `minigames` state is unvalidated | M0.1             |
| F-02 | High   | Determinism lint has five gaps                                                             | M0.2             |
| F-03 | High   | Shotgun surgery: 26 files mention the phases; 5 phase lists are silent                     | M1.1             |
| F-04 | Medium | Input-log limits are global and fail as a silent loss                                      | M0.3             |
| F-05 | Medium | Course profile travels as a string and is re-parsed by regex                               | M1.3             |
| F-06 | Medium | The UI half has no registry, no contract, no shared host, and duplicated glue              | M1.5             |
| F-07 | Medium | Outcomes are free-form `state -> state`; archetypes, clock policy and phase graph implicit | M1.2, M1.4       |
| F-08 | Medium | No sanctioned deterministic game-math kit (PRNG, trig, vectors, collision)                 | M2.1             |
| F-09 | Medium | Test matrix gaps: session tests, UI contract, win-by-play e2e, floors, soak, perf          | M0.5, M1.6, M2.4 |
| F-10 | Medium | No golden path, scaffold, skill or design-brief template                                   | M0.4, M2.2       |
| F-11 | Low    | Runner can double-submit after a re-subscribe; remount-by-`key` is an implicit contract    | M0.3             |
| F-12 | Low    | Game one leaks into generic code; duplicated bot, dock and log branches; stale comment     | M1.2, M1.4       |
| F-13 | Low    | Single 689 KB JS chunk; no lazy loading for game UIs                                       | M2.3             |
| F-14 | Low    | The state log drops the input log, so a lost run cannot be reproduced from a bug report    | M2.5             |
| F-15 | Low    | The "elemental UI only" lint rule does not cover `components/lander/`                      | M0.2             |

### F-01 (High): silent save wipe, and `minigames` is never validated

`src/lib/persistence.ts` keeps a hand-written list:

```ts
const VALID_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  /* ... */ 'MINING_PROBE_LANDER' /* ... */,
];
// ...
if (!VALID_PHASES.includes(state.gamePhase as GamePhase)) return false; // line 322
```

A `readonly GamePhase[]` accepts any subset, so adding a phase to the union does not break the build. `architecture.test.ts` is exhaustive over phases for HUD titles, the feature registry and `App` rendering, but not for persistence. If a developer or agent adds `NEW_GAME_PHASE` and forgets this array:

1. Every unit test passes and the reducer works. (Only an e2e that seeds the new phase through IndexedDB would notice, and only if someone writes one.)
2. A player reloads while in that phase. `toValidPersistedRun` returns `null`.
3. The docstring says what happens next: "the app boots a fresh seeded run". The player loses the whole run.

A second gap in the same function: nothing validates `state.minigames`. `withPirateDefaults` only fills it when it is `undefined`. A persisted `active.kind` that is not a registry key (a renamed or removed game, or an older save) makes `MINIGAMES[active.kind]` `undefined`, and the next `MINIGAME_SUBMIT` throws a `TypeError` inside the reducer.

**Fix (M0.1).**

```ts
// persistence.ts: derive from an exhaustive record, so the compiler owns the list
const PHASE_SET: Readonly<Record<GamePhase, true>> = { INSTALL_GATE: true /* ... */ };
const VALID_PHASES = new Set(Object.keys(PHASE_SET));
// isValidGameState: also require isValidMinigamesState(state.minigames)
//   - active === null || active.kind in MINIGAMES
//   - attempts is a record of non-negative integers
```

Add a fitness test "every `GamePhase` survives `toValidPersistedRun`" next to the existing `GamePhase wiring` block. Record the rule that `MinigameKind` values are **append-only** (like protobuf field numbers): renaming one is a save migration.

### F-02 (High): the determinism lint has five gaps

The cross-engine guarantee is the heart of the design, so the guard must be tight. I linted throwaway files (see Appendix A) and found:

| Probe                                                                  | Expected | Actual                       | Cause                                                                                                             |
| ---------------------------------------------------------------------- | -------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `*.sim.ts` reads `window`, `document`, `localStorage`, `navigator`     | error    | **passes**                   | ESLint flat config **replaces** `no-restricted-globals`; the sim block drops the engine block's list              |
| `*.sim.ts` calls `(1234.5).toLocaleString()`                           | error    | **passes**                   | The `toLocaleString` ban only exists for `playkit` and `starbot`                                                  |
| `*.binding.ts` uses `Math.sin`, `Math.cos`, `x ** 2`, `while`          | error    | **passes** (only `Date` hit) | The block matches `*.sim.ts` only. Bindings run `configFor` and `solve`, which feed replay                        |
| `minigames/physics.ts` (a shared helper) uses `Math.sin`, `Math.exp`   | error    | **passes**                   | Only files named `*.sim.ts` are checked                                                                           |
| `minigames/probekit/other.sim.ts` (nested game folder) uses `Math.sin` | error    | **passes**                   | The glob `src/engine/minigames/*.sim.ts` is one level deep. `minigame-sim-closed` in depcruise has the same limit |

The golden hash catches a trig call in a binding only if a probe key reaches it, and only on two engines. Lint should catch it in seconds.

**Fix (M0.2).** Scope the rules by directory and build the lists from shared constants so a rule can never drop another rule's entries.

```js
// eslint.config.js (sketch)
const ENGINE_GLOBAL_BANS = ['localStorage', 'sessionStorage', 'window', 'document', 'Date', 'setInterval'];
const DEVICE_BANS = [...ENGINE_GLOBAL_BANS, 'performance', 'requestAnimationFrame', 'setTimeout',
                     'Intl', 'crypto', 'navigator', 'fetch'];
const NON_PORTABLE_MATH = ['random', 'sin', 'cos', /* ... */ 'fround'];

// Device independence: every non-test file in the game folders, bindings and kit included.
{ files: ['src/engine/minigames/**/*.ts'], ignores: ['**/*.test.ts'], rules: {
    'no-restricted-globals': ['error', ...DEVICE_BANS.map(banGlobal)],
    'no-restricted-properties': ['error', ...NON_PORTABLE_MATH.map(banMath)],
    'no-restricted-syntax': ['error', POW_OPERATOR, TO_LOCALE_STRING, NO_IN_PLACE_MUTATION],
}},
// Bounded execution: sims and kit only. Oracles in bindings may loop, because the sim they drive terminates.
{ files: ['src/engine/minigames/**/*.sim.ts', 'src/engine/minigames/kit/**/*.ts'], rules: {
    'no-restricted-syntax': ['error', POW_OPERATOR, TO_LOCALE_STRING, NO_IN_PLACE_MUTATION, NO_WHILE],
}},
```

After the move to `src/minigames/` (section 6.6) these globs name that tree instead. Write them as a list naming both trees from the start, so the move needs no rework.

Then **lint the linter**: export these blocks from one module and add a unit test that runs ESLint's `Linter` (with the `typescript-eslint` parser, no type info needed) over fixture snippets and asserts each probe above is flagged. Without that test a future config refactor can silently reopen a hole. Apply the same directory-glob fix to `minigame-sim-closed` in `.dependency-cruiser.cjs` (`[^/]+` becomes `.+`), and extend the allow-list to the new `kit/` folder.

### F-03 (High): shotgun surgery and silent phase lists

Adding the Lander touched 29 existing production files. Today 26 production files mention `PIRATE_ENCOUNTER` or `MINING_PROBE_LANDER`. Appendix B lists the touchpoints. They split into two kinds:

- **Compile-guarded** (adding a phase breaks the build until fixed): `PHASE_CADENCE`, `PHASE_DECIDERS`, `FEATURE_REGISTRY.screens`, `NEXT_STEP`, the `switch` statements in `handleTick` and `handleTimeSkipClick`. Good.
- **Silent** (a missing entry compiles and passes tests): `VALID_PHASES` (F-01), `BODY_PHASES` in `hudStats.ts`, `SURFACE_PHASES` in `objective.ts`, `ROUTE_LOCKED_PHASES` in `copilotRoutePlanner.ts`, `TRAVEL_ARRIVAL_PHASES` and `describePhaseMilestone` in `logDiffMessages.ts`, and the `isLanderRun` check in `logMessages.ts`. `PHASE_LABELS` in `phaseLabels.ts` is typed `Record<string, string>`, so it is also unchecked, though it degrades gracefully to a title-cased id. In total the repo holds eleven hand-written phase-name sets (ten typed by `GamePhase`, one plain string set) plus the `VALID_PHASES` array, each re-stating part of the phase taxonomy.

That is the textbook **Shotgun Surgery** smell and an **Open/Closed** violation. With dozens of games, every omission is a latent bug that only shows up as a wrong HUD, a stuck route editor, a missing log line or a wiped save.

**Fix (M1.1).** One typed table, derived sets everywhere else:

```ts
// engine/phaseTraits.ts
interface PhaseTraits {
  readonly cadence: 'IDLE' | 'TIMED';
  readonly onBody: boolean;          // replaces BODY_PHASES and SURFACE_PHASES
  readonly routeLocked: boolean;     // replaces ROUTE_LOCKED_PHASES
  readonly inTransitFamily: boolean; // replaces TRAVEL_ARRIVAL_PHASES
  readonly minigame: MinigameKind | null; // replaces isLanderRun and per-phase literals
}
export const PHASE_TRAITS = { INSTALL_GATE: {...}, /* every GamePhase */ } as const satisfies Record<GamePhase, PhaseTraits>;
```

`satisfies Record<GamePhase, ...>` makes the compiler enforce completeness. A ratchet (section 7) forbids new `Set<GamePhase>` literals so the table stays the single source.

### F-04 (Medium): input-log limits fail as a silent loss

`MINIGAME.MAX_LOG_EVENTS = 2048` and `MAX_INPUT_VALUES = 4` are global. `normalizeLog` returns the **empty log** if the event list is longer than the cap, and an empty log is a loss. I confirmed this with a probe: a log that ends in the exact winning tuning, but carries 2,100 earlier events, is judged `won = false` while the 5-extra-events control wins. Both existing games log changes only (a slider move replaces any earlier input on the same step, a thruster toggle is one event), so they sit far below the cap. A pointer-aim or twin-stick game that logs per frame reaches 7,200 events in a two-minute run. It would play, win on screen, and lose at the reducer, with no feedback.

**Fix (M0.3).** Make the budget part of the sim contract and fail loudly in the UI, not in the reducer:

```ts
interface MinigameSim<C, S, I> {
  // ...
  readonly inputBudget: { readonly maxEvents: number; readonly arity: number };
}
```

The runner coalesces or drops input beyond the budget and tells the screen. The contract suite adds "the oracle log and a worst-case legal input stream both fit the budget". Decide whether over-budget logs truncate (recommended: keep the first N, judge those) or lose (current).

### F-05 (Medium): stringly-typed course profile

The Lander's difficulty (`Safe` or `Unsafe`, `planet` or `moon`) is encoded into the attempt key and parsed back by regex:

```ts
const PROFILE_TAIL = /\|(Safe|Unsafe)\|(planet|moon)::\d+$/; // lander.binding.ts
export const isLanderContextFor = (context, bodyId) => context.startsWith(`${bodyId}|`); // landerView.ts
```

D-036 documents this on purpose ("`configFor(key)` stays a function of the key alone"). It works, but it is fragile in three ways: any future game with richer parameters (a map id, a loadout, an enemy tier) must invent its own string grammar; `ActiveMinigame.context` is an untyped string; and the engine and UI each derive "safe or unsafe" separately from two different `CelestialBody` types (`enterLander` reads the engine body with `'Safe' | 'Unsafe'`; `renderLander` re-maps the view model's lower-case `'unsafe'` from `lib/game.ts`). It is the _parse, don't validate_ principle in reverse.

**Fix (M1.3).** Store the typed parameters once, at entry:

```ts
type ActiveMinigame =
  | { kind: 'SIGNAL_JAMMER'; key: string; attempt: number; context: string }
  | {
      kind: 'MINING_PROBE_LANDER';
      key: string;
      attempt: number;
      context: string;
      params: LanderProfile;
    };
// configFor(key, params). `lastResult` gains a typed `subject` (the body id) instead of a prefix match.
```

The key stays the seed. Saves written before the change migrate once through the old regex in `saveMigrations.ts`, then the regex is deleted.

### F-06 (Medium): the UI half has no registry, no contract and no shared host

The engine half has `MINIGAMES` and a contract suite. The UI half has neither. Each game wrote its own container (`PirateEncounterContainer`, `LanderContainer`) that re-implements the same glue:

| Repeated concern                                      | Jammer                   | Lander                                      |
| ----------------------------------------------------- | ------------------------ | ------------------------------------------- |
| `useMemo(() => configFor(runKey))`                    | yes                      | yes                                         |
| Remount by `key={active.key}` (implicit contract)     | `renderPirateEncounter`  | `renderLander`                              |
| Inject `FrameSource`; a frozen frame source for tests | story constant           | `WAITING_FRAMES` plus a story constant      |
| Finish policy                                         | auto-submit on finish    | wait for a Continue tap (own state machine) |
| Assist and abort dock                                 | `PirateScreenActionDock` | `MiningProbeLanderActionDock` (same button) |
| Outcome overlay                                       | none (navigates away)    | `LanderOutcome`                             |

Nothing proves a third game provides an assist button, a story, a keyboard path or an outcome flow. Files are spread over `app/`, `components/screens/`, `components/game/`, `components/lander/`, `hooks/`, `lib/` and `stories/`.

**Fix (M1.5).** A UI descriptor registry and one host (details in [section 6](#6-target-architecture)):

```ts
export const MINIGAME_UIS = {
  SIGNAL_JAMMER: jammerUi,
  MINING_PROBE_LANDER: landerUi,
} as const satisfies Record<MinigameKind, MinigameUi<any, any, any>>; // compile-time completeness
```

(The `any` stays inside this one registry file, behind a typed `defineMinigameUi<C, S, I>()` helper, the same existential-type trick `bindMinigame` uses. The repo bans `any` elsewhere.)

### F-07 (Medium): outcomes are unbounded, and the integration archetype is implicit

`onWin` and `onLose` are free `GameState -> GameState` functions. That is flexible, but:

- They can change anything. A third game that grants credits or cargo can bypass economy tuning, and no test sees it.
- The outer phase graph (where a game starts, where win and lose go) is buried inside closures. The StarBot dead-end work (INT-006) and a generated phase diagram cannot read it.
- **Time policy is unspecified.** `handleTick` keeps running solar regen, contract aging and probe aging while a minigame is on screen. A 120-second Lander flight ages every contract by 120 seconds. That may be intended, but it is accidental today and must be a per-archetype decision.
- Entry and abort are bespoke: `handleTriggerPirateAmbush`, `enterLander`, `PIRATE_BREACH`, `ABORT_LANDING`, plus a tick-time re-arm for each game (`handleTick` has one `case` per game).
- **Reload window (by code reading; not exercised in a browser).** `LanderContainer` keeps the finished flight in React state and submits only when the player taps Continue. Until then the reducer has not judged the run, and the persisted state is still "lander entered, attempt burned". A player who crashes, sees "Signal lost" and reloads before tapping Continue gets the same seeded course again with no energy cost. The Jammer auto-submits on finish, so it has no such window. D-033 says "the player cannot reload to reroll"; this is not a reroll of the seed, but it does let a player dodge the failure cost. Decide the finish policy deliberately (decision 6).

| Archetype | Example today           | Entry                      | Abortable            | World clock while playing | Failure cost  |
| --------- | ----------------------- | -------------------------- | -------------------- | ------------------------- | ------------- |
| Interrupt | Signal Jammer           | Engine rule during a phase | Yes (counts as loss) | Decide                    | Toll          |
| Gate      | Mining Probe Lander     | End of a timed phase       | Yes (counts as loss) | Decide                    | Energy        |
| Activity  | (future) optional bonus | Player action              | Free                 | Decide                    | None or small |
| Modifier  | (future) yield booster  | Inside an existing phase   | Free                 | Runs                      | None          |

**Fix (M1.2, M1.4).** Make the archetype data:

```ts
interface MinigameDef<C, S, I, P> {
  // ...existing fields
  readonly archetype: 'INTERRUPT' | 'GATE' | 'ACTIVITY' | 'MODIFIER';
  readonly clock: 'WORLD_RUNS' | 'FROZEN';
  readonly outcomes: { readonly win: Outcome; readonly lose: Outcome };
}
interface Outcome {
  readonly phase: GamePhase;
  readonly effects: readonly Effect[];
}
type Effect =
  // closed vocabulary; a new effect is a reviewed engine change
  | { kind: 'ENERGY'; delta: number }
  | { kind: 'MILESTONE'; key: MilestoneKey }
  | { kind: 'DEFAULT_MINING_ELEMENT' };
```

One `applyOutcome(state, outcome)` in the engine interprets effects and is the single place that enforces economy caps. A generated phase-graph document and the dead-end detector then read `outcomes` directly.

### F-08 (Medium): there is no sanctioned deterministic game-math kit

The determinism block bans `Math.random`, every trig function, `exp`, `log`, `pow`, `hypot` and `fround`, and `minigame-sim-closed` forbids a sim from importing anything except constants and types. That is correct, but it gives game authors nothing in return. A shooter needs a PRNG for spawns, a platformer needs vectors and collision, an orbiting game needs sine. Without a shared kit each game will write its own LCG, its own lookup table and its own AABB test: duplication, plus a new determinism risk in every one.

**Fix (M2.1).** `src/minigames/kit/` (`src/engine/minigames/kit/` until M1.0b), inside the same lint and depcruise perimeter:

| Module       | Contents                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------ |
| `rng32.ts`   | Integer `xorshift32` or `mulberry32` with `Math.imul`. State lives in the sim state, so replay reproduces it |
| `fixed.ts`   | Fixed-point helpers (`mulDiv`, `roundDiv`, `isqrt`), replacing `roundDiv` in `lander.sim.ts`                 |
| `trig.ts`    | Integer sine and cosine lookup table, built at module load from integers only                                |
| `vec.ts`     | Integer 2D vectors                                                                                           |
| `collide.ts` | AABB, circle and segment tests on integers                                                                   |

The first reuse already exists: the Lander's private `roundDiv` belongs in `fixed.ts`.

### F-09 (Medium): test matrix gaps

Verified by coverage run and file search (details in [section 8](#8-testing-cicd-and-pr-integration-scorecard)):

- `gameStateMachine.minigames.test.ts` (burn an attempt, forged log, inert second submit, assist) exercises **only Signal Jammer**. The generic reducer behaviour should run over `Object.values(MINIGAMES)`, as the binding contract already does.
- No test checks that each `MinigameKind` has a UI, a story, a docs entry and an e2e journey.
- The Lander has no real-browser **win by play** journey (crash, assist and abort are covered; the Jammer win is). The runner-to-reducer path for a win with continuous input is only tested in jsdom with fake frames.
- No coverage floor protects the minigame folders (only `playkit` and `starbot` have one), although they are at 100% today. `LanderThrusters.tsx` is 66.7% and `landerDraw.ts` is 57% branch coverage.
- Solvability is checked on 60 keys (contract) and 40 keys (golden). A generator that fails once in 10,000 keys would ship. There is no replay-cost budget, even though D-038 notes solve time fell from about 26 ms to 6 ms; a heavier game can freeze the reducer.
- The cross-engine matrix is V8 and JavaScriptCore. SpiderMonkey is not covered.
- The contract suite is not itself tested: nothing proves it fails for a bad sim.

### F-10 (Medium): no golden path

`registry.ts` says "A new minigame is one binding added here." Appendix B shows that is true only for the _engine's_ `MINIGAMES` map. There is no `docs/minigames/README.md`, no checklist, no design-brief template, no scaffold and no agent skill (`.claude/skills` has only `pr-audit-handoff` and `repo-inventory`). The PR template has no minigame section. `CLAUDE.md` mentions minigames in one tree line. The husky pre-commit hook runs only a secret scan, so the full checklist is left to agent discipline until CI.

### F-11 (Low): runner hardening

- **Double submit.** `useMinigameRunner` keeps `finished` as a local variable inside the effect. If the effect re-subscribes after the run ended (for example a caller passes a new `frames` object), `finished` resets and `onFinish` fires again. I reproduced this: after a finished run and a re-subscribe, `onFinish` had been called twice. The reducer ignores the second submit, so no corruption today, but "once" is a contract the hook should own. Store `finished` in a ref.
- **Remount contract.** The hook relies on the parent remounting it with `key={active.key}` for a new attempt (React's "preserving and resetting state" rule). A new container that forgets `key` plays attempt 2 on attempt 1's state. A `runKey` option that resets the run inside the hook removes the trap.

### F-12 (Low): game one leaks into generic code, and small DRY breaks

- `failActiveMinigame` defaults `kind` to `'SIGNAL_JAMMER'`. `beginMinigame` defaults `context` to a _lane_. `handleTick` re-arms with `beginMinigame(next, 'SIGNAL_JAMMER')`.
- `decideJammer` and `decideLander` in `playkit/autopilot/solver.ts` share one body (fetch the active run, submit its oracle log). They differ only in the fallback action when no run is active and in a log string.
- `describeJamResult` and `describeD100Roll` in `logMessages.ts` branch with `if (isLanderRun(entry))`. A third game adds a third branch to each.
- The two action docks render the same "Roll d100 instead" button.
- The same `{ subscribe: () => noop }` frame source is defined three times (`WAITING_FRAMES` in `LanderContainer`, `FROZEN_FRAMES` in both stories).
- The comment on `PirateScreenActionDockProps` still says the shell dispatches `ACCEPT_D100_ROLL`; the action is `MINIGAME_ASSIST`.

### F-13 (Low): bundle headroom

`npm run check:bundle` passes at **217.0 KB / 350 KB** gzipped JS (688.9 KB raw), one chunk, with a build warning about chunks over 500 KB. Two games fit comfortably. Dozens of games with canvases, sprites or audio will not. The sims must stay eager (the reducer replays them), but the game UIs can be lazy `import()` chunks behind the `MINIGAME_UIS` registry, which the PWA precache still captures for offline play.

### F-14 (Low): a lost run cannot be reproduced from a bug report

`stateLogger.summarizeAction` stores a submit as `{ kind, events: count, steps }`. The test comment in `stateLogReplay.test.ts` says it directly: a log containing one "cannot be replayed". The engine is reproducible from the seed, but the one input that decides a minigame is dropped. Keep the last few submitted logs, run-length encoded (a few KB), in a small separate ring that the diagnostic bundle includes. `replayTo(step)` already exists to debug them.

### F-15 (Low): elemental-UI lint scope

`no-raw-html-controls-in-screens` checks `src/components/screens/` and `src/components/game/` only. `src/components/lander/` is outside it. It is compliant today (`LanderThrusters` uses `ActionButton`), but a new `components/<game>/` folder is not guarded, although `CLAUDE.md` says elemental composition is mandatory for all game components. Scope the rule to `src/components/**` minus `elements/` and `ui/`.

### F-16 (High): the engine is not closed to game content

R1 asks for the engine to stay pure. Today it is pure in the sense that matters for code (no React, no `Date`, no `Math.random`), but it is **not game-blind**:

- `gameStateMachine.minigames.ts:7` imports the concrete `MINIGAMES` registry. `gameStateMachine.lander.ts` imports `landerContext` from `lander.binding`. `gameStateMachine.types.ts` and `stateLogger.ts` import types and `normalizeLog` from the game folder. That is four non-test engine files that depend on game content.
- `GamePhase` lists `PIRATE_ENCOUNTER` and `MINING_PROBE_LANDER`, and `MinigameKind` is a closed union of game names. Adding a game is an engine edit by construction.
- `src/engine/constants.ts` holds game tuning: `SIGNAL_JAMMER` (line 51), `MINIGAME` (62) and `LANDER` (73).
- Outside the engine, `playkit/autopilot/solver.ts` imports the registry, `lib/universe.ts` re-exports `MINIGAMES`, `jammerConfigFor` and `landerContext` for e2e, and the containers import sims and bindings directly.
- `src/engine/minigames/` is already 17 files: about 1,000 source lines and 590 test lines for two games. With dozens of games it becomes most of the layer that `CLAUDE.md` calls the pure engine. Tooling scoped to `src/engine/**` then scales with game count: the weekly Stryker workflow runs one job per engine file, the determinism lint, the coverage run and the dependency rules all grow with it.
- Nothing prevents game N from importing the reducer, another game or a UI helper. Purity rests on convention.

**Fix:** a separate `src/minigames/` tree, a small engine port, and registry injection (section 6.6). PRs M1.0a and M1.0b.

### F-17 (Medium): no game can be played in isolation

Both minigame story files freeze the clock (`FROZEN_FRAMES`, the "Live run (frozen clock)" stories) so snapshots are reproducible, which means no story is a playable game. The only way to play is to boot the whole app, seed IndexedDB (`seedGameRun`) and reach the phase. There is no panel for parameters, seeds or verdicts.

The pieces for a playable story already exist: `FrameSource` is injectable, `PirateEncounterContainer` takes `runKey`, `dispatch` and `frames`, `.storybook/main.ts` already removes the PWA plugin, and the stories already use `layout: 'fullscreen'` and the iPhone 14 viewport. Storybook is deployed to `/storybook/` by `deploy-pages.yml` on every push to `main`, and `manual-deploy-pages.yml` builds the app and Storybook for any ref. The gap is a shared sandbox harness and a story that uses the real clock.

### F-18 (Medium): balance is hard-coded, so tuning needs a redeploy

Difficulty numbers are constants in `engine/constants.ts` and inside each `configFor`. A game declares no typed list of tunable parameters. The only debug actions are `DEBUG_SET_CREDITS` and `DEBUG_SET_ENERGY`, and `DebugTab` has three controls (the WIP toggle, credits, energy). The current ship co-pilot (`src/lib/copilot*.ts`, `shipCopilotParser.ts`) has no debug namespace, and the new `playkit` and `starbot` layers are not on `main` (`docs/starbot/PLAN.md`, W3 onward).

On an iPhone, one balance iteration therefore costs a build, a Pages deploy and a service-worker update. The PWA uses `registerType: 'prompt'`, so the new build waits until the tester taps Reload.

### F-19 (Medium): there is no per-game log export (extends F-14)

The Log tab has one generic "Copy Logs" button (`copyTextSyncSafe`) for the action log. A submitted minigame run is reduced to counts by `stateLogger`, so even that copy cannot reproduce a run. There is no file export, no share-sheet path, no per-game scope and no minigame section in the Debug tab. A tester who loses a run on an iPhone cannot give the developer the inputs.

---

## 5. SOLID and DRY scorecard

| Principle                 | Engine half                                                                                                                                       | Integration and UI half                                                                                                                              | Grade |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| **S**ingle Responsibility | Sims do one thing. `replay`, `run`, `bind` are small and focused.                                                                                 | A binding mixes config generation, oracle pilot and outcome policy (`lander.binding.ts` is 223 lines). Containers mix runner glue and submit policy. | B     |
| **O**pen/Closed           | Adding a game to `MINIGAMES` needs no change to the reducer's judge path.                                                                         | Phase sets, log text, HUD, bot and tick handling are edited per game (F-03, F-12).                                                                   | D     |
| **L**iskov Substitution   | Every binding must pass the same contract suite. This is Liskov enforced by tests.                                                                | UI components are not substitutable: no common interface (F-06).                                                                                     | B     |
| **I**nterface Segregation | `MinigameSim` is small and sharp.                                                                                                                 | `MinigameBinding` serves the reducer (`judge`, outcomes), the bot (`solve`) and docs (`transitions`) in one object, and ships the oracle to players. | C     |
| **D**ependency Inversion  | `FrameSource` and `advanceFixedSteps` are injected; sims depend on nothing. **But the reducer imports the concrete `MINIGAMES` registry (F-16).** | Containers import concrete `configFor` and sims. The e2e clock monkey-patches `requestAnimationFrame` instead of injecting a `FrameSource`.          | C     |
| **DRY**                   | One run rule, one replay, one contract suite, one generated diagram.                                                                              | The duplications in F-06 and F-12; 11 hand-kept phase sets; per-game `describe*` branches.                                                           | C     |

---

## 6. Target architecture

Design goals:

1. Adding a minigame is a small, mostly generated, compiler-checked change that cannot touch unrelated game rules.
2. A game is a folder. The engine does not know it exists. Deleting the folder and two registry lines removes it (R1).
3. Every game is playable alone, tunable at run time and exportable for bug reports, by construction and not by effort (R2 to R4).

```mermaid
flowchart TB
  APP["src/app: composition root<br/>gameReducer = createGameReducer({ minigames: MINIGAME_DEFS })"]
  subgraph ENG["src/engine: pure, knows no game"]
    PORT["engine/minigames: the port<br/>MinigameDef, ParamSpec, Effect, run, replay, judge"]
    RED["createGameReducer(env)<br/>generic MINIGAME handlers, applyOutcome"]
  end
  subgraph MG["src/minigames: content, one slice per game"]
    KIT["kit<br/>rng32, fixed, trig, vec, collide, balanceReport"]
    SLICE["GAME: types, sim, def, oracle"]
    DEFS["index.ts<br/>MINIGAME_DEFS"]
    GUI["GAME/ui<br/>View, controls, painter"]
    UIR["ui.index.ts<br/>MINIGAME_UIS, lazy"]
    HOST["host<br/>MinigameHost, Sandbox, DebugPanel, export"]
  end
  APP -->|imports| DEFS
  APP -->|imports| RED
  RED --> PORT
  DEFS --> SLICE
  SLICE --> KIT
  SLICE --> PORT
  GUI --> SLICE
  UIR --> GUI
  HOST --> UIR
  HOST --> DEFS
```

Arrows mean "imports". Nothing in `src/engine` points at `src/minigames`. Only the composition root (`src/app`) knows both.

### 6.1 `MinigameDef` v2 (the port, owned by the engine)

```ts
// src/engine/minigames/port.ts. Imports nothing from src/minigames.
export type MinigameId = string & { readonly __brand: 'MinigameId' };

export interface ParamSpec {
  readonly id: string; // 'gravity'
  readonly label: string; // shown in the Debug tab and in chat
  readonly unit: string; // 'mm/s2'
  readonly min: number; // integers only: the sims are integer machines
  readonly max: number;
  readonly step: number;
  readonly default: number;
  readonly effect: string; // one sentence: what a higher value does to the player
}

export interface MinigameDef<C, S extends SimState, I> {
  readonly id: MinigameId;
  readonly name: string; // HUD, logs, "Export Minigame {name} logs"
  readonly simRevision: number; // bump when verdicts can change; stamped into every export
  readonly trigger: MinigameTrigger; // a situation the engine names, never a game (6.7)
  readonly archetype: 'INTERRUPT' | 'GATE' | 'ACTIVITY' | 'MODIFIER';
  readonly clock: 'WORLD_RUNS' | 'FROZEN'; // explicit time policy
  readonly params: readonly ParamSpec[];
  readonly sim: MinigameSim<C, S, I>; // adds inputBudget and optional invariants
  readonly configFor: (key: string, params: Params) => C;
  readonly assistThreshold: number;
  readonly outcomes: { readonly win: readonly Effect[]; readonly lose: readonly Effect[] };
}
```

`Effect` is a **closed vocabulary owned by the engine** (`ENERGY`, `CREDITS`, `RETURN_TO`, `LOG`, and a few more). A game declares what a win or a loss does as data, so it cannot write arbitrary state and the engine applies it with one tested function. Interface Segregation still applies: the reducer sees `MinigameRules`; `solve`, which can become a heavy search for skill games, lives in a `MinigameOracle` that only `playkit`, the sandbox and tests import, so it stays out of the player bundle.

### 6.2 `MinigameUi` and one host (UI)

```tsx
interface MinigameUi<C, S extends SimState, I> {
  readonly sim: MinigameSim<C, S, I>;
  readonly configFor: (key: string, params: Params) => C;
  readonly finish: 'AUTO_SUBMIT' | 'CONFIRM'; // today a per-container accident
  readonly presentation: {
    hudTitle: string;
    briefing: ReactNode;
    logLine: (result: MinigameResult) => string;
  };
  readonly View: ComponentType<MinigameViewProps<C, S>>; // pure render of state and config
  readonly useControls: (input: (raw: readonly number[]) => void, enabled: boolean) => Controls;
}

function MinigameHost({ active, dispatch, frames, sink }: HostProps) {
  const ui = MINIGAME_UIS[active.kind];
  const runner = useMinigameRunner({ ...ui, runKey: active.key, params: active.params, onFinish });
  // owns: briefing -> flying -> outcome, submit policy, AssistDock (always rendered), abort,
  // and the log sink that feeds "Export Minigame {name} logs" (6.10)
}
```

The _Container/Presentational_ split stays; the container becomes generic and is the same component the Storybook sandbox mounts. `View`, `useControls` and the painter remain per game, inside the game's slice.

### 6.3 One slice per game

```text
src/minigames/
  index.ts          MINIGAME_DEFS: the only list of games (one line per game)
  ui.index.ts       MINIGAME_UIS: lazy imports, one line per game
  kit/              rng32, fixed, trig, vec, collide, balanceReport  (pure)
  host/             MinigameHost, MinigameSandbox, AssistDock, Briefing, Outcome,
                    MinigameDebugPanel, export + log sink
  signal-jammer/
    types.ts  sim.ts  def.ts  oracle.ts        pure: no React, no DOM, no other game
    ui/       View.tsx  controls.ts  painter.ts
    fixtures/ exported logs kept as regression tests (6.10)
    *.test.ts
  mining-probe-lander/  ...
```

Stories stay where `CLAUDE.md` puts them, in `src/stories/03-Minigames/<game>.stories.tsx`, and the audit prefix `03-minigames` keeps working. This is a lightweight take on **Feature-Sliced Design** and a _vertical slice_: a person or an agent opens one folder per game.

### 6.4 What adding game number three looks like afterward

| Step                                                                          | Files                                     | Guard                                                                  |
| ----------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| Write the design brief, including the `ParamSpec` table                       | `docs/minigames/briefs/ID.md`             | Brief lint (front matter and params must equal the def)                |
| Generate the slice: types, sim, def, oracle, UI, tests wired to the contract  | `src/minigames/<game>/*`                  | Determinism lint, slice-closed depcruise, contract suite, golden hash  |
| Two one-line registrations                                                    | `index.ts`, `ui.index.ts`                 | Compiler (`satisfies Record<...>`), registry completeness (G-07, G-16) |
| Generated, not written: `Playable`, `Replay an export` and gallery stories    | `src/stories/03-Minigames/<game>.stories` | Storybook axe audit, Playwright playable spec                          |
| Free from the def: Debug-tab steppers, export button, `mg` chat commands, HUD | none                                      | Registry completeness, generated `COMMANDS.md`                         |
| Re-record the golden hash with a `DECISIONS.md` row                           | 2 files                                   | Golden-needs-decision guard (G-10)                                     |

That is about a dozen hand-written files in one folder plus two registry lines, instead of the 44 files (29 edited, 15 new) the Lander needed. **A PR that adds a game and also edits `src/engine/**` is a red flag, and a guard fails it (G-15).** Every omission is a red build or a red fitness test, not a silent defect.

### 6.5 One `MINIGAME` phase, not a phase per game (reverses revision 1)

Revision 1 recommended keeping one `GamePhase` per game. R1 changes the answer. If the engine must not name games, it cannot enumerate `PIRATE_ENCOUNTER` and `MINING_PROBE_LANDER`, and every new game would otherwise need a new literal in an engine union and in the persistence phase list.

- `GamePhase` gains a single `MINIGAME` member. The active game is `minigames.active.kind`.
- Per-phase facts that today live in five hand-kept sets (`BODY_PHASES`, `SURFACE_PHASES`, `ROUTE_LOCKED_PHASES`, `TRAVEL_ARRIVAL_PHASES`, the tick cadence row) become `traitsOf(state)`: for `MINIGAME`, it reads the active def's `archetype`, `clock` and `bodyBound` fields. This is a statechart superstate with the game as its child (David Harel, 1987).
- `VALID_PHASES` never changes when a game is added, so F-01 cannot recur for games. An unknown `active.kind` on load (for example, a game removed in a later build) aborts the minigame with a refunded attempt instead of wiping the save.

Costs, stated plainly: a save-migration step maps the two legacy phases to `MINIGAME` plus the right `active`; e2e fixtures (`phaseScenarios`), `renderScreens`, HUD titles, the solver's `PHASE_DECIDERS` and the log text all change once. Use the _strangler fig_ sequence in section 6.6 so the legacy phases keep working until the last step. M0.1 stays as the cheap interim guard until M1.1 lands.

### 6.6 The separate tree and the engine port (R1)

**What stays in the engine (the port).** Types and functions that are about _any_ minigame: `MinigameSim`, `MinigameDef`, `ParamSpec`, `Effect` and `applyOutcome`, the log and state types, `run.ts`, `replay.ts`, `bind.ts`, `judge`, and the generic reducer handlers that start, submit, assist and abort a run.

**What moves to `src/minigames/`.** Every `*.sim.ts`, game `*.types.ts` and `*.binding.ts`, the `SIGNAL_JAMMER` and `LANDER` constants (the shared step rate becomes `MINIGAME_STEPS_PER_SECOND` in the engine), `gameStateMachine.lander.ts` (replaced by a trigger and declarative outcomes), the containers, screens, painters and view helpers (`jammerView`, `landerView`, `landerDraw`), the golden-hash recorder, and each game's tests.

**How the engine gets the games: constructor injection at a composition root** (Dependency Inversion, Mark Seemann's _Composition Root_).

```ts
// src/engine/gameStateMachine.ts
export interface EngineEnv {
  readonly minigames: MinigameRegistry; // byId(id), forTrigger(trigger, key)
}
export function createGameReducer(env: EngineEnv) {
  return function gameReducer(state: GameState, action: GameAction): GameState {
    /* HANDLERS close over env; unknown kinds are a safe no-op */
  };
}

// src/app/gameReducer.ts: the only file that names both sides
import { MINIGAME_DEFS } from '@/minigames';
export const gameReducer = createGameReducer({ minigames: registryOf(MINIGAME_DEFS) });
```

A module-level `registerMinigame()` call would be shorter, but it is global mutable state in the engine and breaks test isolation. Do not use it. `playkit` and `starbot` get the same injection: the solver receives `oracles`, and `observe` receives a read-only `MinigameCatalog` built by the hook layer.

**Dependency rules** (enforced by G-12, G-13, G-20):

| From                                    | May import                                                                                               | May not import                                  |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `src/engine/**`                         | engine, `constants`, types                                                                               | `src/minigames/**`, anything named after a game |
| `src/minigames/<game>/` types to oracle | the engine port, `src/minigames/kit`, its own files                                                      | React, DOM, `lib/*`, the reducer, another game  |
| `src/minigames/<game>/ui`               | its own slice, `minigames/host` contracts, `components/elements`, generic `hooks`, `lib/frameSource`     | another game, the reducer                       |
| `src/minigames/host`                    | the engine port, `components/elements`, `hooks`, and the two registry files `index.ts` and `ui.index.ts` | a specific game slice                           |
| `src/playkit`, `src/starbot`            | the engine port, injected catalog and oracles                                                            | `src/minigames/**`                              |
| `src/app/**`                            | everything (composition root)                                                                            | n/a                                             |

**Migration, in three steps that each stay green. The golden hash must not change in any of them.**

1. **M1.0a: port and injection, no file moves.** Add `createGameReducer`, `src/app/gameReducer.ts`, move the generic handlers behind `env`, and codemod the importers (8 production files and 25 test files import `gameReducer` today). Add the "engine without games" test (G-14).
2. **M1.0b: move the content.** `git mv` the files so history follows, flip the lint, depcruise, knip, Stryker, coverage and Storybook scopes to the new tree (G-20), and amend the docs that state the old location (decision 12).
3. **M1.1: one `MINIGAME` phase** with a save migration, then delete the legacy literals and the per-game phase sets.

**The proof that the engine is game-blind.** One test constructs `createGameReducer({ minigames: emptyRegistry })`, runs the engine's non-minigame suites, and checks that a `MINIGAME_SUBMIT` for an unknown kind is a no-op. If the engine ever grows a hidden dependency on a game, that test fails.

### 6.7 Triggers: the engine names situations, not games

The turn-based game still decides _when_ an interruption happens (a pirate ambush on a lane, a landing on a body). It must do that without naming a game.

```ts
type MinigameTrigger = 'LANE_AMBUSH' | 'BODY_LANDING'; // engine vocabulary; a new one is an engine PR with a design review

// engine, at the moment of the ambush
const def = env.minigames.forTrigger('LANE_AMBUSH', key);
return def ? beginMinigame(state, def) : resolveWithAssistRoll(state); // empty registry still works
```

Today each trigger has exactly one game. Letting several games share a trigger, with the seed picking one, gives variety with no engine change (decision 18).

### 6.8 Playable in Storybook, and the fallback (R2)

**Verdict: possible, and the cost is one harness, not one workaround per game.**

Why it works here: `FrameSource` is an injectable port, the container already takes `frames`, the PWA plugin is already stripped from Storybook, and the stories already use full-screen layout and the iPhone viewport. The existing stories freeze the clock only so that snapshots are reproducible.

```tsx
// src/minigames/host/MinigameSandbox.tsx: no reducer, no app shell, no IndexedDB seeding
function MinigameSandbox({ id, seed, params, mode }: SandboxProps) {
  const def = MINIGAME_DEFS[id];
  const key = `sandbox::${id}::${seed}`;
  const resolved = resolveParams(def.params, params); // clamps to each ParamSpec
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const onFinish = (log: MinigameLog) => {
    sink.record({ id, key, params: resolved, log, mode }); // the same sink the app uses (6.10)
    setVerdict(judgeLog(def, key, resolved, log)); // the same pure judge the reducer calls
  };
  return (
    <SandboxFrame>
      <MinigameHost
        ui={MINIGAME_UIS[id]}
        runKey={key}
        params={resolved}
        frames={browserFrameSource}
        onFinish={onFinish}
      />
      <VerdictPanel verdict={verdict} />
      <AutoplayButton run={() => feed(def.oracle.solve(key, resolved))} />
      <ExportButton id={id} />
    </SandboxFrame>
  );
}
// generated story: Controls come from the spec, so a new param needs no story edit
argTypes: Object.fromEntries(
  def.params.map((p) => [
    p.id,
    { control: { type: 'range', min: p.min, max: p.max, step: p.step } },
  ])
);
```

**Stories generated for every game:** `Playable` (real clock, one control per `ParamSpec`, seed, practice or live), `Autoplay (oracle)`, `Replay an export` (paste an exported JSON and scrub with `replayTo`), plus the existing frozen gallery.

**A unique URL per game already exists.** After a merge to `main` the deployed Storybook serves each story alone, full screen, at

`https://<owner>.github.io/space-exploration-pwa/storybook/iframe.html?id=03-minigames-signal-jammer--playable&viewMode=story`

Storybook can also set args from the URL, so a phone with no Controls panel can tune: append `&args=gravity:1500;thrust:4000`. Numbers are accepted. (Documented Storybook behavior; not run here.)

**Gap, and the options.** Pages hosts one site per repo, and Storybook is built only on a push to `main` or by `manual-deploy-pages.yml`. That manual workflow builds the app and Storybook for any ref, but it replaces the live site until the next `main` deploy. For an unmerged game: (a) run the manual deploy on the branch, (b) run `storybook dev` bound to the LAN and open the same `iframe.html` URL from the phone (not tested here), or (c) merge behind a flag. There is no per-PR preview on Pages.

**The `Playable` story is also the best e2e fixture.** It needs no app boot and no seeded IndexedDB, so a generic Playwright spec can open every game's story, run the oracle through the real controls on a manual clock, and assert a win, in Chromium and WebKit. `storybook-audit.yml` already boots Storybook and runs both engines. This is M2.4, and it is cheaper and steadier than the app-level journeys.

**Fallback if Storybook ever cannot do it (not needed now).** Build one standalone page per game: a Vite multi-page input per registry entry (`play/<id>/index.html` mounting `MinigameSandbox`), emitted to `dist/play/<id>/`, with `navigateFallbackDenylist` extended for `play/`. Build it only when a trigger fires:

| Trigger                                                         | Why Storybook would not be enough              |
| --------------------------------------------------------------- | ---------------------------------------------- |
| A game cannot hold its frame budget inside the Storybook iframe | The harness, not the game, is the bottleneck   |
| A game needs the service worker, install or full-screen APIs    | Storybook strips the PWA plugin                |
| Storybook build time or size starts to block the Pages deploy   | Per-game pages build in parallel and ship less |
| Testers cannot reach a Storybook URL on their device or network | Same content, plainer URL                      |

### 6.9 StarBot debug commands for live tuning (R3)

Principles:

1. **Generic and generated.** Commands are driven by each def's `ParamSpec` list. A new game gets them with no per-game code, and a generated `COMMANDS.md` section lists them (StarBot guard GRD-037).
2. **One write path.** StarBot only calls `dispatch(action)`. New generic actions: `DEBUG_SET_MINIGAME_PARAM`, `DEBUG_RESET_MINIGAME_PARAMS`, `DEBUG_START_MINIGAME`, `DEBUG_FORCE_MINIGAME_OUTCOME`. They follow the precedent of `DEBUG_SET_CREDITS`.
3. **Tuning is a rule flag, so it lives in `GameState`.** `GameState.debug.minigameTuning` holds the overrides. `docs/starbot/DECISIONS.md` D-014 keeps UI state out of the game state but says rule flags stay in it because replay needs them. Overrides are validated against the `ParamSpec` (integer, clamped to range) and **snapshotted into `active.params` when a run starts**, so a replay never depends on later tuning.
4. **Tuned runs are labeled.** A run with any override has `tuned: true`, shown in the Debug tab and the export, and cleared by a new run.
5. **Gated.** The commands are legal only after `debug on` (session only, like the WIP toggle).
6. **Tuning cannot brick a game.** A contract check runs the oracle at the default, minimum and maximum of every param (G-17). A range that breaks termination or the input budget fails CI.

| Command                                   | What it does                                                                                       | Mechanism                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `debug on` / `debug off`                  | Turns the debug intents on or off for this session                                                 | Session flag in the StarBot store         |
| `mg list`                                 | Games, attempts and wins, and a tuned flag                                                         | Read (runs at once, D-003)                |
| `mg <game> params`                        | Table: param, unit, range, default, current, effect                                                | Read                                      |
| `mg <game> set <param> <value>`           | Overrides one param. Replies "gravity 1200 to 1500, range 800 to 2400"                             | `DEBUG_SET_MINIGAME_PARAM`                |
| `mg <game> reset [param]`                 | Clears one or all overrides                                                                        | `DEBUG_RESET_MINIGAME_PARAMS`             |
| `mg <game> start [practice\|live] [seed]` | Starts a run now. `practice` (default) burns no attempt and applies no outcome                     | `DEBUG_START_MINIGAME`                    |
| `mg <game> check [n]`                     | Runs the oracle, an idle bot and a random bot over n seeds (bounded) and reports win rates, margin | Pure `balanceReport`, shown as Turn facts |
| `mg <game> force win\|lose`               | Applies the outcome effects without playing (live mode, to test the economy side)                  | `DEBUG_FORCE_MINIGAME_OUTCOME`            |
| `mg <game> last`                          | Params, steps, verdict and margin of the last attempt                                              | Read                                      |
| `mg <game> export`                        | Replies with a tappable "Export Minigame {name} logs" button                                       | Turn effect (needs a user gesture on iOS) |

```mermaid
sequenceDiagram
  participant T as Tester on iPhone
  participant SB as StarBot chat
  participant R as Reducer
  participant H as MinigameHost
  T->>SB: debug on
  T->>SB: mg lander set gravity 1500
  SB->>R: dispatch DEBUG_SET_MINIGAME_PARAM
  R->>R: validate against ParamSpec, clamp, store in state.debug
  R-->>SB: new state with tuned flag
  SB-->>T: gravity 1200 to 1500, range 800 to 2400, run is tuned
  T->>SB: mg lander start practice
  SB->>R: dispatch DEBUG_START_MINIGAME
  R-->>H: phase MINIGAME, key, params snapshot
  H-->>T: playable run, nothing spent
  H->>R: MINIGAME_SUBMIT with the input log
  R-->>T: verdict and margin, no outcome effects
  T->>SB: mg lander check 100
  SB-->>T: oracle 100 of 100, idle bot 0, random bot 12
```

**The Debug tab gets the same controls first.** A "Minigames" section with one `InputControls.Stepper` per `ParamSpec`, a reset, and the export button works with or without StarBot and is the accessible twin of the chat commands. It ships before the chat intents because the intents depend on StarBot W3 (the intent ledger), which is not on `main`. The current ship co-pilot parser is slated for replacement, so do not build debug intents there.

**Save rules.** `state.debug` needs a default for old saves and validation in `toValidPersistedRun` (the F-01 lesson), and it must not be silently dropped by save export.

### 6.10 Export Minigame {name} logs (R4)

**The button.** The Debug tab renders, for each entry in `MINIGAME_DEFS`, an `ActionButton` labeled `Export Minigame ${def.name} logs`. A new game gets its button with no UI edit. It sits in a new `MinigameDebugPanel` component, which keeps `DebugTab` inside its size budget.

**Capture.** `MinigameHost` calls a `MinigameLogSink` port when a run finishes. The adapter writes to its **own IndexedDB database**, a ring of the last 20 attempts per game, never into `GameState` or the save export (the same separation StarBot's session store uses, D-014). The reducer remains the only judge: the record stores the submitted log and, afterwards, the reducer's `lastResult`; at export time the panel also re-judges the log with the pure `replay` and records `judgeAgreement`.

**Schema (versioned, so old exports stay readable):**

```ts
interface MinigameLogExportV1 {
  schema: 'space-exploration-pwa/minigame-log/v1';
  exportedAt: string; // lib/ may read the clock; the engine may not
  build: { version: string; commit: string; goldenHash: string };
  device: {
    userAgent: string;
    viewport: [number, number];
    dpr: number;
    standalone: boolean;
    reducedMotion: boolean;
  };
  game: { id: string; name: string; simRevision: number };
  tuning: { defaults: Params; overrides: Params; tuned: boolean };
  attempts: ReadonlyArray<{
    at: string;
    key: string; // seed::kind::context::attempt, or sandbox::...
    mode: 'LIVE' | 'PRACTICE' | 'SANDBOX';
    params: Params; // the snapshot actually used
    log: MinigameLog; // the inputs, as submitted
    steps: number;
    verdict: { won: boolean; finalMode: string; margin?: number };
    assist?: { roll: number; accepted: boolean };
    judgeAgreement: boolean;
  }>;
}
```

**Delivery on iOS.** The share sheet and downloads need a user gesture, and an `await` before the call can lose it (the repo already learned this for the clipboard: see `copyTextSyncSafe`). So the panel builds the `File` ahead of the tap, when it opens or when the ring changes, and the click handler only calls the share function:

```ts
// src/lib/shareOrDownload.ts: call synchronously from the tap handler
function shareOrDownload(file: File, fallbackText: string): void {
  if (navigator.canShare?.({ files: [file] })) {
    void navigator.share({ files: [file], title: file.name }).catch(ignoreAbort);
    return;
  }
  const url = URL.createObjectURL(file);
  clickDownloadLink(url, file.name);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  // last resort when a PWA blocks downloads: copyTextSyncSafe(fallbackText)
}
```

StarBot's `mg <game> export` reply and the Storybook sandbox use the same function through a button, never directly from the chat handler.

**Round trip: a bug from a phone becomes a permanent test.**

1. The tester shares `minigame-lander-20261208-1432.json`.
2. On a desktop, the `Replay an export` story loads it and scrubs with `replayTo(step)`.
3. "Save as fixture" writes it to `src/minigames/<game>/fixtures/`.
4. A corpus test replays every fixture and asserts the recorded verdict. If `simRevision` differs, the test lists the fixture as "needs re-record" with the reason instead of failing blindly.

**Privacy.** No save data and no personal data. The export includes the user agent and viewport, says so in the button's help text, and is shared by hand.

### 6.11 The balance loop

```mermaid
flowchart LR
  A["Play on the iPhone<br/>Storybook URL or the PWA"] --> B["Tune a param<br/>mg set, Debug tab or URL args"]
  B --> A
  A --> C["mg check N<br/>oracle and bot win rates"]
  A --> D["Export Minigame logs"]
  D --> E["Desktop: Replay an export story"]
  E --> F["Save as fixture<br/>regression corpus"]
  C --> G["Numbers look right"]
  G --> H["PR: new defaults in def.ts<br/>plus a DECISIONS.md row"]
  H --> I["CI: contract, golden hash,<br/>corpus, corner sweep"]
```

Tuning is data until a person decides to make it a default. New defaults change verdicts, so they change the golden hash and need a decision row (G-10). The same pure `balanceReport` feeds the chat command, the Storybook panel and the CI summary, so the three never disagree.

---

## 7. Codifying it: lint rules, static checks and fitness tests

The repository already treats architecture as testable (`boundaries`, depcruise, `architecture.test.ts`, the guards ratchet). These are _fitness functions_ in the sense of _Building Evolutionary Architectures_. The following extend that practice to minigames. IDs are for tracking.

| ID   | Type                                | Rule                                                                                                                                                                                                                                                 | Closes           |
| ---- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| G-01 | ESLint                              | Directory-scoped determinism block over `src/engine/minigames/**` with shared ban lists (code in F-02). Adds `navigator`, `toLocaleString`, `fetch`                                                                                                  | F-02             |
| G-02 | ESLint unit test                    | "Lint the linter": run each probe snippet from F-02 through ESLint's `Linter` and assert the exact rule fires                                                                                                                                        | F-02 regressions |
| G-03 | depcruise                           | `minigame-sim-closed` matches nested paths; `minigame-kit-closed` (kit imports constants and types only); only `registry.ts` and `app/` may import `*.binding.ts`                                                                                    | F-02, F-06       |
| G-04 | ESLint scope                        | Widen `no-raw-html-controls-in-screens` to `src/components/**` minus `elements/` and `ui/`                                                                                                                                                           | F-15             |
| G-05 | ESLint                              | `no-restricted-globals` for `requestAnimationFrame`, `setTimeout`, `setInterval` in `src/components/**`, `src/app/**` and the minigame hooks; only `lib/frameSource.ts` may call rAF (UI never owns a game timer)                                    | F-06             |
| G-06 | Fitness test                        | Every `GamePhase` passes `toValidPersistedRun`; every registry `kind` is accepted by `isValidMinigamesState`                                                                                                                                         | F-01             |
| G-07 | Fitness test                        | Registry completeness: every `MinigameKind` has a binding, a `MINIGAME_UIS` entry, a story in `03-Minigames`, a brief in `docs/minigames/briefs`, and a `PHASE_TRAITS.minigame` row                                                                  | F-06, F-10       |
| G-08 | Ratchet (`scripts/guards`)          | Counters that may only fall: `Set<GamePhase>` literals outside `phaseTraits.ts`, string literals of a `MinigameKind` outside the registry, bindings and tests                                                                                        | F-03, F-12       |
| G-09 | Contract additions                  | See below                                                                                                                                                                                                                                            | F-04, F-09       |
| G-10 | Guard script                        | A change to `MINIGAME_GOLDEN_HASH` must come with a changed row in `docs/starbot/DECISIONS.md` (the constant's own comment demands "say why in the PR"; make the machine check it)                                                                   | F-09             |
| G-11 | Coverage thresholds                 | `vite.config.ts`: `src/minigames/**` (sims, defs, oracles, kit) plus the port in `src/engine/minigames/**` 98% lines and 90% branches; `src/minigames/**/ui/**` and `src/hooks/useMinigame*` 90% lines                                               | F-09             |
| G-12 | depcruise and ESLint `boundaries`   | `engine-closed-to-minigames`: nothing under `src/engine/**`, `playkit`, `starbot`, `lib` or `components` imports `src/minigames/**`. Only `src/app/**`, tests and stories may. `minigames/host` may import only the two registry files               | F-16             |
| G-13 | depcruise and ESLint                | `minigame-slice-closed`: a slice's `types`, `sim`, `def` and `oracle` import only the engine port, `kit` and themselves (no React, DOM, `lib`, reducer or other game); `ui` cannot import another slice or the reducer; no cross-game imports        | F-16, F-06       |
| G-14 | Fitness test                        | "Engine without games": `createGameReducer({ minigames: emptyRegistry })` passes the engine's non-minigame suites, and an unknown kind in `MINIGAME_SUBMIT`, on load or in a save is a safe no-op, never a crash or a wipe                           | F-16, F-01       |
| G-15 | Guard script (ownership-gate style) | A PR that adds a folder under `src/minigames/` may not change `src/engine/**`, except a listed set (a new trigger or `Effect`, with a design-review label). Same mechanism as the StarBot ownership gate (GRD-020)                                   | F-16             |
| G-16 | Fitness test                        | Registry completeness (extends G-07): every def has valid `params` (integer, `min <= default <= max`, unit, effect text), a `Playable` story, a Debug-tab export entry, a `MINIGAME_UIS` entry and a generated `mg` command section                  | F-17, F-18, F-19 |
| G-17 | Contract addition                   | Parameter corner sweep: at the default, and at the minimum and maximum of each param in turn, the oracle terminates within `maxSteps` and inside `inputBudget`. Tuning cannot brick a game                                                           | F-18             |
| G-18 | Contract addition                   | Export round trip: build an export, serialize, parse, re-judge, and compare with the recorded verdict. Corpus test: every `fixtures/*.json` replays to its recorded verdict, or is listed as "needs re-record" when `simRevision` differs            | F-19             |
| G-19 | Generated doc                       | `docs/minigames/REGISTRY.md` and the `mg` section of StarBot's `COMMANDS.md` are generated from the defs. CI fails when they are stale (same pattern as `TRANSITIONS.md`)                                                                            | F-18, F-10       |
| G-20 | Tool-scope test                     | Moving a game must not silently drop it from a tool. One test reads the configs and asserts that Stryker `mutate`, coverage floors, ESLint determinism blocks, depcruise, knip entries and the Storybook `stories` glob each name `src/minigames/**` | F-16             |

**Paths in G-01 to G-11 are written for the new layout.** Until M1.0b lands, write each glob as a list that names both `src/engine/minigames/**` and `src/minigames/**`, so the move needs no rework. For G-11 read "`src/components/minigames/**`" as `src/minigames/**/ui/**`, and "`src/engine/minigames/**`" as the sims, defs, oracles and kit in `src/minigames/**` plus the port.
G-05 also covers `src/minigames/**/ui/**`: a game's UI never owns a game timer.

### G-09 in detail: extend `describeMinigameContract`

Add these checks so every game inherits them:

| Property                       | Check                                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Integer-only state             | After every step of every oracle run, every numeric field of `S` satisfies `Number.isInteger` (catches a float that slips past lint) |
| Purity                         | `step` on a `deepFreeze`d state does not throw and does not mutate                                                                   |
| Termination                    | With no input, the sim reaches a terminal mode within `maxSteps`                                                                     |
| Terminal is absorbing          | Stepping a terminal state returns the same state                                                                                     |
| Prefix property                | `replayTo(n)` then continuing equals the full replay                                                                                 |
| Codec round trip               | `decodeInput(encodeInput(x))` equals `x`; `decodeInput` is total on junk                                                             |
| Input budget                   | The oracle log and a max-rate legal stream fit `inputBudget`                                                                         |
| Replay cost                    | `solve` plus `judge` for one key stays under a wall-clock budget (relaxed under `COVERAGE_RUN`, as the repo already does elsewhere)  |
| Solvability soak (nightly)     | 1,000 keys, oracle wins on all                                                                                                       |
| Balance report (informational) | Idle bot, seeded random bot and oracle win rates, printed as a table into the job summary                                            |

**Test the contract itself.** Refactor the suite into pure checker functions that return a list of violations. Keep a handful of deliberately bad fixture sims in `src/test/badSims.ts` (uses a float, mutates its input, never terminates, reads a module-level counter, `solve` loses). Assert that each fixture produces the _expected_ violation code. That is meta-testing and it prevents the suite from quietly weakening.

```mermaid
flowchart LR
  A["Author or AI agent"] --> B["npm run minigames:check<br/>(fast loop, under 60 s)"]
  B --> C["PR opened"]
  C --> D1["Lint: determinism and boundaries"]
  C --> D2["depcruise: closed sims and kit"]
  C --> D3["vitest node: contract, golden, fitness"]
  C --> D4["vitest jsdom: UI contract"]
  C --> D5["e2e: journeys and determinism x 3 engines"]
  C --> D6["guards: ratchet, golden needs decision"]
  C --> D7["mutation (advisory)"]
```

---

## 8. Testing, CI/CD and PR integration scorecard

Legend: ✅ integrated and automatic, ⚠️ present but partial or manual, ❌ missing.

| Gate                                                       | Signal Jammer | Mining Probe Lander  | Automatic for game 3? | Notes                                                                                                                                  |
| ---------------------------------------------------------- | :-----------: | :------------------: | :-------------------: | -------------------------------------------------------------------------------------------------------------------------------------- |
| Sim unit tests                                             |      ✅       |          ✅          |          ❌           | Hand-written per game                                                                                                                  |
| Binding tests (config, oracle)                             |      ⚠️       |          ✅          |          ❌           | Jammer binding has no dedicated test; contract covers it                                                                               |
| Shared contract suite (7 checks)                           |      ✅       |          ✅          |          ✅           | Registry-driven                                                                                                                        |
| Golden hash in Node                                        |      ✅       |          ✅          |          ✅           | Registry-driven                                                                                                                        |
| Golden hash in Chromium and WebKit                         |      ✅       |          ✅          |          ✅           | No Firefox                                                                                                                             |
| Generated transition diagram, kept in sync by test         |      ✅       |          ✅          |          ✅           | `docs/minigames/TRANSITIONS.md`                                                                                                        |
| Reducer session semantics                                  |      ✅       |          ⚠️          |          ❌           | `gameStateMachine.minigames.test.ts` is Jammer-only; Lander covered in `invariants` and `binding` tests                                |
| Fuzz (`MINIGAME_SUBMIT`, `MINIGAME_ASSIST`) and invariants |      ✅       |          ✅          |          ⚠️           | Action-level, generic                                                                                                                  |
| Headless endgame bot plays it                              |      ✅       |          ✅          |          ✅           | Via `solve` oracle                                                                                                                     |
| Component and hook tests                                   |      ✅       |          ⚠️          |          ❌           | No `LanderContainer` or `MiningProbeLanderScreen` test; `LanderThrusters` 66.7% lines (covered via `App.phases.test`)                  |
| Storybook story plus axe audit                             |      ✅       |          ✅          |          ✅           | Audit matches prefix `03-minigames`, so new stories are enrolled; nothing forces the story to exist                                    |
| Browser journeys                                           |  win, assist  | crash, assist, abort |          ❌           | Lander has no win-by-play journey; each game hand-writes its journeys                                                                  |
| Layout and geometry audit                                  |      ✅       |          ✅          |          ⚠️           | Needs a phase fixture and `holdMinigameClock` edit per game                                                                            |
| ESLint determinism                                         |      ⚠️       |          ⚠️          |          ⚠️           | Holes in F-02                                                                                                                          |
| Layer boundaries and depcruise                             |      ✅       |          ✅          |          ✅           | Sims are closed                                                                                                                        |
| Elemental-UI rule                                          |      ✅       |          ⚠️          |          ⚠️           | `components/lander/` unguarded (F-15)                                                                                                  |
| Mutation testing (advisory)                                |      ✅       |          ✅          |          ✅           | `src/engine/**` is in scope automatically, but a game moved to `src/minigames/**` drops out unless the Stryker scope is widened (G-20) |
| Diff coverage (85%)                                        |      ✅       |          ✅          |          ✅           | Global gate                                                                                                                            |
| Per-folder coverage floor                                  |      ❌       |          ❌          |          ❌           | Only `playkit` and `starbot` have one (G-11)                                                                                           |
| Bundle budget                                              |      ✅       |          ✅          |          ⚠️           | 217 of 350 KB; no per-chunk budget (F-13)                                                                                              |
| Save compatibility                                         |      ⚠️       |          ⚠️          |          ❌           | F-01                                                                                                                                   |
| PR template and audit skill                                |      ❌       |          ❌          |          ❌           | No minigame section; `pr-audit-handoff` has no minigame step                                                                           |
| Engine closed to game content                              |      ❌       |          ❌          |          ❌           | Reducer imports the registry; game phases and tuning live in the engine (F-16)                                                         |
| Playable in Storybook on a real clock                      |      ❌       |          ❌          |          ❌           | Stories freeze the clock (F-17)                                                                                                        |
| Live balance tuning without a redeploy                     |      ❌       |          ❌          |          ❌           | Constants only (F-18)                                                                                                                  |
| Per-game log export for bug reports                        |      ❌       |          ❌          |          ❌           | Generic "Copy Logs" only; submitted runs reduce to counts (F-19)                                                                       |

Measured coverage on the minigame code (full `vitest run --coverage`, 3,458 tests passing):

| Area                                                                                                                                               | Lines                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `src/engine/minigames/*` (sims, bindings, bind, run, replay, registry), `gameStateMachine.{minigames,lander}.ts`                                   | 100%                         |
| `useMinigameRunner`, `useLanderControls`, `fixedStepLoop`, `frameSource`, `landerView`, `jammerView`, `minigameGolden`, `PirateEncounterContainer` | 100%                         |
| `app/LanderContainer.tsx` (92% lines, 67% branches), `hooks/useLanderPainter.ts` (93%), `components/lander/LanderThrusters.tsx`                    | 92%, 93%, **67%**            |
| `lib/landerDraw.ts` (canvas drawing)                                                                                                               | 100% lines, **57% branches** |

**Bottom line for the question asked.** The engine side of both games meets the standard of the turn-based code, and the shared contract makes that automatic for new sims. The UI side meets it by effort, not by construction. The process side (PR template, scaffolding, floors, per-game e2e) does not yet exist, so game three is held to the standard by whoever remembers to do it.

I did not run the Playwright suites or the Storybook audit locally (no browsers installed in this worktree). Their results above come from reading the specs and CI configuration.

---

## 9. A consistent path for humans and AI agents

An AI agent is a very fast, very literal contributor. It copies the nearest example, trusts what the docs say, and treats a green gate as permission. The process should therefore make the right path the easiest path and make wrong paths fail fast and clearly.

### 9.1 Failure modes to design against

| Likely agent mistake                                          | Today                                                  | Mitigation                                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Forgets a silent phase list                                   | Compiles, ships, wipes saves                           | `PHASE_TRAITS`, G-06, G-08                                                                |
| Copies the Lander wholesale, including its string-key grammar | Plausible                                              | Typed `params` (F-05), generator emits the clean pattern, anti-exemplar list in the skill |
| Uses `Math.sin` or floats in a helper or binding              | Passes lint outside `*.sim.ts`                         | G-01, G-02, kit (F-08), integer-state contract check                                      |
| Adds a UI timer or `setInterval` for game logic               | Only `window.setInterval` is banned outside the engine | G-05                                                                                      |
| Skips the assist, a story, an e2e journey or a11y             | Nothing checks                                         | G-07 registry completeness, UI contract                                                   |
| Hand-edits `MINIGAME_GOLDEN_HASH` to make red turn green      | Possible                                               | G-10 requires a decision row                                                              |
| Writes a per-frame input log                                  | Silent loss at 2,049 events                            | `inputBudget` (F-04)                                                                      |
| Cannot judge feel or fun                                      | Not testable                                           | Balance report plus a human playtest line in the PR template                              |
| Runs the 7-minute full checklist to iterate on a tiny change  | Slow loop                                              | `npm run minigames:check`, a fast aggregate under a minute                                |

### 9.2 The golden path, mechanized

1. **Design brief first.** `docs/minigames/briefs/KIND.md` with front matter: `archetype`, `phase`, `clock`, `assistThreshold`, `maxSteps`, `inputBudget`, `win` and `lose` outcomes, and the accessibility statement (section 9.3). A guard reuses the existing `scripts/guards/handoffLint.mjs` approach to check that the brief's numbers equal the registry's, so docs cannot drift.
2. **Generate the skeleton.** `npm run new:minigame -- --id MY_GAME --archetype GATE` writes the whole slice under `src/minigames/my-game/` (types, sim, def with a `ParamSpec` table, oracle, UI, and tests wired to the contract), the generated stories, the brief, and the two one-line registrations. A small Node script with template files adds no dependency (D-017).
3. **A skill for agents.** `.claude/skills/new-minigame/SKILL.md`, mirrored in `.agents/skills/`: when to use it, the decision tree (archetype, clock), the reference exemplars (Signal Jammer for discrete input, Lander for held input), the **anti-exemplars** (what not to copy), the fast check command, and the definition of done. Add a "Minigame" step to `pr-audit-handoff` that prints a generated _Minigame Footprint_ table (files by layer, contract result, golden delta, balance report) into the Code Review Bundle.
4. **Fast local loop.** `npm run minigames:check` runs ESLint on the minigame folders, `depcruise`, the minigame, golden, persistence and architecture tests, and the UI contract. Target: under 60 seconds.
5. **Playtest by oracle.** Replace the `requestAnimationFrame` monkey-patch in `holdMinigameClock` with an injected `FrameSource` (a React context, or `?frames=manual` in test builds). Then one generic Playwright journey, parameterized over `MINIGAMES`, can hold a manual clock, feed the oracle's log through each game's real controls (a per-game `drive(page, input)` adapter in `tests/e2e/drivers/`, with a fitness test that every registry kind has one), and assert the win lands in the right phase. That closes the missing win-by-play journey for every game at once.
6. **Human gate.** The PR template gets a conditional "New minigame" block: brief linked, balance report attached, human playtest note (touch ergonomics, readability at 390 px), golden-hash decision row.
7. **Free from the def.** The Debug-tab steppers, the `Export Minigame {name} logs` button, the `mg` chat commands, the HUD title, the log lines and the bot step are generated from the def, so no author or agent writes them (6.9, 6.10). Aim the oracle playtest in step 5 at the `Playable` story first (6.8): it needs no app boot or seeded save.

### 9.3 Accessibility baseline for every game

The project goal is a winnable, VoiceOver-friendly front end. Arcade games are the hardest part of that. Make the existing design decision (assist always on offer) a testable contract:

| Requirement                                                                                 | Standard                                 | Check                                                                                         |
| ------------------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| An assist is reachable from the first frame without playing, by keyboard and screen reader  | WCAG 2.2 SC 2.2.1, 2.1.1                 | UI contract test: `AssistDock` present; axe in Storybook                                      |
| Fully keyboard operable                                                                     | SC 2.1.1                                 | UI contract: `useControls` handles keys                                                       |
| A canvas has a text alternative that updates at a bounded rate through a polite live region | SC 1.1.1, 4.1.3                          | UI contract; today the Lander updates a `role="img"` label at about 10 Hz with no live region |
| Honors `prefers-reduced-motion`                                                             | SC 2.3.3                                 | Unit test (Jammer does; Lander does not)                                                      |
| No flashing above three per second                                                          | SC 2.3.1                                 | Brief statement plus review                                                                   |
| Touch targets at least 44 px                                                                | SC 2.5.8 (24 px, AA), 2.5.5 (44 px, AAA) | Existing geometry spec                                                                        |

### 9.4 Model and cost plan (R5)

**The question:** which costs less, several Sonnet runs at extra-high effort, or fewer Opus prompts?

List prices per million tokens, taken from the Claude API reference available when this revision was written (cached 2026-11-03; re-check before relying on them):

| Model      | Input | Output | Cache read | Default effort |
| ---------- | ----- | ------ | ---------- | -------------- |
| Sonnet 5.5 | $2    | $10    | $0.10      | `high`         |
| Opus 5.5   | $4    | $20    | $0.20      | `medium`       |

What follows from that:

1. **Opus 5.5 costs exactly twice Sonnet 5.5 on every token class.** At equal tokens Opus costs double. For one merged PR, Opus is cheaper only if it needs **fewer than half the tokens**, counting retries and review rounds. Judge cost per merged PR, never per prompt.
2. **Effort moves token use more than the model does.** Extra-high makes a model think longer on every turn. Anthropic's guidance for Sonnet 5.5 is to start agentic coding at `medium` and to measure before raising it, because the levels were recalibrated. So "Sonnet at extra-high, several times" is the expensive end of the range, and for specified work it rarely buys correctness that the tests and lint in this repo do not already enforce.
3. **In a long session most input tokens are the same context read again each turn**, billed at the cache-read rate. Cost therefore tracks turns times context size. A few well-specified prompts, and a fresh session for each PR, beat many small prompts in one long session on either model.
4. **Parallel sub-agents do not save tokens.** Each cold start re-reads the repo. Use one agent per PR, and at most two delegates when tasks are truly independent.
5. **Plan limits.** If usage is capped by a plan window and not billed per token, the exact per-model weighting is not in the material used for this report. Treat the 2x price ratio as the proxy and measure.

**Recommended policy** (a starting point; adjust after measuring):

| Work                                                       | Model and effort                                       | Why                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| M0.1 to M0.5: safety nets, lint rules, docs, guards        | Sonnet 5.5, `medium`                                   | Specified in this report, and tests and lint verify the result                |
| M1.0a: port and injection                                  | Opus 5.5, `medium`                                     | A design-sensitive seam. A mistake surfaces in about 33 importers             |
| M1.0b: move the content                                    | Sonnet 5.5, `medium`                                   | Mechanical. The unchanged golden hash proves nothing moved behavior           |
| M1.1: `MINIGAME` phase and save migration                  | Opus 5.5, `high`, one focused prompt, then a review    | A save-compatibility bug is the costliest failure in this roadmap             |
| M1.2 to M1.4: plumbing, params, declarative outcomes       | Sonnet 5.5, `high`; Opus for the M1.4 design pass      | The contract suite catches most errors                                        |
| M1.5 to M1.8: UI host, sandbox, Debug panel, export        | Sonnet 5.5, `medium` to `high`                         | Pattern-following work with story and UI contract tests                       |
| M1.9: StarBot `mg` intents                                 | Sonnet 5.5, `high`                                     | Follows the intent ledger and the executable-examples guard                   |
| A new game from the generator, brief written first         | Sonnet 5.5, `medium`                                   | Cheapest path once the golden path exists. Use Opus only for novel sim design |
| Independent review of engine, persistence and lint changes | A different model from the author, `/code-review high` | One extra pass costs less than one escaped save-wipe                          |

**Measure, then freeze.** For the first three roadmap PRs, put tokens in and out, cache reads, wall time and review rounds in the PR description. Then pick the policy from those numbers. This section comes from a price sheet and reasoning; it is not measured on this repository.

---

## 10. Roadmap: follow-up PRs before game number three

Effort: **S** is under half a day, **M** one to two days, **L** three to five. Each PR is small, independently reviewable and keeps the existing behavior. **Sequence the move first.** Every game added before the move multiplies the cost of moving, and every game added after it starts in the right place.

```mermaid
flowchart LR
  subgraph M0["Wave M0: safety nets (independent)"]
    P01["M0.1 persistence"]
    P02["M0.2 lint holes"]
    P03["M0.3 runner and budget"]
    P04["M0.4 docs and templates"]
    P05["M0.5 guards and floors"]
  end
  subgraph M1["Wave M1: separate and consolidate"]
    P10a["M1.0a port and injection"]
    P10b["M1.0b move to src/minigames"]
    P11["M1.1 MINIGAME phase"]
    P12["M1.2 generic plumbing, triggers"]
    P13["M1.3 ParamSpec and tuning state"]
    P14["M1.4 declarative outcomes"]
    P15["M1.5 UI registry and host"]
    P16["M1.6 parameterized tests"]
    P17["M1.7 playable sandbox"]
    P18["M1.8 Debug panel and export"]
    P19["M1.9 StarBot mg commands"]
  end
  subgraph M2["Wave M2: scale (as games 3 to 6 land)"]
    P21["M2.1 game-math kit"]
    P22["M2.2 generator and skill"]
    P23["M2.3 lazy UI chunks"]
    P24["M2.4 FrameSource, Firefox"]
    P25["M2.5 soak, perf, fixture corpus"]
    P26["M2.6 registry doc and CI job"]
  end
  W3["StarBot W3: intent ledger"]
  P01 --> P11
  P02 --> P10b
  P10a --> P10b --> P11 --> P12
  P10b --> P13 --> P14 --> P15 --> P16
  P15 --> P17
  P13 --> P18 --> P19
  W3 --> P19
  P16 --> P22
  P15 --> P23
  P17 --> P24
  P18 --> P25
```

### Wave M0: safety nets (do first; nothing here changes gameplay)

| PR   | Scope                                                                                                                                                                                                                                                      | Closes     | Effort |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| M0.1 | Derive `VALID_PHASES` from an exhaustive record; validate `minigames` state; fitness test G-06; document that kinds are append-only. Interim: M1.1 removes the need                                                                                        | F-01       | S      |
| M0.2 | Directory-scoped determinism block (G-01), lint-the-linter test (G-02), depcruise nested globs and kit rule (G-03), widen the elemental-UI rule (G-04). **Write every glob as a list naming both `src/engine/minigames/**` and `src/minigames/**`** (G-20) | F-02, F-15 | M      |
| M0.3 | `useMinigameRunner`: finish-once ref, `runKey` reset. `MinigameSim.inputBudget` plus runner enforcement and a truncate-not-lose decision; contract checks for budget                                                                                       | F-04, F-11 | M      |
| M0.4 | `docs/minigames/README.md` (golden path, checklist, exemplars, anti-exemplars), brief template, fix the `registry.ts` comment and the stale `ACCEPT_D100_ROLL` comment, PR template block, a pointer in `CLAUDE.md`                                        | F-10, F-12 | S      |
| M0.5 | Coverage floors (G-11), ratchet counters (G-08), golden-needs-decision guard (G-10), `npm run minigames:check`                                                                                                                                             | F-09       | M      |

### Wave M1: separate and consolidate (before game number three)

| PR    | Scope                                                                                                                                                                                                                                                                                                                                                                                               | Closes     | Effort |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| M1.0a | **Port and injection, no file moves.** `createGameReducer(env)`, `src/app/gameReducer.ts`, generic handlers behind `env.minigames`, codemod the importers, the "engine without games" test (G-14). Golden hash unchanged                                                                                                                                                                            | F-16       | M      |
| M1.0b | **Move the content.** `git mv` sims, game types, bindings, game constants, containers, screens, painters, view helpers and tests into `src/minigames/<game>/`; add `kit/` and `host/` shells; flip lint, depcruise, knip, Stryker, coverage and Storybook scopes (G-12, G-13, G-20); amend `CLAUDE.md` and `docs/starbot/ARCHITECTURE.md` after owner approval (decision 12). Golden hash unchanged | F-16       | M      |
| M1.1  | One `MINIGAME` phase and `traitsOf(state)`; save migration for the two legacy phases; derive or delete `BODY_PHASES`, `SURFACE_PHASES`, `ROUTE_LOCKED_PHASES`, `TRAVEL_ARRIVAL_PHASES`, `VALID_PHASES` and the tick-cadence row; unknown kind on load aborts and refunds the attempt                                                                                                                | F-03, F-01 | L      |
| M1.2  | Generic engine plumbing: `MinigameTrigger` and `forTrigger`; one tick re-arm; a generic `MINIGAME_ABORT` (old `ABORT_LANDING` and `PIRATE_BREACH` stay as aliases); remove the `'SIGNAL_JAMMER'` defaults; add `archetype` and `clock`                                                                                                                                                              | F-07, F-12 | M      |
| M1.3  | `ParamSpec` on every def; typed `params` on `ActiveMinigame` (snapshot at entry); `configFor(key, params)`; `GameState.debug.minigameTuning` with its defaults, validation and `DEBUG_*` actions; corner sweep (G-17); one-time save migration; delete the regex                                                                                                                                    | F-05, F-18 | M      |
| M1.4  | Declarative `outcomes` plus `applyOutcome` and the `Effect` vocabulary; **practice mode**; `presentation` metadata drives HUD title, log lines and bot steps; delete `describeJamResult` branches and the `decideJammer` and `decideLander` duplication                                                                                                                                             | F-07, F-12 | L      |
| M1.5  | `MinigameUi`, `MINIGAME_UIS`, `MinigameHost`, shared `AssistDock`, `Outcome`, `Briefing`; migrate Jammer then Lander into their slices' `ui/`; one `FrameSource` provider                                                                                                                                                                                                                           | F-06       | L      |
| M1.6  | Parameterize the reducer session tests and the e2e journeys over the registry; UI contract test (G-07, G-16); meta-tests with bad-sim fixtures; contract additions (G-09)                                                                                                                                                                                                                           | F-09       | M      |
| M1.7  | `MinigameSandbox` and a generator for `Playable`, `Autoplay (oracle)` and `Replay an export` stories; URL args documented; a Playwright spec that plays every game's story (added to the Storybook audit config)                                                                                                                                                                                    | F-17       | M      |
| M1.8  | Debug-tab `MinigameDebugPanel`: tuning steppers and `Export Minigame {name} logs`; `MinigameLogSink` with an IndexedDB ring; `shareOrDownload`; export schema v1 and round-trip test (G-18); the `minigameLogStore` replaces count-only summaries in the diagnostic bundle                                                                                                                          | F-14, F-19 | M      |
| M1.9  | StarBot `mg` intents generated from the defs, `debug on`, `balanceReport` reply, export button reply; generated `COMMANDS.md` section. **Needs StarBot W3 (the intent ledger)**                                                                                                                                                                                                                     | F-18       | M      |

### Wave M2: scale (alongside games three to six)

| PR   | Scope                                                                                                                                                                                                    | Closes     | Effort |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| M2.1 | Deterministic kit (`rng32`, `fixed`, `trig`, `vec`, `collide`, `balanceReport`); move the Lander's `roundDiv` into it                                                                                    | F-08       | M      |
| M2.2 | Scaffold generator (the whole slice, both registrations, the stories), brief lint, `new-minigame` skill (mirrored), `pr-audit-handoff` minigame step                                                     | F-10       | M      |
| M2.3 | Lazy-loaded game UIs behind `MINIGAME_UIS`, per-chunk bundle budget in `check-bundle-budget.mjs`                                                                                                         | F-13       | M      |
| M2.4 | Replace the rAF monkey-patch with an injected `FrameSource`; add Firefox to the determinism job; extend the playable-story spec to all engines                                                           | F-09       | M      |
| M2.5 | Nightly solvability soak and replay-cost budget; fixture corpus test (G-18) fed by real exports                                                                                                          | F-09, F-14 | M      |
| M2.6 | Generated `docs/minigames/REGISTRY.md` (id, trigger, archetype, budgets, assist threshold, params, balance), plus a fast required "Minigame Contract" CI job running the determinism spec on all engines | F-10       | S      |
| M2.7 | **Only if a trigger in 6.8 fires:** one standalone page per game under `dist/play/<id>/`                                                                                                                 | F-17       | M      |

**Minimum before a third game starts:** all of M0, then M1.0a, M1.0b, M1.1, M1.2 and M1.3, plus **M1.7 and M1.8** so game three is built playable, tunable and exportable from day one. M1.4 to M1.6 should land before game three merges. M1.9 follows StarBot W3. M2 can ride along with games three to six.

---

## 11. Decisions the owner needs to make

Each has a recommendation. Record the answers as new rows in `docs/starbot/DECISIONS.md`. Decisions 11 to 18 are new in revision 2, and decision 1 has changed.

| #   | Decision                                                        | Recommendation                                                                                                                                                                                                                                                                                                                            |
| --- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | One `GamePhase` per game, or one `MINIGAME` superstate?         | **Changed from revision 1: one `MINIGAME` phase.** The active game is `minigames.active.kind`, and per-game traits come from the def. R1 means the engine cannot list game phases, and it removes F-01 and F-03 for every future game. Migrate with a save-migration step and the strangler sequence in 6.6                               |
| 2   | Is a `solve` oracle mandatory for skill-heavy games?            | Mandatory for the bot, but allow a _reference bot with a proven win rate_; the bot takes the assist when the reference bot's odds are below 100%                                                                                                                                                                                          |
| 3   | One global 60 Hz step, or a per-sim rate?                       | Keep 60 Hz for all (YAGNI); record it as a decision so nobody adds a second rate casually                                                                                                                                                                                                                                                 |
| 4   | Over-budget input log: truncate or lose?                        | Truncate to the budget and judge it; never lose silently                                                                                                                                                                                                                                                                                  |
| 5   | World clock while a minigame is on screen                       | Decide per archetype; recommend `WORLD_RUNS` for interrupts and gates (current behavior), `FROZEN` for optional activities                                                                                                                                                                                                                |
| 6   | Finish policy: auto-submit or wait for Continue                 | Auto-submit at finish, then show the outcome. Today the Lander waits for Continue, which opens a crash-then-reload window with no cost (F-07). A reload mid-flight also restarts the same seeded course; treat that as a free practice run or block it                                                                                    |
| 7   | Add Firefox (SpiderMonkey) to the cross-engine determinism job? | Yes, in the fast "Minigame Contract" job only; cost is small and the guarantee is the core promise                                                                                                                                                                                                                                        |
| 8   | Lazy-load game UIs?                                             | Yes after M1.5; sims stay eager; confirm PWA precache keeps offline play                                                                                                                                                                                                                                                                  |
| 9   | Retention of `attempts` counters                                | Bounded by lanes and bodies today; with dozens of games define a per-game scope and a prune policy before the save grows                                                                                                                                                                                                                  |
| 10  | Ship oracles to players?                                        | Move heavy solvers to `playkit` and tests when the first search-based oracle appears; harmless for the two current ones                                                                                                                                                                                                                   |
| 11  | Folder or workspace package for `src/minigames`?                | A folder, enforced by depcruise and ESLint `boundaries` (G-12, G-13). An npm workspace would enforce the boundary physically but adds tooling for little gain. Revisit if a leak ever passes both gates                                                                                                                                   |
| 12  | Amend durable docs for the move                                 | `CLAUDE.md` says all game logic lives in `src/engine/`, and its structure list names `engine/minigames/`. The intent (pure, headless, reproducible, no React) is kept and only the location changes. This needs the owner's explicit approval, a `DECISIONS.md` row, and edits to `CLAUDE.md` and `docs/starbot/ARCHITECTURE.md` in M1.0b |
| 13  | Where do debug overrides live?                                  | In saved `GameState.debug`, flagged `tuned` and snapshotted at entry (rule flags belong in state because replay needs them, D-014). Keep `DEBUG_*` in production builds behind the debug toggle, as `DEBUG_SET_CREDITS` already is, because iOS testing needs the deployed build. Stripping them from production would defeat R3          |
| 14  | Storybook-first, or per-game Pages pages?                       | Storybook-first. Build standalone per-game pages only when a trigger in 6.8 fires (M2.7)                                                                                                                                                                                                                                                  |
| 15  | Debug start: practice or live?                                  | Practice by default (no attempt burned, no outcome applied), `live` explicit. Needs declarative outcomes (M1.4). Until then, practice runs only in the Storybook sandbox                                                                                                                                                                  |
| 16  | Model policy for this roadmap                                   | Section 9.4: Sonnet 5.5 at `medium` or `high` by default, Opus 5.5 for the few design-sensitive PRs, a different model for review. Measure the first three PRs, then freeze the policy                                                                                                                                                    |
| 17  | Log retention and privacy                                       | 20 attempts per game in a separate IndexedDB database, never in the save or its export. The tester shares a file by hand. The export includes the user agent and viewport, and the button's help text says so                                                                                                                             |
| 18  | May several games share one trigger?                            | Yes. The seed picks one, which gives variety with no engine change. Decide before game four                                                                                                                                                                                                                                               |

---

## 12. Pattern references

| Pattern or principle                                            | Where it already applies, or where to apply it                             | Reference                                                                                                                   |
| --------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Fix Your Timestep (fixed-step game loop)                        | `fixedStepLoop.ts`, `useMinigameRunner`                                    | Glenn Fiedler, <https://gafferongames.com/post/fix_your_timestep/>; Nystrom, _Game Programming Patterns_, "Game Loop"       |
| Deterministic lockstep                                          | Replay-verified judging; kit design                                        | Fiedler, <https://gafferongames.com/post/deterministic_lockstep/>; Bettner and Terrano, "1500 Archers on a 28.8" (GDC 2001) |
| Floating-point determinism                                      | Integer-only sims, trig lookup table                                       | Fiedler, <https://gafferongames.com/post/floating_point_determinism/>                                                       |
| Event Sourcing                                                  | The input log as the source of truth                                       | Martin Fowler, <https://martinfowler.com/eaaDev/EventSourcing.html>                                                         |
| The Elm Architecture (MVU)                                      | `(config, state, input) -> state` sims                                     | <https://guide.elm-lang.org/architecture/>                                                                                  |
| Statecharts / hierarchical state machines                       | Sim `transitions`; the optional `MINIGAME` superstate                      | David Harel (1987); <https://statecharts.dev/>                                                                              |
| State pattern                                                   | `switch (mode)` sims                                                       | Nystrom, "State"                                                                                                            |
| Hexagonal architecture (ports and adapters)                     | `FrameSource` port, runner adapter, StarBot `dispatch` port                | Alistair Cockburn, <https://alistair.cockburn.us/hexagonal-architecture/>                                                   |
| Plugin / registry                                               | `MINIGAMES`, `MINIGAME_UIS`, `PHASE_TRAITS`                                | Fowler, _Patterns of Enterprise Application Architecture_ (Registry, Plugin)                                                |
| Template Method (for tests)                                     | `describeMinigameContract`                                                 | Gamma et al., _Design Patterns_                                                                                             |
| Open/Closed, Interface Segregation                              | F-03, F-12, split `MinigameRules` and `MinigameOracle`                     | Robert C. Martin, "The Open-Closed Principle" and "Interface Segregation Principle"                                         |
| Shotgun Surgery smell                                           | F-03                                                                       | Fowler, _Refactoring_; <https://refactoring.guru/smells/shotgun-surgery>                                                    |
| Strangler Fig                                                   | Migrating Jammer and Lander onto the host; superstate later                | <https://martinfowler.com/bliki/StranglerFigApplication.html>                                                               |
| Architectural fitness functions                                 | Section 7 (lint, depcruise, ratchets, fitness tests)                       | Ford, Parsons and Kua, _Building Evolutionary Architectures_                                                                |
| Feature-Sliced Design (vertical slices)                         | `src/minigames/<game>/`                                                    | <https://feature-sliced.design/>                                                                                            |
| Container / Presentational; Humble Object                       | Containers and painters; `MinigameHost` and `View`                         | Dan Abramov (2015); Meszaros, <http://xunitpatterns.com/Humble%20Object.html>                                               |
| React: reset state with `key`; effects                          | F-11, `runKey`                                                             | <https://react.dev/learn/preserving-and-resetting-state>, <https://react.dev/learn/you-might-not-need-an-effect>            |
| React: external subscriptions                                   | `onStep` observer; candidate for `useSyncExternalStore` if HUD state grows | <https://react.dev/reference/react/useSyncExternalStore>                                                                    |
| TypeScript: discriminated unions, exhaustiveness, `satisfies`   | `ActiveMinigame`, `PHASE_TRAITS`, `MINIGAME_UIS`                           | <https://www.typescriptlang.org/docs/handbook/2/narrowing.html>, TypeScript 4.9 `satisfies`                                 |
| Parse, don't validate; make illegal states unrepresentable      | `normalizeLog`, typed `params`, `isValidMinigamesState`                    | Alexis King, <https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/>; Yaron Minsky                            |
| Property-based and mutation testing; test oracles; meta-testing | contract suite, Stryker, bad-sim fixtures                                  | <https://fast-check.dev/>, <https://stryker-mutator.io/>                                                                    |
| Accessibility                                                   | Section 9.3                                                                | <https://www.w3.org/TR/WCAG22/>, <https://gameaccessibilityguidelines.com/>                                                 |

Added in revision 2:

| Pattern or principle                                   | Where it applies                                                  | Reference                                                                                                                                   |
| ------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency Inversion; Composition Root                 | `createGameReducer(env)` built in `src/app/gameReducer.ts`        | Robert C. Martin, "The Dependency Inversion Principle"; Mark Seemann, <https://blog.ploeh.dk/2011/07/28/CompositionRoot/>                   |
| Ports and adapters; microkernel (plug-in) architecture | The engine port, `src/minigames/*` as plug-ins, the log sink      | Cockburn (above); Richards, _Software Architecture Patterns_, "Microkernel"                                                                 |
| Vertical slice architecture                            | One folder per game with its own sim, UI and tests                | Jimmy Bogard, <https://www.jimmybogard.com/vertical-slice-architecture/>                                                                    |
| Strangler Fig, applied to a module move                | M1.0a, M1.0b, M1.1: new seam first, move second, delete last      | Fowler (above)                                                                                                                              |
| Command pattern                                        | `mg` chat commands and `DEBUG_*` actions as serializable commands | Gamma et al., _Design Patterns_; Nystrom, "Command"                                                                                         |
| Feature toggles and operational toggles                | `debug on`, tuned-run flag                                        | Pete Hodgson, <https://martinfowler.com/articles/feature-toggles.html>                                                                      |
| Replay debugging; golden master and snapshot corpus    | Export, `Replay an export` story, `fixtures/` corpus test         | Michael Feathers, _Working Effectively with Legacy Code_ (characterization tests); Fowler, "Event Sourcing" (above)                         |
| Component-driven development; interaction testing      | Playable stories, `play` functions, Playwright over story URLs    | <https://storybook.js.org/docs/writing-stories/play-function>, <https://www.componentdriven.org/>                                           |
| Web Share API (Level 2) and user activation            | `shareOrDownload`, build the file before the tap                  | <https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share>, <https://developer.mozilla.org/en-US/docs/Web/Security/User_activation> |
| Parameter objects; data-driven design                  | `ParamSpec` lists drive controls, commands, docs and tests        | Fowler, _Refactoring_ ("Introduce Parameter Object"); Nystrom, "Data Locality" and "Type Object"                                            |

---

## Appendix A: evidence

All commands ran in a clean worktree of `main` at `060bab3` with `npm ci`. Throwaway probe files were deleted afterwards; the working tree contains only this report.

**A.1 Full test run with coverage.** `npx vitest run --coverage`: 151 files, 3,458 tests, all passing; overall 97.2% lines and 91.2% branches. Per-file figures quoted in section 8 come from `coverage-summary.json`.

**A.2 Lint probes (F-02).** Four files were created under `src/engine/minigames/` and linted with the repository config:

| File                    | Content                                                                           | Result                                   |
| ----------------------- | --------------------------------------------------------------------------------- | ---------------------------------------- |
| `probe.sim.ts`          | `window`, `localStorage`, `document`, `navigator`, `toLocaleString()`, `Math.sin` | Only `Math.sin` reported                 |
| `probe.binding.ts`      | `Math.sin`, `Math.cos`, `x ** 2`, `new Date`, `while`                             | Only `Date` reported                     |
| `physics.ts`            | `Math.sin`, `Math.exp`, `Math.random`                                             | Only `Math.random` reported (global ban) |
| `probekit/other.sim.ts` | `Math.sin`, `Math.random`                                                         | Only `Math.random` reported (global ban) |

**A.3 Runner and log probes (F-04, F-11).** Two throwaway Vitest tests:

- After a finished Signal Jammer run, re-subscribing the hook with a new `frames` object made `onFinish` run a second time (calls: 1 then 2).
- A log of 2,100 early events followed by the oracle's winning events: `normalizeLog` kept 0 events and `judge` returned `won = false`. The control with 5 extra events returned `won = true`.

**A.4 Cost of the second game.** `git show --stat 66805f4` (#112): 84 files changed. Excluding docs, tests, stories and e2e, 29 pre-existing production files were modified: `renderPhases`, `renderScreens`, `logDiffMessages`, `logMessages`, `LandingScreen`, `OrbitingScreen`, `constants`, `gameStateMachine.{minigames,orbits,transitions,transit,types,ts}`, `bind`, `minigame.types`, `registry`, `replay`, `signalJammer.binding`, `tickCadence`, `copilotOnboardingPlanner`, `featureFlags`, `helpText`, `hudStats`, `hudTitle`, `minigameGolden`, `persistence`, `phaseLabels`, `universe`, `autopilot/solver`. (`helpText` has since been removed from `main`.)

**A.5 Production build.** `npm run build && npm run check:bundle`: `index-*.js` 217.0 KB of 350 KB gzipped (688.9 KB raw), CSS 11.7 KB of 50 KB, PWA precache 826.6 KiB, Rolldown warns about a chunk over 500 KB.

**A.6 Not run.** Playwright (Chromium and WebKit) and the Storybook audit were not run (no browsers installed here). Mutation testing was not run.

**A.7 Revision 2 evidence (F-16 to F-19, R5).** Read-only greps and file reads on the same worktree; nothing was run in a browser.

| Claim                                             | How it was checked                                                                                                                                                                     |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Four non-test engine files depend on game content | `grep -ln "minigames/" src/engine/*.ts`: `gameStateMachine.minigames.ts`, `gameStateMachine.types.ts`, `gameStateMachine.lander.ts`, `stateLogger.ts`                                  |
| Game tuning sits in the engine constants          | `src/engine/constants.ts`: `SIGNAL_JAMMER` at line 51, `MINIGAME` at 62, `LANDER` at 73                                                                                                |
| Size of the game folder in the engine             | `src/engine/minigames/`: 17 files, 1,599 lines in total, of which 586 are tests                                                                                                        |
| Importers of `gameReducer`                        | 8 production files and 25 test files (plus 3 stories). This is the codemod size for M1.0a                                                                                              |
| Outside importers of game internals               | `playkit/autopilot/solver.ts`, `lib/universe.ts`, `lib/minigameGolden.ts`, `lib/jammerView.ts`, `lib/landerView.ts`, `lib/landerDraw.ts`, the two containers, the screens, the stories |
| Stories freeze the clock                          | Both `src/stories/03-Minigames/*.stories.tsx` define `FROZEN_FRAMES` and pass it as `frames`; both set `layout: 'fullscreen'` and the iPhone 14 viewport                               |
| Storybook is already deployed per merge           | `deploy-pages.yml` builds Storybook into `dist/storybook/` on every push to `main`. `manual-deploy-pages.yml` does the same for any ref, and replaces the single Pages site            |
| Storybook has no PWA plugin                       | `.storybook/main.ts` filters `vite-plugin-pwa`                                                                                                                                         |
| The Debug tab has no minigame controls            | `DebugTab.tsx` props: WIP toggle, credits, energy. The only debug actions are `DEBUG_SET_CREDITS` and `DEBUG_SET_ENERGY`                                                               |
| The only log export is generic                    | `LogTab.tsx` has one "Copy Logs" button using `copyTextSyncSafe`                                                                                                                       |
| StarBot's chat layers are not on `main`           | `src/starbot/` does not exist on this branch; `docs/starbot/PLAN.md` puts the intent ledger in W3                                                                                      |
| Model prices                                      | Claude API reference available in the session, cached 2026-11-03: Sonnet 5.5 $2 and $10, cache read $0.10; Opus 5.5 $4 and $20, cache read $0.20. Not re-fetched                       |

**Not verified in revision 2:** that a playable story holds 60 fps on an iPhone (no device or browser here); the exact `args=` syntax for numeric Storybook URL args (documented behavior, not run); `storybook dev` bound to the LAN; the per-model weighting of any plan usage limit; and any token count for this repository's own runs.

## Appendix B: touchpoints for one new minigame, today

Assumes the new game needs its own `GamePhase` (as both existing games do). "Guard" says what catches a mistake.

| #   | File                                                                             | What changes                                                    | Guard                                                                                                            |
| --- | -------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | `engine/minigames/minigame.types.ts`                                             | Add to `MinigameKind`                                           | Compiler (registry `Record`)                                                                                     |
| 2   | `engine/minigames/registry.ts`                                                   | Add binding                                                     | Compiler, contract suite                                                                                         |
| 3   | `engine/minigames/<game>.{types,sim,binding}.ts`                                 | The game                                                        | Lint, contract, golden                                                                                           |
| 4   | `engine/gameStateMachine.types.ts`                                               | Add `GamePhase` literal                                         | Compiler                                                                                                         |
| 5   | `engine/gameStateMachine.transitions.ts`                                         | `handleTick` case and re-arm                                    | Compiler (exhaustive `switch`)                                                                                   |
| 6   | `engine/gameStateMachine.transit.ts`                                             | `handleTimeSkipClick` case; entry and abort handlers            | Compiler                                                                                                         |
| 7   | `engine/gameStateMachine.ts`                                                     | Wire entry action and abort action                              | Tests                                                                                                            |
| 8   | `engine/tickCadence.ts`                                                          | `PHASE_CADENCE` row                                             | Compiler                                                                                                         |
| 9   | `lib/persistence.ts`                                                             | `VALID_PHASES` entry                                            | **None (F-01)**                                                                                                  |
| 10  | `lib/hudStats.ts`                                                                | `BODY_PHASES` if on a body                                      | **None**                                                                                                         |
| 11  | `playkit/autopilot/objective.ts`                                                 | `SURFACE_PHASES` or objective branch                            | **None**                                                                                                         |
| 12  | `lib/copilotRoutePlanner.ts`                                                     | `ROUTE_LOCKED_PHASES`                                           | **None**                                                                                                         |
| 13  | `components/layout/drawer/logDiffMessages.ts`                                    | `TRAVEL_ARRIVAL_PHASES`, `describePhaseMilestone`               | **None**                                                                                                         |
| 14  | `components/layout/drawer/logMessages.ts`                                        | New `if` branches in `describeJamResult` and `describeD100Roll` | **None**                                                                                                         |
| 15  | `engine/routeEngine.ts`                                                          | Phase literal comparison if lane-bound                          | **None**                                                                                                         |
| 16  | `lib/hudTitle.ts`                                                                | Title                                                           | `architecture.test.ts`                                                                                           |
| 17  | `lib/phaseLabels.ts`                                                             | Label                                                           | None (typed `Record<string, string>`; falls back to a title-cased id)                                            |
| 18  | `lib/featureFlags.ts`                                                            | `FEATURE_REGISTRY.screens` entry                                | Compiler, `architecture.test.ts`                                                                                 |
| 19  | `lib/copilotOnboardingPlanner.ts`                                                | `NEXT_STEP` row                                                 | Compiler                                                                                                         |
| 20  | `playkit/autopilot/solver.ts`                                                    | `PHASE_DECIDERS` row plus a decider                             | Compiler, endgame bot                                                                                            |
| 21  | `app/renderScreens.tsx`, `app/renderPhases.tsx`                                  | New `case` and `render*` function                               | Weak: `architecture.test.ts` renders every phase, but the `default` case returns an empty shell and still passes |
| 22  | `app/<Game>Container.tsx` and the screen, controls, painter, view and draw files | The UI                                                          | Tests by effort                                                                                                  |
| 23  | `lib/universe.ts`                                                                | Re-export config helpers for e2e                                | Compile error in e2e only                                                                                        |
| 24  | `tests/e2e/helpers/phaseScenarios.ts`, specs                                     | Fixtures, `holdMinigameClock` phase list, journeys              | By effort                                                                                                        |
| 25  | `lib/minigameGolden.ts`                                                          | Re-record hash                                                  | Golden test                                                                                                      |
| 26  | `docs/minigames/TRANSITIONS.md`, `DECISIONS.md`, snapshot                        | Regenerate or add rows                                          | Sync test (diagram only)                                                                                         |

Rows 9 to 15 are the silent ones, and row 17 is unchecked but harmless. After wave M1 the list collapses to rows 1 to 4, 18 (generated), 21 (one line in `MINIGAME_UIS`) and the game's own files.

---

## Appendix C: touchpoints for one new minigame, after M1

Assumes the full target layout (separate tree, one `MINIGAME` phase, defs, generated slice). "Guard" says what catches a mistake.

| #   | File                                             | What changes                                                            | Guard                                                                    |
| --- | ------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1   | `src/minigames/<game>/{types,sim,def,oracle}.ts` | The game, its `ParamSpec` list, outcomes and trigger                    | Determinism lint, slice-closed depcruise, contract, golden, corner sweep |
| 2   | `src/minigames/<game>/ui/*`                      | `View`, controls, painter                                               | UI contract test, Storybook axe audit                                    |
| 3   | `src/minigames/index.ts`                         | One line in `MINIGAME_DEFS`                                             | Compiler, registry completeness (G-16)                                   |
| 4   | `src/minigames/ui.index.ts`                      | One line in `MINIGAME_UIS`                                              | Compiler, registry completeness                                          |
| 5   | `src/stories/03-Minigames/<game>.stories.tsx`    | Generated: `Playable`, `Autoplay (oracle)`, `Replay an export`, gallery | G-16, Playwright playable spec                                           |
| 6   | `docs/minigames/briefs/<ID>.md`                  | The design brief                                                        | Brief lint                                                               |
| 7   | `src/minigames/<game>/*.test.ts`, `fixtures/`    | Tests wired to the contract; exported logs as regression fixtures       | Coverage floors, corpus test                                             |
| 8   | `src/lib/minigameGolden.ts` and `DECISIONS.md`   | Re-record the hash, add a decision row                                  | G-10                                                                     |

Nothing under `src/engine/**` changes unless the game needs a new trigger or `Effect`, which is a design-reviewed engine PR (G-15). The Debug-tab steppers, the export button, the `mg` chat commands, the HUD title, the log lines and the bot step are all generated from the def and need no edit. Compare with the 26 touchpoints in Appendix B.
