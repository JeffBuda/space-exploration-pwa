# AutoPylot & Phase 1 Programmable Probes — Implementation Plan

> **Status:** Finalized v1.0 (All adversarial review decisions locked)
>
> **Scope:** Phase 1 range-tiered **Recon Probes** (system/body scan + Periodic Table element cataloging), retiring **AutoBot** in favor of **`AutoPylot`** (player-editable Python controlling the ship), explicit-import **Python VM** + `PythonVM` log category, **`Comms → Drones`** & **`Comms → Log`** updates, in-game **Full-Screen Editor** toggle, and out-of-game **`PyBotIDE` Visual Studio–style Debugger** (`Locals`, `Call Stack`, `Step` / `Next Step`, `debug` lib).
>
> **Deferred (Phase 2+):** Pirates, missiles, neutral ships, and mining/cargo-return probes (supported by the generalized NPC architecture envelope designed here).

## 1. Locked Adversarial Review Decisions

1. **In-Game `pybot.debug` Behavior:** In the live in-game PWA runtime, `pybot.debug` commands (`breakpoint()`, `watch()`, `dump_memory()`) execute as **safe no-ops** and emit a structured entry to the **`PythonVM` log** for visibility and debuggability. They never freeze or fault the live game.
2. **Offline Catch-Up Determinism:** `resolveOfflineProgression` resolves every eligible active probe turn **deterministically to completion** with zero skipped turns, matching live `TICK` behavior exactly.
3. **Probe Decommissioning (Save Bloat Prevention):** When a probe **runs out of energy to do anything** (pre-flight stop on `out_of_range` or terminal exhaustion), it is **automatically removed from the active game/fleet**, logged appropriately to the `Probe` log (`Comms → Log`), and surfaced to the user via the dismissible **probe retirement notification banner** (with `X` button). Cataloged systems, bodies, and elements are preserved.
4. **Out-of-Game Debug UX Boundary:** The Visual Studio–style debugger UX (`Locals`, `Call Stack`, `Memory`, `Step` / `Next Step`, `Seed`, integrated `GameEngine`, `ChatBot`) lives **strictly out-of-game** inside `src/pybot-ide/` with zero bundle impact on the mobile PWA.

## 2. Guardrails Carried Forward from Red-Team Review

- **Board-Game Determinism vs. Mobile Budgets:** Per-entity VM caps remain enforced (`2,000` instructions / `64` stack frames / `10,000` allocations / `64 KB` JSON `memory`). Slow fleets emit telemetry to `PythonVM` (instructions/tick, peak stack, elapsed ms) without dropping turns.
- **Explicit Imports vs. Legacy `*`:** Update `pybot-stubs/`, starter templates, `Check`, and `mkdocstrings` contract checks atomically so zero shipped templates use `from pybot import *` or ambient globals.
- **Silent Bearing Fallback vs. 2-Step StarBot Confirmation:** StarBot runs the exact same pure bearing resolver during confirmation preview; if fallback triggered, highlight both requested and resolved bearings inside the `[Confirm]` / `[Cancel]` bubble.
- **Naming Discipline:** Canonical engine/type/log identifiers use **`probe`** (`probeId`, `probes`, `Probe` log filter) and **`AutoPylot`** (replacing `AutoBot`). `Drones` is used strictly as the UI sub-tab label under `Comms`.
- **Scope Guard & `gameReducer` Boundary:** Keep `gameReducer` language-blind (`src/pybot/` never imported by `src/engine/`).

## 3. Core Architecture & Contracts

### 3.1 Generalized Turn-Based NPC Envelope (`src/engine/npcEngine.ts`)

Pure TypeScript, zero DOM/clock/`Math.random()`, copy-on-write immutable:

