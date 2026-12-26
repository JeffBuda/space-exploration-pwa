# PyBotVM Runtime Architecture

**PyBotVM** is the pure, deterministic, tree-walking Python virtual machine (`src/pybot/`) that executes both **AutoPylot** ship scripts and **Recon Probe** scripts directly in the browser with zero network calls, zero `eval`, and strict resource bounds.

## 1. Compilation & Execution Pipeline

```mermaid
flowchart LR
  SRC["Python Source"] --> LIM["Source & Line Limits"]
  LIM --> IND["Indentation Pre-Pass\n(INDENT/DEDENT, no tabs)"]
  IND --> PEG["Peggy Parser"]
  PEG --> AST["Typed AST"]
  AST --> CHK["Static Check\n(allowlist, explicit imports, scope, aliasing)"]
  CHK --> PROG["CheckedProgram"]
  PROG --> VM["PyBotVM Tree-Walker\n(budgets, memory, MT19937 RNG)"]
  VM --> PLAN["PlayKit Command Planner\n(shadow-reduce legality check)"]
  PLAN --> ENG["Game Engine Reducer"]
```

1. **Source & Line Limits:** Rejects scripts exceeding `32 KB`, `2,000` lines, or `200` characters per line before parsing.
2. **Indentation Pre-Pass:** Converts leading spaces into `INDENT` / `DEDENT` tokens, rejects tab characters, and bounds block nesting to `16` levels.
3. **Peggy Parser:** Parses a wide subset of Python 3.12 into a typed AST with exact `(line, col, endLine, endCol)` spans and a `32`-level bracket nesting limit.
4. **Static Check (`checkSource`):** Verifies the v1 allowlist, explicit imports, reserved names, scope/unbound-local rules, one-time iterators, aliasing safety, and that `def main():` takes zero arguments.
5. **PyBotVM Execution:** Evaluates top-level statements once and invokes `main()`. Every statement, expression, allocation, collection copy, and host query is metered against deterministic budgets.
6. **Command Planning:** A returned command value is translated through the PlayKit intent ledger and shadow-reduced against the current `GameState`. Any illegal or no-op command raises `CommandRejected` at the command's call site.

## 2. Execution Models: AutoPylot, Recon Probes and Freighter Bots

### Ship AutoPylot Runner

AutoPylot does not burn CPU on every animation frame. The runner (`src/pybot/runner/`) triggers a run only when:

- The canonical **state fingerprint** changes (for example: arriving in a new system, completing a scan, opening a market, finishing a mining cycle, or encountering a pirate/minigame event), **or**
- The **10-second heartbeat** (`HEARTBEAT_SECONDS = 10`) elapses since the previous run, **or**
- Offline catch-up wakes the script (`clock.offline_seconds > 0`).

Key runtime guarantees:

- **Automatic Minigame Resolution:** While AutoPylot is `ACTIVE` and the ship enters `Phase.MINIGAME`, the host **skips invoking `main()`** and automatically resolves the minigame via the seeded d100 roll (`MINIGAME_ASSIST` followed by `MINIGAME_ACKNOWLEDGE_RESULT`).
- **Manual Override Precedence:** Manual player controls (docking, undocking, warping, pausing/aborting AutoPylot) always preempt automation.
- **Fault Isolation:** On any runtime fault, AutoPylot enters `FAULT` mode, rolls back `memory` and `random`, records the fault details and call stack, and leaves manual flight controls fully responsive.
- **Quiet Heartbeats:** If a heartbeat run returns `None`, makes no changes to `memory`, and prints nothing, it does not spam the log or dirty save state.

### Phase 1 Recon Probes

Recon Probes run inside the deterministic turn-based NPC envelope (`src/engine/npcEngine.ts` + `src/engine/probeEngine.ts`) while keeping the engine language-blind:

- **Canonical Turn Order:** Active probes are processed in deterministic ascending ID order; every eligible probe receives its turn with zero silent skips.
- **Online / Offline Parity:** Live `TICK` steps and `resolveOfflineProgression` execute the same pure probe stepper deterministically.
- **Per-Entity Isolated RNG:** Each probe's RNG state is isolated so launching or retiring one probe never perturbs another entity.
- **Pre-Flight Hop Guard & Auto-Retirement:** Before departing on a hyperlane leg, the engine verifies remaining light-year range covers the full distance. If no affordable unvisited hop remains (`out_of_range` or `dead_end`), the probe is automatically retired, logged to **Comms → Log (Probe)**, and surfaced in `probes.retired_notice` while preserving all revealed systems, scanned bodies, and cataloged elements.
- **Fault Isolation:** If a probe script faults, only that probe transitions to `faulted`, preserving its `memory` and last logs without affecting the ship or other probes.

### Freighter Bots

