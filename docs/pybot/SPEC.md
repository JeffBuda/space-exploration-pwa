# PyBot architecture and runtime spec

Tags follow [README.md](README.md#provenance-tags-used-in-these-files). Decision ids are in
[DECISIONS.md](DECISIONS.md).

## 1. Layers

```mermaid
flowchart TB
  engine["src/engine<br/>reducer, GameState, command registry (0b)"]
  playkit["src/playkit<br/>observe(), intent ledger"]
  pybot["src/pybot (pure)<br/>grammar, Check, VM, host, runner"]
  ide["src/pybot-ide (UI, own build)<br/>CodeMirror, state viewer"]
  game["src/game<br/>gameReducer composition root"]
  driver["src/hooks/pybotDriver.ts (Phase 8)"]
  ui["Comms tab, Star Map pill (Phase 8)"]
  playkit --> engine
  pybot --> playkit
  pybot --> engine
  ide --> pybot
  ide --> game
  driver --> pybot
  driver --> game
  ui --> driver
```

- `src/pybot/` is **pure** [Proposed, PB-016]: no React, DOM, `Date`, `Math.random`, timers, storage or
  runtime npm package. It imports engine types, constants and the command registry, `src/playkit`
  read models and the `lookup`/`noop` helpers. It receives the reducer as a parameter, as
  `driveAutoBot` does, so it never imports `src/game` or `src/minigames`.
- `src/pybot-ide/` is the only place that uses React, CodeMirror and storage. It is its own Vite build
  ([IDE.md](IDE.md)).
- Until Phase 8, **nothing outside `src/pybot*` imports PyBot**, and nothing in `src/pybot*` is imported by
  the game. A CI guard and lint rules enforce both ([SAFETY.md](SAFETY.md#scope-guard)).

## 2. The run contract

A **script** is Python text. The host executes it as follows each run:

1. Top-level statements execute once, from the top. Only `import`, `def` and constant assignments belong
   there [Owner, PB-133].
2. The host then calls `main()` with no arguments.
3. `main()` returns **a command or `None`** [Owner, PB-015]. Anything else is a fault
   (`main() must return a command or None`).
4. Local and top-level variables are fresh every run. Only `memory` and the RNG state survive
   [Owner, PB-051].

Globals available to every script (fields in [API.md](API.md)): `ship`, `system`, `universe`, `market`,
`contracts`, `loans`, `probes`, `codex`, `finances`, `clock`, `minigame`, `legal`, `memory`. All but
`memory` are read-only records.

A command such as `warp()` is a **value** built by a host function. Building one has no effect. Only the
returned command is considered, which is why "one command per run" needs no special enforcement.

## 3. When a script runs

A run happens when PyBot is ACTIVE and any of these is true [Owner, PB-020]:

| Trigger            | Rule                                                                                         |
| ------------------ | -------------------------------------------------------------------------------------------- |
| Fingerprint change | `fingerprint(state)` differs from the fingerprint stored at the previous run                 |
| Heartbeat          | `elapsedSeconds >= nextHeartbeatAtSeconds`; default every 10 game-seconds [Proposed, PB-022] |
| Offline wake       | `offlineSeconds > 0` after the offline resolver ran [Owner, PB-024]                          |

And never more than once per distinct `elapsedSeconds` value [Proposed, PB-021]. This is AutoBot's
`evaluatedAt` guard. It stops two commands that undo each other from looping inside one instant, and it
means a chain of commands advances at the tick cadence (4 per second in timed phases, 1 per second in idle
ones).

### The fingerprint [Proposed]

A canonical string of the decision-relevant state, hashed to 53 bits and compared for equality:

| Included                                                                                          | Excluded (change continuously or only cosmetically)                         |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `gamePhase`, `currentLocationId`, hop present and `toNodeId`, `selectedBodyId`, `miningElement`   | `elapsedSeconds`, `hop.remainingSeconds`, `miningProgressSeconds`           |
| `floor(currentEnergy)`, `floor(credits)`                                                          | fractional energy, `pendingMaintenanceCredits`, `maintenanceElapsedSeconds` |
| `cargo`, `activeRoute`, `savedCourse`                                                             | per-contract `remainingSeconds` (the heartbeat sees them)                   |
| scanned body and system ids, revealed node count, charted edge count                              | map viewport, drawer state, `systemMenuOpen`, `debugConsoleOpen`            |
| probe inventory, active probe ids, retired-probe notice id                                        | `ambushTriggeredThisLeg`                                                    |
| active contract ids, expired notice count, active loan ids, financial alert count                 |                                                                             |
| active minigame kind and attempt, whether a result is pending, `lastDiscovery` present, end state |                                                                             |

Mining accrues one unit per cycle, so cargo changes every cycle and each cycle triggers a run. Energy
regenerates continuously but only the whole-unit crossings trigger.

### Canonical clock for tests and the IDE [Proposed]

Headless runs advance with the same cadence the UI uses (`tickCadenceMs`: 250 ms timed, 1000 ms idle),
so a script's behaviour is the same in the IDE and on a device. A fast-forward that uses one large `TICK`
to the next event is allowed only where tick-invariance tests prove it gives the same fingerprint trace.

## 4. A run, step by step

```text
step(state, pybot, deps)                       // pure; deps = { reduce, registry, program }
  if pybot.mode != ACTIVE                       -> nothing
  if state.autobot.mode == ACTIVE               -> PAUSE ("AutoBot is active")
  if state.elapsedSeconds == pybot.lastRunAt    -> nothing
  fp  = fingerprint(state)
  due = fp != pybot.lastFingerprint
        or state.elapsedSeconds >= pybot.nextHeartbeatAt
        or pybot.offlineSeconds > 0
  if not due                                    -> nothing
  view    = project(state)                      // frozen, fog-safe, lazy records
  outcome = vm.run(program, view, pybot.memory, pybot.rng, PYBOT_LIMITS)
  if outcome.fault                              -> FAULT; memory and RNG unchanged (rollback)
  command = outcome.returned                    // Command | None
  if command != None
    actions = registry.plan(command, observe(state))   // payloads built by the engine
    if actions is empty or changedNothing(state, reduceAll(state, actions))
                                                -> FAULT CommandRejected, memory unchanged
  commit = { memory, rng, lastFingerprint: fp, lastRunAt: state.elapsedSeconds,
             nextHeartbeatAt: state.elapsedSeconds + HEARTBEAT, offlineSeconds: 0,
             counters, consoleLines }
  return { actions, commit }
```

Notes:

- `lastFingerprint` is the fingerprint **before** the command. The command then changes the state, so the
  fingerprint differs on the next evaluation and the next run follows. A `None` run leaves the state
  alone, so no run follows until something changes or the heartbeat fires.
- A command that would change nothing is a fault, never a silent no-op. That is how a script that keeps
  asking for something illegal gets stopped.
- The command is validated when the run **ends**, and the fault names the line that built it. Raising at
  the moment of the call is reserved for the `try/except` ladder step [Owner, PB-033].
- Heartbeat runs that return `None` and leave memory unchanged are not logged and do not mark the save dirty.

### Sequence of one command

```mermaid
sequenceDiagram
  participant Clock as TICK / offline resolver
  participant Hook as pybotDriver hook
  participant Runner as src/pybot runner
  participant VM
  participant Reg as command registry
  participant Red as gameReducer
  Clock->>Red: TICK
  Red-->>Hook: new GameState
  Hook->>Runner: step(state, pybot)
  Runner->>VM: run(main, view, memory)
  VM-->>Runner: command, memory'
  Runner->>Reg: plan(command, observe(state))
  Reg-->>Runner: actions (engine-built payloads)
  Runner->>Red: shadow reduce, changedNothing?
  Runner-->>Hook: actions + commit
  Hook->>Red: dispatch actions, then commit
```

## 5. Commands, minigames and hazards

- Scripts call **player verbs** only [Owner, PB-011]. The registry says which verbs, and the engine's
  `plan()` builds each payload from state, so a script never supplies a cost, price, quantity of
  minted cargo, or time ([API.md](API.md)).
- `legal` is a read-only list of the command names that would be accepted right now, built from the same
  `legal(obs)` functions. `if "warp" in legal: return warp()` is the safe pattern.
- **Minigames** [Owner, PB-030]: when `minigame.active` is set and no result is pending, the script returns
  `assist()`, which settles the game with the existing seeded d100 roll. When a result is pending, it
  returns `acknowledge_result()`. PyBot never submits a play log. The roll may fail; a failed scan,
  landing or ambush has the same consequence as for a human who used Assist.
- **Hazards**: a pirate ambush is a minigame (assist), and a lost ambush lands in `PIRATE_LOSS`, where the
  script returns `acknowledge_toll()`. Because PyBot runs in every phase, no phase needs special pause
  logic [Draft, D-10 corrected].
- `INSTALL_GATE` and `END_GAME`: PyBot is ACTIVE only after install, and moves to ENDED at `END_GAME`
  [Owner, PB-131].

## 6. Faults

| Kind                                                                     | Source                             |
| ------------------------------------------------------------------------ | ---------------------------------- |
| `TypeError`, `ValueError`, `ZeroDivisionError`, `KeyError`, `IndexError` | script bug                         |
| `NameError`, `OverflowError`, `RecursionError`                           | script bug or limit                |
| `BudgetExceeded`, `AllocationLimit`, `MemoryLimit`                       | resource limit                     |
| `MemoryTypeError`                                                        | non-JSON value written to `memory` |
| `CommandRejected`                                                        | command would change nothing       |
| `ReturnTypeError`                                                        | `main()` returned something else   |

On a fault [Owner, PB-031]:

1. The run is **rolled back**: its memory writes, RNG draws and command are discarded.
2. PyBot enters FAULT. It never retries by itself, because a fault is a pure function of
   `(state, memory, source)` and would repeat.
3. A structured entry goes to the PyBot console and one line to the Captain's Log: kind, message, file
   line and column, call stack, and the memory keys with their sizes. The whole memory dump is behind the
   clipboard button, never in the log ring.
4. The editor highlights the offending line. Resume (after an edit) or Deactivate clears it.

### Safe-idle table (what a halted PyBot leaves behind) [Proposed]

| Phase                                             | While PyBot is halted                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `STAR_SYSTEM_HUB`, `SPACEPORT_*`, `ORBITING_BODY` | Ship stays. Hourly maintenance and loan payments **keep billing**; the pill shows FAULT.                                  |
| `IN_TRANSIT`                                      | The hop completes on the clock; the ship arrives and waits.                                                               |
| `LANDED_MINING`                                   | Mining continues and cargo accrues until the player or PyBot acts.                                                        |
| `MINIGAME` (active or result pending)             | Waits for a human. Verified in the engine: `TICK` has no logic for these phases, so nothing times out [Verified, PB-149]. |
| `PIRATE_LOSS`                                     | Waits for acknowledgement.                                                                                                |
| `END_GAME`                                        | Terminal; PyBot is ENDED.                                                                                                 |

The first row is the main cost of a fault: money keeps draining. Mitigations are the always-visible pill
and a later "limp mode" ([ROADMAP.md](ROADMAP.md)).

## 7. State and persistence

```ts
interface PyBotState {
  readonly mode: 'IDLE' | 'ACTIVE' | 'PAUSED' | 'FAULT' | 'ENDED';
  readonly scriptId: string;
  readonly scriptName: string;
  readonly source: string; // snapshot, at most 32 KB
  readonly languageVersion: number;
  readonly memory: JsonObject; // at most 64 KB serialised
  readonly rng: { readonly state: readonly number[]; readonly index: number }; // 624 words + index
  readonly lastFingerprint: string;
  readonly lastRunAtSeconds: number | null;
  readonly nextHeartbeatAtSeconds: number;
  readonly offlineSeconds: number;
  readonly wakeAtSeconds: number | null; // reserved for the later wake_in
  readonly fault: PyBotFault | null;
  readonly counters: { readonly runs: number; readonly commandsSent: number };
}
```

- **During Phases 1 to 7** this lives in the IDE or test session next to a forked `GameState`. It is not
  part of `GameState`, so the save format and the mobile game do not change.
- **In Phase 8** it becomes `GameState.pybot`, defaulting to IDLE, with a `withPybotDefaults` migration
  modelled on `src/lib/autobotSave.ts`. A run is applied as one compound action
  `PYBOT_STEP { commit, action? }` so the command and the commit land together [Proposed].
- **Library**: named scripts in their own IndexedDB store, outside any run [Owner, PB-061]. It holds the
  starter templates and survives `RESET_NEW_RUN`. **Activate** copies a script's source into
  `PyBotState.source` with `languageVersion`; later edits do not affect the running copy until the
  player activates again, and memory is kept unless Reset is chosen [Owner, PB-062].
- **Console**: a separate IndexedDB ring (200 lines) so script chatter cannot evict real game history
  [Owner, PB-064]. The Captain's Log gets one line per command and per fault.
- **Save size**: about 32 KB source + 64 KB memory + 7 KB RNG at most, written by the existing save
  scheduler. Phase 8 measures the effect on save time.

## 8. Arbitration and modes

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> ACTIVE: Activate (Check passes)
  ACTIVE --> PAUSED: captain override or AutoBot starts
  PAUSED --> ACTIVE: Resume
  ACTIVE --> FAULT: any fault
  FAULT --> ACTIVE: edit, Activate again, or Resume
  ACTIVE --> ENDED: END_GAME
  ACTIVE --> IDLE: Deactivate
  PAUSED --> IDLE: Deactivate
  FAULT --> IDLE: Deactivate
```

- Only one of AutoBot and PyBot may be ACTIVE [Owner, PB-025]. Starting either pauses the other. The UI and StarBot **ask first** and the engine itself never refuses: it pauses the other bot, so headless tests need no UI [Owner, PB-141].
- **Captain override**: any manual or StarBot gameplay action pauses PyBot. In Phase 8 the reducer enforces
  this itself: a gameplay action that is not inside a `PYBOT_STEP` pauses PyBot. Passive actions (`TICK`,
  overlays, dismissals) do not [Proposed]. A human time-skip tap is passive and does not pause PyBot; PyBot's own `skip_time` is part of its run [Owner for the verb, PB-130; Proposed for the passive tap].

## 9. Performance

- Target: a worst-case run at the full 10,000-instruction budget in under 10 ms on an iPhone-class CPU.
  Phase 2 benchmarks this and tunes the cost table.
- Projection is **lazy**: records build their fields when first read, and each entity materialised is
  charged against the allocation budget. A script that never touches `universe` never pays for it.
- At the default heartbeat the idle cost is about 360 runs per game-hour.
- No wall-clock watchdog exists in `src/pybot` (no `Date`). The IDE adds one at the UI layer, and the
  game relies on instruction counting.

## 10. Future: programmable entities (Phase 9)

Direction only [Owner, PB-151]. Today PyBot drives the player's ship, and that is all this spec describes.
Phase 9 reuses the same VM, language, Check and sandbox to run programs for other entities: enemy NPCs, space
probes and automated mining operations. Story S9-1 turns the points below into an approved design; nothing here
is built until then.

- **One VM, many programs.** The language does not change per entity. Each entity class adds a registry entry
  (its projection, its allowed commands, its trigger fingerprint and its budgets), as `COMMANDS` does for the ship.
  Commands stay default deny (PB-100).
- **Fog per entity.** An entity script sees only what that entity could see.
- **Determinism.** Each entity has its own random stream derived from the run seed and the entity id, so adding
  one entity never changes another's draws.
- **Budgets.** Per-entity limits plus a global per-tick budget; an exhausted global budget defers work, it never skips it silently.
- **Faults are per entity.** One entity's fault halts that entity, never the game or another entity.
- **Trust.** Player-authored programs are untrusted and sandboxed. Game-authored NPC programs ship with the
  game and pass the same Check and tests.
- **Saves and arbitration.** Saved state per entity (source snapshot, memory, random state) under size caps,
  and arbitration between a human order, AutoBot and a program on one entity (extends PB-025).