- **Entity Record:** `id` (monotonic), `kind` (`'probe' | 'pirate' | 'missile' | 'neutral'`), `faction`, `owner` (`'player' | 'npc' | 'hostile'`), `status` (`'at_port' | 'active' | 'traveling' | 'faulted' | 'destroyed'`), `anchor` (system or edge + progress), `budget` (range/energy/TTL), `cargo`, `rngState`, `turnIndex`.
- **Canonical Turn Order:** Each tick/step builds a deterministic sorted turn snapshot (`turnQueue` ordered by `id`). Every eligible active entity gets **one guaranteed turn**; zero silent skipping.
- **Per-Entity RNG:** `seed + ':' + entity.id + ':turn:' + entity.turnIndex` (advanced immutably so spawns/despawns never perturb other entities).
- **Fault Isolation:** `FAULT` / opt-in `DRIFT` transitions only that entity to `'faulted'` (idle-until-repaired, preserves `memory` & snapshot diff, skips its own script turn while remaining targetable by future hazards/repair).
- **Online/Offline Parity:** Both `TICK` and `resolveOfflineProgression` call the same pure turn-stepper deterministically.

### 3.2 Phase 1 Recon Probes & Fog of War

- **Range Tiers:** Multiple Recon Probe tiers with ascending travel range and Credit cost.
- **Pre-Flight Hop Guard & Auto-Removal:** Before starting a hop, verify remaining energy/range covers the full leg. If insufficient, **do not start the hop**; remove the probe from the game, log the retirement reason (`out_of_range`) to `Comms → Log` (`Probe` filter), and notify the user via `latestRetiredProbeNotice` (preserving all cataloged systems, bodies, and Periodic Table elements).
- **Bearing Fallback:** Deterministic angular-delta + lexicographic tie-breaking when the requested compass cone has no outgoing edge.
- **Strict Fog Projection:** Per-entity visibility mask; never leaks unrevealed systems, unscanned body minable elements, or hidden elements.
- **Unlimited Active Fleet:** No hard concurrent-probe cap in Phase 1 (pricing controls pacing).

### 3.4 Freighter Bots (`pybot.v1.freighter`)

A freighter is an automated trade ship whose script drives its trading and its route. It is the third script target after the ship (`ship`) and the Recon Probe (`probe`), and it shares their layers instead of copying them.

- **Own import:** `from pybot.v1.freighter import log, notes, route, trade`. `route` is `here`, `lanes`, `seconds_to`, `depart` and `first_action`; `trade` is `cargo`, `quote`, `held`, `free_space`, `buy`, `sell` and `sell_all`. Check refuses every ship and probe module, the ship records and the ship verbs in a freighter script, and refuses `pybot.v1.freighter` in a ship or probe script.
- **Fog:** the script sees only its own port's quotes, the lanes out of it and its own cargo. It never sees the player's credits, so settlement is the engine's job.
- **One command per run:** `buy`, `sell` or `depart`, or `None` to wait. The game may run the script again at the same port after a trade.
- **Shared with probes:** one pure turn runner (`src/pybot/host/entityRun.ts`), one set of prelude functions for `log` and `first_action`, one set of host-service helpers (`src/pybot/vm/hostService.ts`), one command argument checker, the `notes` module, and the same VM limits.
- **Engine side:** a freighter is one more `kind` of the turn-based envelope in 3.1, so it gets the canonical turn order, its own RNG, fault isolation and online/offline parity from the same stepper as probes.

### 3.3 Replacing AutoBot with `AutoPylot`

- Retire `AutoBot` charters/standing orders (`START_AUTOBOT_CHARTER`, `UPDATE_AUTOBOT_ORDERS`, `SET_AUTOBOT_MODE`) in favor of `AutoPylot`—a player-editable Python script bound to the player's ship using the exact same VM, `memory` dict, and `COMMANDS` allowlist.
- **Arbitration:** Manual player overrides (`UNDOCK`, `WARP`, `autopylot pause/abort`) always preempt `AutoPylot`.
- **Fault Handling:** On `FAULT`, `AutoPylot` pauses automation immediately while leaving manual flight controls enabled.
- **Save Hydration:** Legacy saves without `probes` or `autopylot` hydrate to clean defaults (empty `probes`, paused/disabled `AutoPylot` — never auto-enabled).

## 4. Explicit-Import Python VM & Library Interfaces

### 4.1 Import Rules (No Ambient Globals)

- **Allowed:**
  - Named imports: `from pybot.sensors import scan_system, scan_body, catalog_elements`
  - Module/alias imports: `from pybot import sensors, nav, telemetry, log, memory`
