# Minigame Architecture Review: readiness for minigame number three and beyond

|          |                                                                                                                                                                       |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reviewer | Senior Game Architect (read-only review of `main` at `060bab3`, 2026-12-08)                                                                                           |
| Scope    | The two merged arcade minigames (Signal Jammer #106/#107, Mining Probe Lander #112) and everything that carries them                                                  |
| Question | Can dozens more real-time arcade minigames be added to this turn-based game with a consistent, safe, AI-friendly path?                                                |
| Method   | Read all minigame code, tests, lint, CI and docs. Ran a full coverage run, a production build, lint probes and runner probes. See [Appendix A](#appendix-a-evidence). |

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

### The five risks that matter most

| #   | Risk                                                                                                                                                                                          | Evidence                          | Fix                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------- |
| 1   | **Silent save wipe.** A new phase that is missing from `VALID_PHASES` compiles, passes every test, and makes the app discard the player's whole run on next load.                             | F-01, `persistence.ts:22,108,322` | PR M0.1             |
| 2   | **Determinism lint has holes.** `window`, `document`, `localStorage` pass lint inside a sim. `Math.sin`, `**` and `while` pass in a binding. Shared helpers and nested folders are unchecked. | F-02, probe table in Appendix A   | PR M0.2             |
| 3   | **Open/Closed violation at scale.** Phase classification, log text, HUD text, bot logic and outcomes are scattered `if`s and `Set`s keyed by game.                                            | F-03, F-12, Appendix B            | PR M1.1, M1.2, M1.4 |
| 4   | **The UI half has no contract.** Each game ships a bespoke container, screen, painter, controls hook and dock, spread over seven folders, with duplicated glue and no shared outcome flow.    | F-06                              | PR M1.5             |
| 5   | **No golden path for people or AI agents.** No scaffold, no how-to, no design-brief template, and the registry comment under-states the work by an order of magnitude.                        | F-10                              | PR M0.4, M2.2       |

### Direct answers to the questions asked

| Question                                                                                 | Short answer                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How well was SOLID/DRY applied when integrating the two games?                           | Engine half: very well (S, L and D are strong). Integration half: S/O/I weak, with the DRY breaks listed in F-06 and F-12. See [section 5](#5-solid-and-dry-scorecard).                                                                       |
| Can lint rules or static checkers codify the architecture?                               | Yes. Eleven concrete rules, tests and ratchets in [section 7](#7-codifying-it-lint-rules-static-checks-and-fitness-tests), including four (G-01 to G-04) that close real gaps found by probing the current config.                            |
| How do we make later games follow one pattern?                                           | A typed `MinigameDef` v2, a UI `MinigameUi` descriptor plus one `MinigameHost`, a `PHASE_TRAITS` table, a deterministic game-math kit, a generator and a skill. See [sections 6 and 9](#9-a-consistent-path-for-humans-and-ai-agents).        |
| Are the two games fully integrated into tests, lint, CI/CD and PRs at the same standard? | **Engine code: yes** (100% line coverage, mutation scope, contract suite, golden hash). **UI code: mostly.** **Process (PR template, floors, scaffolding, per-game e2e): no.** See [section 8](#8-testing-cicd-and-pr-integration-scorecard). |
| Are follow-up PRs needed before game three?                                              | Yes. Five small safety-net PRs (wave M0) and six consolidation PRs (wave M1). See [section 10](#10-roadmap-follow-up-prs-before-game-number-three).                                                                                           |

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

**Fix (M2.1).** `src/engine/minigames/kit/`, inside the same lint and depcruise perimeter:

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

---

## 5. SOLID and DRY scorecard

| Principle                 | Engine half                                                                        | Integration and UI half                                                                                                                              | Grade |
| ------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| **S**ingle Responsibility | Sims do one thing. `replay`, `run`, `bind` are small and focused.                  | A binding mixes config generation, oracle pilot and outcome policy (`lander.binding.ts` is 223 lines). Containers mix runner glue and submit policy. | B     |
| **O**pen/Closed           | Adding a game to `MINIGAMES` needs no change to the reducer's judge path.          | Phase sets, log text, HUD, bot and tick handling are edited per game (F-03, F-12).                                                                   | D     |
| **L**iskov Substitution   | Every binding must pass the same contract suite. This is Liskov enforced by tests. | UI components are not substitutable: no common interface (F-06).                                                                                     | B     |
| **I**nterface Segregation | `MinigameSim` is small and sharp.                                                  | `MinigameBinding` serves the reducer (`judge`, outcomes), the bot (`solve`) and docs (`transitions`) in one object, and ships the oracle to players. | C     |
| **D**ependency Inversion  | `FrameSource` and `advanceFixedSteps` are injected; sims depend on nothing.        | Containers import concrete `configFor` and sims. The e2e clock monkey-patches `requestAnimationFrame` instead of injecting a `FrameSource`.          | B     |
| **DRY**                   | One run rule, one replay, one contract suite, one generated diagram.               | The duplications in F-06 and F-12; 11 hand-kept phase sets; per-game `describe*` branches.                                                           | C     |

---

## 6. Target architecture

Design goal: **adding a minigame is a small, mostly generated, compiler-checked change that cannot touch unrelated game rules.**

```mermaid
flowchart TB
  subgraph E["src/engine (pure, deterministic)"]
    KIT["minigames/kit<br/>rng32, fixed, trig, vec, collide"]
    SIM2["GAME.sim.ts"]
    DEF["GAME.binding.ts<br/>MinigameDef v2: params, budgets, archetype, outcomes"]
    REG2["registry.ts"]
    TRAITS["phaseTraits.ts<br/>PHASE_TRAITS"]
    APPLY["applyOutcome<br/>closed Effect vocabulary"]
  end
  subgraph U["UI layers"]
    UIS["MINIGAME_UIS<br/>MinigameUi per kind"]
    HOST["MinigameHost<br/>run, finish policy, outcome, assist dock"]
    CHROME["components/elements<br/>Briefing, Outcome, AssistDock"]
    RUNNER["useMinigameRunner<br/>budget, finish-once, runKey"]
    GAMEUI["components/minigames/GAME/*"]
  end
  KIT --> SIM2 --> DEF --> REG2
  REG2 --> TRAITS
  REG2 --> APPLY
  REG2 --> UIS
  UIS --> HOST --> RUNNER
  HOST --> CHROME
  UIS --> GAMEUI
```

### 6.1 `MinigameDef` v2 (engine)

```ts
interface MinigameDef<C, S extends SimState, I, P> {
  readonly kind: MinigameKind;
  readonly phase: GamePhase; // checked against PHASE_TRAITS.minigame
  readonly archetype: 'INTERRUPT' | 'GATE' | 'ACTIVITY' | 'MODIFIER';
  readonly clock: 'WORLD_RUNS' | 'FROZEN'; // explicit time policy
  readonly assistThreshold: number;
  readonly sim: MinigameSim<C, S, I>; // adds inputBudget and optional invariants
  readonly configFor: (key: string, params: P) => C;
  readonly outcomes: { win: Outcome; lose: Outcome };
}
// Split by consumer (Interface Segregation): the reducer sees `MinigameRules`;
// `solve` (which may become a heavy search for skill games) lives in a `MinigameOracle`
// imported only by playkit/autopilot and tests, so it stays out of the player bundle.
```

### 6.2 `MinigameUi` and one host (UI)

```tsx
interface MinigameUi<C, S extends SimState, I> {
  readonly sim: MinigameSim<C, S, I>;
  readonly configFor: (key: string, params: unknown) => C;
  readonly finish: 'AUTO_SUBMIT' | 'CONFIRM'; // today a per-container accident
  readonly presentation: {
    hudTitle: string;
    phaseLabel: string;
    briefing: ReactNode;
    logLine: (result: MinigameResult) => string;
  };
  readonly View: ComponentType<MinigameViewProps<C, S>>; // pure render of state and config
  readonly useControls: (input: (raw: readonly number[]) => void, enabled: boolean) => Controls;
}

function MinigameHost({ active, dispatch, frames }: HostProps) {
  const ui = MINIGAME_UIS[active.kind];
  const runner = useMinigameRunner({ ...ui, runKey: active.key, onFinish });
  // owns: briefing -> flying -> outcome, submit policy, AssistDock (always rendered), abort
}
```

The _Container/Presentational_ split stays; the container becomes generic. `View`, `useControls` and the painter remain per game, in a per-game folder.

### 6.3 Vertical slices on the UI side

```text
src/components/minigames/
  kit/            MinigameHost, Briefing, Outcome, AssistDock   (built from components/elements)
  signalJammer/   View, Oscilloscope, controls, view-model helpers, story
  lander/         View, Canvas, Thrusters, Telemetry, draw, story
```

This keeps the layer boundaries (components never import game logic; `hooks/` and `lib/` stay below) while letting a person or an agent open one folder per game. It is a lightweight take on **Feature-Sliced Design**.

### 6.4 What adding game number three looks like afterward

| Step                                                                       | Files                             | Guard                                                                   |
| -------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------- |
| Write the design brief                                                     | `docs/minigames/briefs/KIND.md`   | Brief lint (front matter must equal the registry values)                |
| Engine trio: types, sim, binding (generated skeleton)                      | `src/engine/minigames/game.*`     | Determinism lint, closed-sim depcruise, contract suite, golden hash     |
| One line each: `MinigameKind`, `MINIGAMES`, a `PHASE_TRAITS` row           | 3 files                           | Compiler (`satisfies Record<...>`), persistence round-trip test         |
| UI slice: `View`, controls, painter, story, one `MINIGAME_UIS` line        | `src/components/minigames/game/*` | Compiler, UI contract test, Storybook axe audit (prefix `03-minigames`) |
| Generated, not written: log lines, HUD title, bot step, dock, outcome flow | none                              | n/a                                                                     |
| Re-record golden hash with a `DECISIONS.md` row                            | 2 files                           | Guard: golden change requires a decision row                            |

That is roughly a dozen hand-written files plus a few one-line registrations, instead of the 44 files (29 edited, 15 new) the Lander needed. Every omission is a red build or a red fitness test, not a silent defect.

### 6.5 Phase per game, or one `MINIGAME` superstate?

A statechart-style `MINIGAME` parent phase with the active kind as a child would remove per-game phase literals entirely. I recommend **not** doing this yet. With `PHASE_TRAITS` and `presentation` in place, one extra phase costs one literal and one table row, both compiler-checked. A superstate would change saves, logs, e2e fixtures and the existing HUD copy for no extra safety. Revisit at about eight games, using the _strangler fig_ approach (new games first, old ones migrated last). See [section 11](#11-decisions-the-owner-needs-to-make).

---

## 7. Codifying it: lint rules, static checks and fitness tests

The repository already treats architecture as testable (`boundaries`, depcruise, `architecture.test.ts`, the guards ratchet). These are _fitness functions_ in the sense of _Building Evolutionary Architectures_. The following extend that practice to minigames. IDs are for tracking.

| ID   | Type                       | Rule                                                                                                                                                                                                              | Closes           |
| ---- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| G-01 | ESLint                     | Directory-scoped determinism block over `src/engine/minigames/**` with shared ban lists (code in F-02). Adds `navigator`, `toLocaleString`, `fetch`                                                               | F-02             |
| G-02 | ESLint unit test           | "Lint the linter": run each probe snippet from F-02 through ESLint's `Linter` and assert the exact rule fires                                                                                                     | F-02 regressions |
| G-03 | depcruise                  | `minigame-sim-closed` matches nested paths; `minigame-kit-closed` (kit imports constants and types only); only `registry.ts` and `app/` may import `*.binding.ts`                                                 | F-02, F-06       |
| G-04 | ESLint scope               | Widen `no-raw-html-controls-in-screens` to `src/components/**` minus `elements/` and `ui/`                                                                                                                        | F-15             |
| G-05 | ESLint                     | `no-restricted-globals` for `requestAnimationFrame`, `setTimeout`, `setInterval` in `src/components/**`, `src/app/**` and the minigame hooks; only `lib/frameSource.ts` may call rAF (UI never owns a game timer) | F-06             |
| G-06 | Fitness test               | Every `GamePhase` passes `toValidPersistedRun`; every registry `kind` is accepted by `isValidMinigamesState`                                                                                                      | F-01             |
| G-07 | Fitness test               | Registry completeness: every `MinigameKind` has a binding, a `MINIGAME_UIS` entry, a story in `03-Minigames`, a brief in `docs/minigames/briefs`, and a `PHASE_TRAITS.minigame` row                               | F-06, F-10       |
| G-08 | Ratchet (`scripts/guards`) | Counters that may only fall: `Set<GamePhase>` literals outside `phaseTraits.ts`, string literals of a `MinigameKind` outside the registry, bindings and tests                                                     | F-03, F-12       |
| G-09 | Contract additions         | See below                                                                                                                                                                                                         | F-04, F-09       |
| G-10 | Guard script               | A change to `MINIGAME_GOLDEN_HASH` must come with a changed row in `docs/starbot/DECISIONS.md` (the constant's own comment demands "say why in the PR"; make the machine check it)                                | F-09             |
| G-11 | Coverage thresholds        | `vite.config.ts`: `src/engine/minigames/**` 98% lines and 90% branches; `src/components/minigames/**` and `src/hooks/useMinigame*` 90% lines                                                                      | F-09             |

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

| Gate                                                       | Signal Jammer | Mining Probe Lander  | Automatic for game 3? | Notes                                                                                                                 |
| ---------------------------------------------------------- | :-----------: | :------------------: | :-------------------: | --------------------------------------------------------------------------------------------------------------------- |
| Sim unit tests                                             |      ✅       |          ✅          |          ❌           | Hand-written per game                                                                                                 |
| Binding tests (config, oracle)                             |      ⚠️       |          ✅          |          ❌           | Jammer binding has no dedicated test; contract covers it                                                              |
| Shared contract suite (7 checks)                           |      ✅       |          ✅          |          ✅           | Registry-driven                                                                                                       |
| Golden hash in Node                                        |      ✅       |          ✅          |          ✅           | Registry-driven                                                                                                       |
| Golden hash in Chromium and WebKit                         |      ✅       |          ✅          |          ✅           | No Firefox                                                                                                            |
| Generated transition diagram, kept in sync by test         |      ✅       |          ✅          |          ✅           | `docs/minigames/TRANSITIONS.md`                                                                                       |
| Reducer session semantics                                  |      ✅       |          ⚠️          |          ❌           | `gameStateMachine.minigames.test.ts` is Jammer-only; Lander covered in `invariants` and `binding` tests               |
| Fuzz (`MINIGAME_SUBMIT`, `MINIGAME_ASSIST`) and invariants |      ✅       |          ✅          |          ⚠️           | Action-level, generic                                                                                                 |
| Headless endgame bot plays it                              |      ✅       |          ✅          |          ✅           | Via `solve` oracle                                                                                                    |
| Component and hook tests                                   |      ✅       |          ⚠️          |          ❌           | No `LanderContainer` or `MiningProbeLanderScreen` test; `LanderThrusters` 66.7% lines (covered via `App.phases.test`) |
| Storybook story plus axe audit                             |      ✅       |          ✅          |          ✅           | Audit matches prefix `03-minigames`, so new stories are enrolled; nothing forces the story to exist                   |
| Browser journeys                                           |  win, assist  | crash, assist, abort |          ❌           | Lander has no win-by-play journey; each game hand-writes its journeys                                                 |
| Layout and geometry audit                                  |      ✅       |          ✅          |          ⚠️           | Needs a phase fixture and `holdMinigameClock` edit per game                                                           |
| ESLint determinism                                         |      ⚠️       |          ⚠️          |          ⚠️           | Holes in F-02                                                                                                         |
| Layer boundaries and depcruise                             |      ✅       |          ✅          |          ✅           | Sims are closed                                                                                                       |
| Elemental-UI rule                                          |      ✅       |          ⚠️          |          ⚠️           | `components/lander/` unguarded (F-15)                                                                                 |
| Mutation testing (advisory)                                |      ✅       |          ✅          |          ✅           | `src/engine/**` is in scope automatically                                                                             |
| Diff coverage (85%)                                        |      ✅       |          ✅          |          ✅           | Global gate                                                                                                           |
| Per-folder coverage floor                                  |      ❌       |          ❌          |          ❌           | Only `playkit` and `starbot` have one (G-11)                                                                          |
| Bundle budget                                              |      ✅       |          ✅          |          ⚠️           | 217 of 350 KB; no per-chunk budget (F-13)                                                                             |
| Save compatibility                                         |      ⚠️       |          ⚠️          |          ❌           | F-01                                                                                                                  |
| PR template and audit skill                                |      ❌       |          ❌          |          ❌           | No minigame section; `pr-audit-handoff` has no minigame step                                                          |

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
2. **Generate the skeleton.** `npm run new:minigame -- --kind MY_GAME --archetype GATE` writes the engine trio, test files already wired to the contract, the UI slice, a story, an e2e journey stub, the brief, and the one-line registrations. A small Node script with template files adds no dependency (D-017).
3. **A skill for agents.** `.claude/skills/new-minigame/SKILL.md`, mirrored in `.agents/skills/`: when to use it, the decision tree (archetype, clock), the reference exemplars (Signal Jammer for discrete input, Lander for held input), the **anti-exemplars** (what not to copy), the fast check command, and the definition of done. Add a "Minigame" step to `pr-audit-handoff` that prints a generated _Minigame Footprint_ table (files by layer, contract result, golden delta, balance report) into the Code Review Bundle.
4. **Fast local loop.** `npm run minigames:check` runs ESLint on the minigame folders, `depcruise`, the minigame, golden, persistence and architecture tests, and the UI contract. Target: under 60 seconds.
5. **Playtest by oracle.** Replace the `requestAnimationFrame` monkey-patch in `holdMinigameClock` with an injected `FrameSource` (a React context, or `?frames=manual` in test builds). Then one generic Playwright journey, parameterized over `MINIGAMES`, can hold a manual clock, feed the oracle's log through each game's real controls (a per-game `drive(page, input)` adapter in `tests/e2e/drivers/`, with a fitness test that every registry kind has one), and assert the win lands in the right phase. That closes the missing win-by-play journey for every game at once.
6. **Human gate.** The PR template gets a conditional "New minigame" block: brief linked, balance report attached, human playtest note (touch ergonomics, readability at 390 px), golden-hash decision row.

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

---

## 10. Roadmap: follow-up PRs before game number three

Effort: **S** is under half a day, **M** one to two days, **L** three to five. Each PR is small, independently reviewable and keeps the existing behavior.

```mermaid
flowchart LR
  subgraph M0["Wave M0: safety nets (independent)"]
    P01["M0.1 persistence"]
    P02["M0.2 lint holes"]
    P03["M0.3 runner and budget"]
    P04["M0.4 docs and templates"]
    P05["M0.5 guards and floors"]
  end
  subgraph M1["Wave M1: consolidate (sequential)"]
    P11["M1.1 PHASE_TRAITS"]
    P12["M1.2 generic engine plumbing"]
    P13["M1.3 typed params"]
    P14["M1.4 declarative outcomes"]
    P15["M1.5 UI registry and host"]
    P16["M1.6 parameterized tests"]
  end
  subgraph M2["Wave M2: scale (as games 3 to 6 land)"]
    P21["M2.1 game-math kit"]
    P22["M2.2 generator and skill"]
    P23["M2.3 lazy UI chunks"]
    P24["M2.4 oracle autoplay e2e"]
    P25["M2.5 soak, perf, repro logs"]
    P26["M2.6 registry doc and CI job"]
  end
  P01 --> P11
  P02 --> P21
  P11 --> P12 --> P14 --> P15 --> P16
  P13 --> P14
  P16 --> P22
  P15 --> P23
  P15 --> P24
```

### Wave M0: safety nets (do first; nothing here changes gameplay)

| PR   | Scope                                                                                                                                                                                                               | Closes     | Effort |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| M0.1 | Derive `VALID_PHASES` from an exhaustive record; validate `minigames` state; fitness test G-06; document that kinds are append-only                                                                                 | F-01       | S      |
| M0.2 | Directory-scoped determinism block (G-01), lint-the-linter test (G-02), depcruise nested globs and kit rule (G-03), widen the elemental-UI rule (G-04)                                                              | F-02, F-15 | M      |
| M0.3 | `useMinigameRunner`: finish-once ref, `runKey` reset. `MinigameSim.inputBudget` plus runner enforcement and a truncate-not-lose decision; contract checks for budget                                                | F-04, F-11 | M      |
| M0.4 | `docs/minigames/README.md` (golden path, checklist, exemplars, anti-exemplars), brief template, fix the `registry.ts` comment and the stale `ACCEPT_D100_ROLL` comment, PR template block, a pointer in `CLAUDE.md` | F-10, F-12 | S      |
| M0.5 | Coverage floors (G-11), ratchet counters (G-08), golden-needs-decision guard (G-10), `npm run minigames:check`                                                                                                      | F-09       | M      |

### Wave M1: consolidate the seams (before game number three)

| PR   | Scope                                                                                                                                                                                                                                         | Closes     | Effort |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| M1.1 | `PHASE_TRAITS` table; derive `BODY_PHASES`, `SURFACE_PHASES`, `ROUTE_LOCKED_PHASES`, `TRAVEL_ARRIVAL_PHASES`, `VALID_PHASES`; add `isMinigamePhase` and `bindingForPhase`                                                                     | F-03       | M      |
| M1.2 | Generic engine plumbing: one tick re-arm via `bindingForPhase`; a generic `MINIGAME_ABORT` (old `ABORT_LANDING` and `PIRATE_BREACH` stay as aliases); remove the `'SIGNAL_JAMMER'` defaults; add `archetype` and `clock`                      | F-07, F-12 | M      |
| M1.3 | Typed `params` on `ActiveMinigame`, `configFor(key, params)`, typed `lastResult.subject`, one-time save migration, delete the regex                                                                                                           | F-05       | M      |
| M1.4 | Declarative `outcomes` plus `applyOutcome` and the `Effect` vocabulary; `presentation` metadata drives HUD title, phase label, log lines and bot steps; delete `describeJamResult` branches and `decideJammer` and `decideLander` duplication | F-07, F-12 | L      |
| M1.5 | `MinigameUi`, `MINIGAME_UIS`, `MinigameHost`, shared `AssistDock`, `Outcome`, `Briefing`; migrate Jammer then Lander into `components/minigames/<game>/`; one `FrameSource` provider                                                          | F-06       | L      |
| M1.6 | Parameterize the reducer session tests and the e2e journeys over `MINIGAMES`; UI contract test (G-07); meta-tests with bad-sim fixtures; contract additions (G-09)                                                                            | F-09       | M      |

### Wave M2: scale (alongside games three to six)

| PR   | Scope                                                                                                                                                                                            | Closes     | Effort |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| M2.1 | Deterministic kit (`rng32`, `fixed`, `trig`, `vec`, `collide`); move the Lander's `roundDiv` into it                                                                                             | F-08       | M      |
| M2.2 | Scaffold generator, brief lint, `new-minigame` skill (mirrored), `pr-audit-handoff` minigame step                                                                                                | F-10       | M      |
| M2.3 | Lazy-loaded game UIs behind `MINIGAME_UIS`, per-chunk bundle budget in `check-bundle-budget.mjs`                                                                                                 | F-13       | M      |
| M2.4 | Oracle-autoplay Playwright journey; replace the rAF monkey-patch; optional Firefox in the determinism job                                                                                        | F-09       | M      |
| M2.5 | Nightly solvability soak and replay-cost budget; bounded ring of recent submit logs in the diagnostic bundle                                                                                     | F-09, F-14 | M      |
| M2.6 | Generated `docs/minigames/REGISTRY.md` (kind, phase, archetype, budgets, assist threshold, balance), plus a fast required "Minigame Contract" CI job running the determinism spec on all engines | F-10       | S      |

M0 and M1.1 to M1.3 are the minimum before a third game starts. M1.4 to M1.6 should land before the third game merges. M2 can ride along with games three to six.

---

## 11. Decisions the owner needs to make

Each has a recommendation. Record the answers as new rows in `docs/starbot/DECISIONS.md`.

| #   | Decision                                                        | Recommendation                                                                                                                                                                                                                                         |
| --- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | One `GamePhase` per game, or one `MINIGAME` superstate?         | Keep one per game; add `PHASE_TRAITS` now; revisit near eight games and migrate new games first                                                                                                                                                        |
| 2   | Is a `solve` oracle mandatory for skill-heavy games?            | Mandatory for the bot, but allow a _reference bot with a proven win rate_; the bot takes the assist when the reference bot's odds are below 100%                                                                                                       |
| 3   | One global 60 Hz step, or a per-sim rate?                       | Keep 60 Hz for all (YAGNI); record it as a decision so nobody adds a second rate casually                                                                                                                                                              |
| 4   | Over-budget input log: truncate or lose?                        | Truncate to the budget and judge it; never lose silently                                                                                                                                                                                               |
| 5   | World clock while a minigame is on screen                       | Decide per archetype; recommend `WORLD_RUNS` for interrupts and gates (current behavior), `FROZEN` for optional activities                                                                                                                             |
| 6   | Finish policy: auto-submit or wait for Continue                 | Auto-submit at finish, then show the outcome. Today the Lander waits for Continue, which opens a crash-then-reload window with no cost (F-07). A reload mid-flight also restarts the same seeded course; treat that as a free practice run or block it |
| 7   | Add Firefox (SpiderMonkey) to the cross-engine determinism job? | Yes, in the fast "Minigame Contract" job only; cost is small and the guarantee is the core promise                                                                                                                                                     |
| 8   | Lazy-load game UIs?                                             | Yes after M1.5; sims stay eager; confirm PWA precache keeps offline play                                                                                                                                                                               |
| 9   | Retention of `attempts` counters                                | Bounded by lanes and bodies today; with dozens of games define a per-game scope and a prune policy before the save grows                                                                                                                               |
| 10  | Ship oracles to players?                                        | Move heavy solvers to `playkit` and tests when the first search-based oracle appears; harmless for the two current ones                                                                                                                                |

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
| Feature-Sliced Design (vertical slices)                         | `components/minigames/<game>/`                                             | <https://feature-sliced.design/>                                                                                            |
| Container / Presentational; Humble Object                       | Containers and painters; `MinigameHost` and `View`                         | Dan Abramov (2015); Meszaros, <http://xunitpatterns.com/Humble%20Object.html>                                               |
| React: reset state with `key`; effects                          | F-11, `runKey`                                                             | <https://react.dev/learn/preserving-and-resetting-state>, <https://react.dev/learn/you-might-not-need-an-effect>            |
| React: external subscriptions                                   | `onStep` observer; candidate for `useSyncExternalStore` if HUD state grows | <https://react.dev/reference/react/useSyncExternalStore>                                                                    |
| TypeScript: discriminated unions, exhaustiveness, `satisfies`   | `ActiveMinigame`, `PHASE_TRAITS`, `MINIGAME_UIS`                           | <https://www.typescriptlang.org/docs/handbook/2/narrowing.html>, TypeScript 4.9 `satisfies`                                 |
| Parse, don't validate; make illegal states unrepresentable      | `normalizeLog`, typed `params`, `isValidMinigamesState`                    | Alexis King, <https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/>; Yaron Minsky                            |
| Property-based and mutation testing; test oracles; meta-testing | contract suite, Stryker, bad-sim fixtures                                  | <https://fast-check.dev/>, <https://stryker-mutator.io/>                                                                    |
| Accessibility                                                   | Section 9.3                                                                | <https://www.w3.org/TR/WCAG22/>, <https://gameaccessibilityguidelines.com/>                                                 |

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