A Freighter Bot script runs through the same pure entry point as a probe script (`runEntityScript` in `src/pybot/host/entityRun.ts`), so a run follows the same steps: Check under the `freighter` target, run under the limits, then read the returned value.

- **Own imports:** A freighter script imports `pybot.v1.freighter` (`route`, `trade`, `log`, `notes`). Check refuses every ship and probe module, the ship records and the ship verbs, so a freighter script cannot reach the player's credits.
- **One command per run:** `main()` returns a `buy`, `sell` or `depart` command, or `None` to wait. A quantity that is not a positive whole number is `CommandRejected`.
- **Fault Isolation:** If a freighter script faults, only that freighter stops. Its `memory` and random state roll back and its logs are kept.

## 3. Budgets and Limits

All runtime and source caps come from `PYBOT_LIMITS`, `DEFAULT_VM_LIMITS`, and `PROBE_VM_LIMITS` in `src/pybot/limits.ts`. Freighter Bots run under `FREIGHTER_VM_LIMITS`, which equals `PROBE_VM_LIMITS`:

| Limit                             | Ship AutoPylot              | Recon Probe                 | Fault on Exceed                  |
| --------------------------------- | --------------------------- | --------------------------- | -------------------------------- |
| Instructions per run              | `10,000`                    | `2,000`                     | `BudgetExceeded`                 |
| Max call depth                    | `64` frames                 | `64` frames                 | `RecursionError`                 |
| Collection allocations per run    | `10,000`                    | `10,000`                    | `AllocationLimit`                |
| Elements copied per run           | `200,000`                   | `200,000`                   | `AllocationLimit`                |
| Persistent JSON `memory` size     | `64 KB`                     | `64 KB`                     | `MemoryLimit`                    |
| Source size                       | `32 KB`                     | `32 KB`                     | Check error                      |
| Source lines / line length        | `2,000` lines / `200` chars | `2,000` lines / `200` chars | Check error                      |
| Block depth / bracket depth       | `16` / `32`                 | `16` / `32`                 | Check error                      |
| Single string length              | `64 KB`                     | `64 KB`                     | `MemoryLimit`                    |
| Single list / tuple / dict size   | `10,000` items              | `10,000` items              | `MemoryLimit`                    |
| Nested container depth            | `64` levels                 | `64` levels                 | `RecursionError` / `MemoryLimit` |
| `print()` lines kept per run      | `20` lines × `200` chars    | `20` lines × `200` chars    | Truncated (no fault)             |
| `info()` / `warn()` lines per run | `50` lines × `200` chars    | `50` lines × `200` chars    | Truncated (no fault)             |
| Heartbeat interval                | `10` game-seconds           | Per arrival turn            | —                                |

### Instruction Cost Model