- **Rejected (Compile/Check-Time Error AND Defensive Runtime `FAULT`):**
  - Un-imported command/symbol usage (treated as syntax/import error in `Check` and `FAULT` at runtime if bypassed).
  - Wildcard imports (`from pybot.sensors import *`).
  - Arbitrary/OS imports (`import os`, `import sys`, `importlib`, etc.).
- **Static `Check` / Dry-Run:** Validates syntax + import/verb allowlist as hard checks, plus optional non-blocking context warnings (never blocks saving/arming while docked).

### 4.2 Phase 1 Virtual Library Modules

| Module            | Exported Interface (Phase 1)                                                                                         |
| :---------------- | :------------------------------------------------------------------------------------------------------------------- |
| `pybot.telemetry` | `ping_status()`, `remaining_range()`, `visited_systems()`, `current_node()`                                          |
| `pybot.sensors`   | `scan_system()`, `scan_body(body_id)`, `catalog_elements()`, `known_bodies()`                                        |
| `pybot.nav`       | `next_hop_toward(bearing)`, `available_bearings()`, `can_afford_hop(edge_id)`                                        |
| `pybot.log`       | `emit(message, level="info")` (writes to probe log + `Comms → Log` `Probe` filter)                                   |
| `pybot.memory`    | `get(key, default=None)`, `set(key, value)` (bounded `64 KB` JSON per entity)                                        |
| `pybot.debug`     | `breakpoint()`, `watch(expr)`, `dump_memory()` (**pauses in `PyBotIDE`; safe no-op + logged to `PythonVM` in-game**) |

## 5. Logging, `PythonVM` Category & StarBot Commands

- **Comms → Drones (New Sub-Tab):**
  - Lists active/owned probes (out-of-energy probes are automatically removed and reported via notification + `Comms → Log`) with a state filter dropdown (`Active` default, `Traveling`, `At port`, `Faulted`, `All`).
  - Clicking a probe opens a detail pane modeled on the current `PyBot` tab, embedding the **PyBot IDE code editor** instance and showing **strictly that probe's own emitted logs** at the bottom.
- **Comms → Log (New Filters):**
  - **`Probe` filter:** Aggregates emitted logs from all probes (including auto-removal/retirement summaries).
  - **`PythonVM` filter:** Tracks VM observability metrics — instructions/tick, peak call-stack depth, allocation high-water, `memory` JSON byte size, fault/drift counts, `Check` duration, worker resets, and in-game `pybot.debug` no-op invocations.
- **StarBot Commands (2-Step Confirmation):**
  - Probe launch commands always require 2-step `[Confirm]` / `[Cancel]` confirmation (explicitly displaying any silent bearing fallback).
  - Read-only queries (`probes`, `probe <id> status`, `probe <id> catalog`, `probe <id> fault`, `autopylot status`, `autopylot dump`) return immediately.
  - AutoPylot controls: `autopylot run|pause|resume|abort`, `autopylot script <name>`.

## 6. Editor UX: In-Game Full-Screen & Out-of-Game `PyBotIDE` Debugger

- **In-Game IDE (Ship `AutoPylot` & Probe Detail):**
  - Adds a **Full-Screen Editor** button that expands the editor view purely in UI state without changing `GameState`, active timers, or VM state.
  - Supports `Check`, fault line highlights, `lastVerifiedSnapshot` drift diff / Revert / Apply Patch, and one-tap iOS-safe clipboard memory dump.
- **Out-of-Game `PyBotIDE` Workbench (`src/pybot-ide/` — Debug UX Only Here):**
  - **Integrated `GameEngine`** instance driven entirely in the workbench.
  - **Universe Seed Input:** Deterministic seed selector for reproducing exact galaxy topologies.
  - **ChatBot Control Panel:** Execute StarBot commands against the integrated engine.
  - **Debugger Controls:** `Run`, `Pause`, **`Step`**, **`Next Step`**, `Reset`.
  - **Visual Studio–Style Inspector Panes:**
    - **`Locals` Pane:** Current frame variables, types, and values (with expandable lists/dicts).
    - **`Call Stack` Pane:** Active frames (function name, file/script, line number); clicking a frame highlights its source line and swaps `Locals`.
    - **`Memory` Pane:** Persistent `pyBotState.memory` key/values + byte size meter.
  - **Log Output Pane:** Live stream filterable by `Probe`, `AutoPylot`, `PythonVM`, and `Fault`.