- Evaluating an AST statement or expression node: **1 instruction**.
- Calling a `def` function: **1 instruction** plus its body.
- Builtin or method scanning `n` items: **1 + ceil(n / 8)** instructions (`len()` is O(1)).
- `sorted()` or `.sort()` on `n` items: **1 + n** instructions.
- `random` draws: **5 instructions** per draw.
- Native host queries (`route_cost`, `nearest_port`, etc.): **5 to 20 instructions** (see [Native Queries](API.md#3-native-queries-pybotv1)).
- Lazy host globals (`ship`, `system`, `market`, etc.): materialized only on first read per run.
- Immutable collection copies: charged to the `200,000`-element copy budget rather than instructions.

### Instruction Trace

A run can record every charge above as it is made (`VmOptions.trace`; the host asks for it, a script cannot). Each record holds:

| Field         | Meaning                                                                                                                                                                            |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `seq`         | 1-based order of the charge in the run.                                                                                                                                            |
| `line`, `col` | Where in the script the charge was made.                                                                                                                                           |
| `kind`        | The node kind (`Assign`, `Call`, `BinOp`, `If`, …) or the label of an extra charge: `enter <def>`, `scan items`, `index`, `comprehension item`, `query <name>`, `draw <function>`. |
| `cost`        | Instructions this charge cost.                                                                                                                                                     |
| `total`       | Instructions spent so far in the run, this charge included.                                                                                                                        |
| `result`      | For an expression, the value it produced, in Python `repr` form cut to 80 characters. A list, tuple or dict with more than 16 items shows as its type and size (`<list of 40>`).   |

The costs add up to the run's `instructions` usage. The trace follows the same rule as the usage counters: it is **preserved on a fault**, ending at the last charge made, so the instruction that faulted is the last record. Tracing never changes what a run does: the outcome, usage, memory and `random` state are the same with it on or off.

A trace has one record per charge, and a charge can cost more than 1, so the number of records can be lower than `instructions` (the last record's `total` always equals it). You can read the trace of your last 5 runs under **Comms → Log → PythonVM** in the game, and in the PyBot IDE under **Game log → PythonVM**. Both keep traces in memory only, and a reload drops them.

## 4. Transactional Rollback & Observability

PyBotVM runs are **transactional**:

| Output                                                                               | Kept on Return | Kept on IDE Pause | Kept on Fault                       |
| ------------------------------------------------------------------------------------ | -------------- | ----------------- | ----------------------------------- |
| Returned command / planned actions                                                   | Yes            | —                 | Discarded (`[]`)                    |
| `memory` writes                                                                      | Yes            | Yes               | **Rolled back** to pre-run snapshot |
| `random` MT19937 state                                                               | Yes            | Yes               | **Rolled back** to pre-run snapshot |
| `print()` console lines                                                              | Yes            | Yes               | **Preserved** for debugging         |
| `pybot.v1.probe.log` / `pybot.v1.freighter.log` entries                              | Yes            | Yes               | **Preserved** for debugging         |
| `pybot.v1.debug.*` trace events                                                      | Yes            | Yes               | **Preserved** for debugging         |
| Usage counters (`instructions`, `allocations`, `copied`, `peakStack`, `memoryBytes`) | Yes            | Yes               | **Preserved** for telemetry         |
| Instruction trace (when the host asks for it)                                        | Yes            | Yes               | **Preserved** for debugging         |

### `pybot.v1.debug` Dual-Mode Behaviour

- **In the live game (`debugMode: 'noop'`):** `breakpoint()`, `watch(expr)`, and `dump_memory()` execute as **safe no-ops** that never freeze or fault your ship or probes. Every call appends a structured event to the **`PythonVM`** log category under **Comms → Log** so you can inspect live behaviour safely.
- **In PyBot IDE (`debugMode: 'ide'`):** `breakpoint()` pauses VM execution and captures the call stack, line/column, and per-frame local variables (`DebugPause`), supporting step-by-step inspection.
- **Line breakpoints (`breakLines`, IDE only):** the IDE can also mark source lines. The VM pauses before running a marked statement inside a `def`, with reason `line`. A `DebugPause` carries its `reason` (`breakpoint`, `line` or `step`), the `line` and `col`, the `stepCount`, the `breakpointsHit` so far, the call `frames` with their locals, and the script's module-level `globals`. Resuming means running again with `skipBreakpoints` set to `breakpointsHit`; a marked line in `'noop'` mode is ignored.

## 5. Runtime Error & Fault Reference

| Error Kind          | Category | Typical Cause                                                                                                       |
| ------------------- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `NameError`         | Python   | Reading an undefined or un-imported variable/function                                                               |
| `UnboundLocalError` | Python   | Reading a local variable inside a `def` before assigning to it                                                      |
| `TypeError`         | Python   | Wrong argument count/type, mutating a read-only record, or invalid operand types                                    |
| `ValueError`        | Python   | Invalid `int()`/`float()` string, negative `math.sqrt()`, invalid probe log level, or bad `random.sample` size      |
| `IndexError`        | Python   | List/tuple/string index out of range or `random.choice([])`                                                         |
| `KeyError`          | Python   | Missing dictionary key on `d[k]` or `d.pop(k)` without default                                                      |
| `AttributeError`    | Python   | Accessing a field or method that does not exist on a value or record                                                |
| `ZeroDivisionError` | Python   | Dividing or taking modulo by `0` or `0.0`                                                                           |
| `OverflowError`     | Python   | Integer result outside signed 53-bit range (`±(2**53 - 1)`)                                                         |
| `RecursionError`    | Python   | Call depth exceeded `64` frames or excessive container nesting                                                      |
| `SyntaxError`       | Python   | Invalid syntax or wildcard import (`import *`)                                                                      |
| `ImportError`       | Python   | Disallowed module, relative import, or unknown member name                                                          |
| `ReturnTypeError`   | PyBot    | `main()` returned something other than a command value or `None`                                                    |
| `BudgetExceeded`    | PyBot    | Exceeded per-run instruction cap (`10,000` ship / `2,000` probe or freighter)                                       |
| `AllocationLimit`   | PyBot    | Exceeded `10,000` collection allocations or `200,000` copied elements                                               |
| `MemoryLimit`       | PyBot    | Serialised `memory` exceeded `64 KB`, string exceeded `64 KB`, or collection exceeded `10,000` items                |
| `MemoryTypeError`   | PyBot    | Attempted to store a non-JSON value (tuple, record, command, function, `nan`, `inf`, or int-keyed dict) in `memory` |
| `CommandRejected`   | PyBot    | Returned command is illegal in the current phase, failed validation, or would change nothing                        |
| `NotYetSupported`   | PyBot    | Invoked a probe or freighter API without its host, or an unimplemented host hook                                    |