## 7. Phased Implementation Checklist & File Targets

| Phase    | Workstream                                                             | Primary Targets                                                                  | Verification Gate                                                                                                                           |
| :------- | :--------------------------------------------------------------------- | :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| **P1-A** | Explicit-import lexer/parser/`Check` + `pybot.debug` hooks             | `src/pybot/{grammar,ast,check,vm}/`, `pybot-stubs/`                              | Rejects un-imported & `*` imports at check AND runtime `FAULT`; in-game `pybot.debug` no-ops & logs to `PythonVM`                           |
| **P1-B** | Turn-based NPC backbone + Phase 1 Recon Probes + `AutoPylot` types     | `src/engine/npcEngine.ts`, `src/engine/probeEngine.ts`, `src/engine/commands.ts` | `deepFreeze` immutability, canonical turn order, RNG isolation, pre-flight hop guard + auto-removal, `TICK` vs deterministic offline parity |
| **P1-C** | Persistence & clean legacy save hydration                              | `src/lib/persistence.ts`, `src/lib/persistence.test.ts`                          | Old saves load empty `probes` + paused `AutoPylot`; size caps enforced                                                                      |
| **P1-D** | `PythonVM` + `Probe` logging & StarBot 2-step commands                 | `src/engine/stateLogger.ts`, `src/lib/logStorage.ts`, `src/lib/copilot*.ts`      | `PythonVM` stats & debug no-ops recorded; 2-step confirmation flags bearing fallback                                                        |
| **P1-E** | `Comms → Drones` UI, `Comms → Log` filters, in-game Full-Screen toggle | `src/components/layout/drawer/{DronesTab,LogTab,PyBotTab}.tsx`                   | `390×844` layout, `>= 44×44px` hitboxes, full-screen toggle leaves `GameState` unchanged                                                    |
| **P1-F** | Out-of-game `PyBotIDE` Visual Studio–style debugger                    | `src/pybot-ide/`                                                                 | Seed input, `GameEngine`, ChatBot, `Locals`, `Call Stack`, `Step`/`Next Step`, `breakpoint()` pause                                         |
| **P1-G** | `PyBotIDE` breakpoints and stepping (plan only; five PRs)              | `docs/pybot/BREAKPOINTS.md`, `docs/pybot/breakpoints/`                           | Line breakpoints, Step Into/Over/Out/Back, Debugger pane, frozen engine panes; each PR gated by its runbook                                 |
| **P2-A** | Freighter Bot script target (`pybot.v1.freighter`)                     | `src/pybot/{check,vm,host,prelude}/`, `pybot-stubs/pybot/v1/freighter/`          | Check refuses cross-target imports; fog-safe host; same limits as probes; several freighters complete routes for several trips              |

## 8. Verification Pyramid

1. **Unit / Property (Vitest + `fast-check`):** Canonical turn order, spawn/despawn RNG isolation, fog-of-war non-leakage, pre-flight hop guard + auto-removal on energy exhaustion, silent bearing fallback tie-breaking, explicit-import enforcement (compile + runtime `FAULT`), in-game `pybot.debug` no-op + `PythonVM` logging, clean legacy hydration, `AutoPylot` manual override precedence, and exact `TICK` vs. deterministic offline parity.
2. **Contract & Bundle Guards:** `pybotScopeGuard.mjs`, `pybotBundleProof.mjs`, `depcruise`, `tsc --noEmit`, `npm run lint` (0 errors, 0 new warnings), `npm run build`, `npm run check:bundle`.
3. **E2E (Playwright `390×844` & `PyBotIDE`):** `Comms → Drones` filtering & detail pane logs, dismissible retirement notification banner (`X`), `Comms → Log` `Probe` & `PythonVM` filters, in-game Full-Screen Editor toggle, and `PyBotIDE` debugger breakpoint → `Locals` / `Call Stack` inspection → `Step`.
