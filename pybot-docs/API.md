# PlayKit & Game API

PyBot interacts with Space Exploration PWA through the **PlayKit** layer (`src/playkit/`), the same pure, fog-safe read model (`observe()`) and command registry (`COMMANDS` in `src/engine/commands.ts`) shared by StarBot and the game UI.

- **Fog-safe by construction:** Every telemetry record and native query is projected from `observe()` or the fog-filtered known subgraph. Unrevealed systems behave identically to nonexistent IDs, and unscanned bodies never expose minable elements.
- **Player verbs only:** Scripts never supply prices, toll amounts, or raw engine payloads—the PlayKit intent ledger derives authoritative payloads from game state and rejects illegal or no-op commands with `CommandRejected`.
- **Explicit imports everywhere:** Import every state record, command, query, helper, or probe virtual function explicitly from `pybot.*`.

## 1. Ship Commands (`pybot.v1`)

Import ship verbs via `from pybot.v1 import <verb>`. Calling a verb constructs an inert command value; **returning it from `main()`** asks the host to plan and execute it.

For full typed signatures and docstrings, see [Typed API Reference — Ship Commands](reference/commands.md).

### Navigation & Star Map

| Verb                    | Engine Action         | When Legal                                                          |
| ----------------------- | --------------------- | ------------------------------------------------------------------- |
| `plot_route(system_id)` | `PLOT_ROUTE_NODE`     | In a system with `system_id` revealed and reachable                 |
| `clear_route()`         | `CLEAR_ROUTE`         | A route is currently plotted                                        |
| `save_route()`          | `SAVE_ROUTE_SLOT`     | A route is currently plotted                                        |
| `load_route()`          | `LOAD_ROUTE_SLOT`     | A saved course exists                                               |
| `warp()`                | `ENGAGE_WARP`         | Route plotted, sufficient drive energy, warp-ready phase            |
| `scan_system()`         | `SCAN_CURRENT_SYSTEM` | In current system, not yet scanned                                  |
| `chart_edge(system_id)` | `CHART_FRONTIER_EDGE` | `system_id` is the ship's own system and it is not yet scanned      |
| `close_discovery()`     | `ACK_DISCOVERY`       | A new-element discovery card is pending (`codex.pending_discovery`) |

A system is scanned only from inside it. `chart_edge(system_id)` is `scan_system()` that names the system, so any `system_id` other than `ship.location` is rejected with `CommandRejected`. To chart a neighbour, `travel(system_id)` there first, then scan on arrival.

### Celestial Bodies, Mining & Flight

| Verb                            | Engine Action           | When Legal                                                      |
| ------------------------------- | ----------------------- | --------------------------------------------------------------- |
| `orbit(body_id)`                | `SELECT_BODY`           | Body `body_id` exists in `system.bodies`                        |
| `scan_body(body_id)`            | `START_OR_ADVANCE_SCAN` | In orbit around an unscanned body                               |
| `land()`                        | `APPROACH_LANDING`      | In orbit around a scanned body that holds a minable element     |
| `select_mining_element(symbol)` | `SELECT_MINING_ELEMENT` | Landed on a body where `symbol in system.selected_body.minable` |
| `take_off()`                    | `TAKE_OFF`              | Currently landed (`LANDED_MINING`)                              |
| `back_to_system()`              | `BACK_TO_SYSTEM`        | Currently orbiting a body (`ORBITING_BODY`)                     |
| `skip_time(tier)`               | `TIME_SKIP_CLICK`       | In transit or landed mining; `tier` is clamped to `0..20`       |

### Spaceport, Market, Contracts, Bank & Probes

| Verb                                      | Engine Action                                              | When Legal                                                                                                                                                                              |
| ----------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dock()`                                  | `ENTER_SPACEPORT`                                          | In `STAR_SYSTEM_HUB` at a system with `system.has_spaceport`                                                                                                                            |
| `undock()`                                | `UNDOCK_TO_ORBIT`                                          | In `SPACEPORT_WELCOME` concourse                                                                                                                                                        |
| `enter_market()` / `leave_market()`       | `ENTER_MARKET` / `LEAVE_MARKET`                            | Entering from concourse / leaving market                                                                                                                                                |
| `buy(symbol, qty)` / `sell(symbol, qty)`  | `EXECUTE_TRADE`                                            | In `SPACEPORT_MARKET` with credits or cargo                                                                                                                                             |
| `enter_job_board()` / `leave_job_board()` | `ENTER_JOB_BOARD` / `LEAVE_JOB_BOARD`                      | Entering from concourse / leaving job board                                                                                                                                             |
| `accept_contract(id)`                     | `ACCEPT_CONTRACT`                                          | Listing `id` is in `contracts.offers`                                                                                                                                                   |
| `complete_contract(id)`                   | `COMPLETE_CONTRACT`                                        | Contract `id` is in `contracts.deliverable`                                                                                                                                             |
| `enter_bank()` / `leave_bank()`           | `ENTER_BANK` / `LEAVE_BANK`                                | Entering from concourse / leaving bank                                                                                                                                                  |
| `take_loan(offer_id)` / `payoff_loan(id)` | `TAKE_LOAN` / `PAYOFF_LOAN`                                | In `SPACEPORT_BANK`                                                                                                                                                                     |
| `buy_probe(tier)`                         | `BUY_PROBE`                                                | In market with sufficient credits (`ProbeTier.RECON_MK1`, `ProbeTier.RECON_MK2`, `ProbeTier.RECON_MK3`)                                                                                 |
| `launch_probe(tier, direction)`           | `LAUNCH_PROBE`                                             | Free flight with owned probe stock and compass `Direction` (`Direction.N`, `Direction.NE`, `Direction.E`, `Direction.SE`, `Direction.S`, `Direction.SW`, `Direction.W`, `Direction.NW`) |
| `dismiss_notice()`                        | `DISMISS_EXPIRED_CONTRACT_NOTICE` / `DISMISS_PROBE_NOTICE` | An expired contract or retired probe notice is present                                                                                                                                  |

### Minigames & Hazards

When an AutoPylot script is active during `Phase.MINIGAME`, the host **skips calling `main()`** and automatically resolves the minigame using the seeded d100 roll (`assist()` followed by `acknowledge_result()`). Scripts never need minigame boilerplate.

| Verb                   | Engine Action                 | When Legal                                                                              |
| ---------------------- | ----------------------------- | --------------------------------------------------------------------------------------- |
| `assist()`             | `MINIGAME_ASSIST`             | A minigame is active (`minigame.active is not None`); resolves using seeded d100 assist |
| `acknowledge_result()` | `MINIGAME_ACKNOWLEDGE_RESULT` | A minigame result is pending (`minigame.result_pending`)                                |
| `acknowledge_toll()`   | `ACKNOWLEDGE_PIRATE_LOSS`     | Ship is in `Phase.PIRATE_LOSS` after a pirate ambush                                    |

## 2. Ship State Records (`pybot.v1`)

Import read-only state records (and persistent `memory`) via `from pybot.v1 import ship, system, legal, memory`. Records are materialized lazily on first read and are strictly read-only.

See [Typed API Reference — Ship State Records](reference/state.md) for full field-level types and invariants.

| Name        | Key Fields                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ship`      | `phase`, `credits`, `energy`, `max_energy`, `location`, `last_port`, `cargo` (`dict[str, int]`), `cargo_used`, `route`, `saved_course`, `hop` (`to`, `remaining_seconds`, `total_seconds` or `None`), `mining_element`, `endless`; plus convenience methods `in_star_system_hub()`, `in_spaceport_welcome()`, `in_spaceport_market()`, `in_market()`, `in_spaceport_job_board()`, `in_job_board()`, `in_spaceport_bank()`, `in_bank()`, `is_docked()`, `in_transit()`, `in_pirate_loss()`, `is_orbiting()`, `in_minigame()`, `is_mining()`, `has_route()`, `has_cargo()`, `cargo_amount(symbol)` |
| `system`    | `id`, `has_spaceport`, `scanned`, `bodies` (each has `id`, `name`, `kind`, `scanned`, `minable`), `selected_body`, `destination_has_spaceport`                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `universe`  | `revealed` (system IDs), `scanned_systems` (system IDs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `market`    | `open` (`bool`), `prices` (each has `symbol`, `atomic_number`, `bid`, `ask`; empty outside market)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `contracts` | `offers`, `active` (includes `remaining_seconds`), `deliverable` (IDs), `expired_notices`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `loans`     | `active_count`, `active` (`id`, `offer_id`, `system_id`, `principal`, `interest_rate`, `term_hours`, `total_owed`, `remaining_principal`, `hours_billed`, `pending_payment`)                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `probes`    | `stock` (`dict[tier, count]`), `active` (`id`, `tier`, `direction`, `current_system`, `destination`), `retired_notice` (`id`, `tier`, `direction`, `systems_revealed`, `last_system`, `reason` or `None`)                                                                                                                                                                                                                                                                                                                                                                                        |
| `codex`     | `discovered_elements` (atomic numbers `1..118`), `pending_discovery` (`bool`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `finances`  | `maintenance_due`, `loan_payment_due`, `bankruptcy_limit`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `clock`     | `elapsed_seconds`, `offline_seconds`, `run_count`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `minigame`  | `active` (kind string or `None`), `result_pending` (`bool`), `attempt` (`int                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | None`) |
| `legal`     | `list[Verb]` of the verbs currently legal to issue. A legal verb does not make its arguments legal: `is_legal_action(command)` checks the whole call                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `memory`    | Persistent per-script JSON dict (`64 KB` cap)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

## 3. Native Queries (`pybot.v1`)

Import via `from pybot.v1 import ...`. Implemented in TypeScript over the fog-filtered known star map for low instruction cost.

| Query                           | Returns                                                                                                                                                                  | Cost |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| `route_cost(system_id)`         | `(energy, seconds)` tuple for cheapest known route, or `None`                                                                                                            | `10` |
| `route_seconds(system_id)`      | Travel seconds along cheapest known route, or `None`                                                                                                                     | `10` |
| `energy_for(system_id)`         | Energy required along cheapest known route, or `None`                                                                                                                    | `10` |
| `reachable(system_id)`          | `True` if a known route exists, else `False`                                                                                                                             | `10` |
| `next_hop(system_id)`           | First system ID after `ship.location` on cheapest route, or `None`                                                                                                       | `10` |
| `safe_reachable(system_id)`     | `True` if reachable avoiding known pirated lanes, else `False`                                                                                                           | `10` |
| `safe_next_hop(system_id)`      | First system ID on cheapest route avoiding known pirated lanes, or `None`                                                                                                | `10` |
| `safe_energy_for(system_id)`    | Energy required along cheapest route avoiding known pirated lanes, or `None`                                                                                             | `10` |
| `safe_route_seconds(system_id)` | Travel seconds along cheapest route avoiding known pirated lanes, or `None`                                                                                              | `10` |
| `transit_expense(system_id)`    | Upfront credit expense for cheapest known route to `system_id`, or `None`                                                                                                | `10` |
| `nearest_port()`                | Closest known spaceport system ID (by energy, then seconds, then ID), or `None`                                                                                          | `20` |
| `best_sell(symbol)`             | `(system_id, bid)` at the current open market, or `None`                                                                                                                 | `10` |
| `is_legal_action(command)`      | `True` if the host would accept `command` (a verb call such as `scan_system()`) if returned now, else `False`. Reads the game only: it spends nothing and runs no action | `10` |
| `cargo_value()`                 | Total credits current cargo would sell for at the open market (`0` outside market)                                                                                       | `5`  |

## 4. Helper Library (`pybot.v1`)

Written in PyBot Python (`src/pybot/prelude/helpers.py`) and imported explicitly via `from pybot.v1 import ...`. Multi-turn helpers inspect the current game state and return the next single legal command (or `None`).

| Helper                | Purpose                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `sort_by(items, fn)`  | Stable sort returning a new list ordered by `fn(item)`                                                            |
| `max_by(items, fn)`   | Item with largest `fn(item)` (or `None` if empty)                                                                 |
| `min_by(items, fn)`   | Item with smallest `fn(item)` (or `None` if empty)                                                                |
| `survey()`            | Scans current system and orbits/scans any unscanned celestial bodies                                              |
| `mine(symbol, units)` | Orbits a scanned body that holds `symbol`, lands, selects & mines `symbol` until `units` are held, then takes off |
| `trade(symbol)`       | Enters market, sells held `symbol` or buys affordable units up to hold capacity, then leaves                      |
| `travel(system_id)`   | Handles tolls/discoveries, plots next hop toward `system_id`, and warps                                           |

## 5. Recon Probe Libraries

Recon Probes run with strict fog projection and import their own submodules instead of ship globals. See [Typed API Reference — PlayKit v1 API & Enums](reference/fluent-v1.md) and [Debug Hooks](reference/probes-and-debug.md) for complete signatures.

| Module                 | Functions                                                                                                                            | Behaviour                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `pybot.v1.probe.recon` | `status()`, `current_system()`, `remaining_range()`, `scan_system_and_bodies()`, `advance(preferred_bearing)`, `first_action(steps)` | Fog-safe probe telemetry and scouting; `advance(Direction.N)` hops along a compass bearing when range allows |
| `pybot.v1.probe.log`   | `info(message)`, `warn(message)`, `error(message)`                                                                                   | Writes structured logs to the probe log and **Comms → Log (Probe)**                                          |
| `pybot.v1.debug`       | `breakpoint()`, `watch(expr)`, `dump_memory()`                                                                                       | Pauses/inspects in PyBot IDE; safe no-op logged to **Comms → Log (PythonVM)** in the live game               |

Probes read and write the same bounded `64 KB` JSON `memory` record as ship scripts (`from pybot.v1 import memory`).

### Recon Probe Hardware Tiers

| Tier ID     | Display Name       | Market Cost   | Max Range | Speed     | Capabilities                                   |
| ----------- | ------------------ | ------------- | --------- | --------- | ---------------------------------------------- |
| `recon_mk1` | Recon Probe Mk I   | `45` credits  | `40` LY   | `20` s/LY | Scans systems, scans bodies, catalogs elements |
| `recon_mk2` | Recon Probe Mk II  | `110` credits | `65` LY   | `20` s/LY | Scans systems, scans bodies, catalogs elements |
| `recon_mk3` | Recon Probe Mk III | `220` credits | `100` LY  | `20` s/LY | Scans systems, scans bodies, catalogs elements |

When a requested compass bearing has no unvisited outgoing hyperlane, the engine resolves the closest available bearing deterministically by angular delta with lexicographic tie-breaking (`status.resolved_direction`).

### Freighter Bot Libraries (`pybot.v1.freighter`)

A Freighter Bot is an automated trade ship. Its script runs each time the freighter is idle at a port, and it imports its own modules instead of ship globals. It sees only its own port: the commodities the port quotes, the lanes out of it and its own cargo. It never sees the player's credits, other ports or the ship records. See [Typed API Reference — PlayKit v1 API & Enums](reference/fluent-v1.md) for complete signatures.

| Module                     | Functions                                                                                                               | Behaviour                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `pybot.v1.freighter.route` | `here()`, `lanes()`, `seconds_to(node_id)`, `depart(node_id)`, `first_action(steps)`                                    | Reads the current port and its lanes; `depart(node_id)` flies one lane to the next port |
| `pybot.v1.freighter.trade` | `cargo()`, `quote(symbol)`, `held(symbol)`, `free_space()`, `buy(symbol, qty)`, `sell(symbol, qty)`, `sell_all(symbol)` | Reads the port's prices and the hold; `buy` and `sell` trade at the port's quote        |
| `pybot.v1.freighter.log`   | `info(message)`, `warn(message)`, `error(message)`                                                                      | Writes structured logs to **Comms → Log**                                               |

One run returns one command (`buy`, `sell` or `depart`) or `None` to wait. The freighter may run again at the same port right after a trade, so a script decides from the port and the cargo it sees now. A freighter runs under the same budgets as a Recon Probe and shares the `64 KB` JSON `memory` record (`from pybot.v1.freighter import notes`).

## 6. Unified PlayKit v1 API & Enums (`pybot.v1`)

`pybot.v1` unifies ship state, verbs, queries, helpers, string-valued enums, and natural-language domain namespaces under one versioned root, with target-aware static **Check**:

- **Ship AutoPylot (direct or domain):** `from pybot.v1 import Element, Phase, ship, survey, mine, trade, travel, cargo, exchange, flight, notes`
- **Recon Probe:** `from pybot.v1.probe import log, notes, recon`
- **Freighter Bot:** `from pybot.v1.freighter import log, notes, route, trade`
- **String-valued enums:** `from pybot.v1 import Element, Phase, ProbeTier, Direction, BodyKind, Verb, ...` (also under `pybot.v1.enums`). Every member resolves to a plain `str` at runtime, so `Verb.SCAN_SYSTEM == "scan_system"`, and **Check** rejects a misspelt member statically. Where the API names one of these values, write the enum member: the stubs type those parameters and fields with the enum.

| Namespace         | Members                                                                                                                                                                                           | Target               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `Element`         | All 118 Periodic Table elements by symbol (`Element.Fe == "Fe"`) and uppercase name (`Element.IRON == "Fe"`)                                                                                      | Shared (all targets) |
| `Phase`           | All 12 `GamePhase` names (`Phase.STAR_SYSTEM_HUB`, `Phase.SPACEPORT_WELCOME`, `Phase.IN_TRANSIT`, …)                                                                                              | Shared (all targets) |
| `ProbeTier`       | `ProbeTier.RECON_MK1` (`"recon_mk1"`), `ProbeTier.RECON_MK2` (`"recon_mk2"`), `ProbeTier.RECON_MK3` (`"recon_mk3"`)                                                                               | Shared (all targets) |
| `BodyKind`        | `BodyKind.PLANET` (`"planet"`), `BodyKind.MOON` (`"moon"`)                                                                                                                                        | Shared (all targets) |
| `Direction`       | `Direction.N`, `Direction.NE`, `Direction.E`, `Direction.SE`, `Direction.S`, `Direction.SW`, `Direction.W`, `Direction.NW` (the engine's compass strings)                                         | Shared (all targets) |
| `Verb`            | One member per player verb (`Verb.SCAN_SYSTEM == "scan_system"`, `Verb.SKIP_TIME == "skip_time"`, …); the names `legal` lists                                                                     | Ship AutoPylot       |
| `RetireReason`    | `RetireReason.OUT_OF_RANGE` (`"out_of_range"`), `RetireReason.DEAD_END` (`"dead_end"`)                                                                                                            | Ship AutoPylot       |
| `ProbeStatus`     | `ProbeStatus.ACTIVE` (`"active"`), `ProbeStatus.TRAVELING` (`"traveling"`), `ProbeStatus.FAULTED` (`"faulted"`)                                                                                   | Recon Probe          |
| `notes`           | `read(key, default=None)`, `write(key, value)`, `delete(key)`, `write_if_max(key, candidate)`, `increment(key, amount=1)`                                                                         | Shared (all targets) |
| `cargo`           | `amount(symbol)`, `free_space()`, `sell_all(symbol)`, `mine(symbol, units)`                                                                                                                       | Ship AutoPylot       |
| `exchange`        | `is_open()`, `highest_bid()`, `quote(symbol)`, `trade(symbol)`                                                                                                                                    | Ship AutoPylot       |
| `flight`          | `handle_interrupts()`, `first_action(steps)`, `dock_if_possible()`, `undock_if_docked()`, `survey()`, `travel(system_id)`, `nearest_port()`, `can_afford_trip(system_id)`, `fast_forward(tier=5)` | Ship AutoPylot       |
| `probe.log`       | `info(message)`, `warn(message)`, `error(message)`                                                                                                                                                | Recon Probe          |
| `probe.recon`     | `status()`, `current_system()`, `remaining_range()`, `scan_system_and_bodies()`, `advance(preferred_bearing=None)`, `first_action(steps)`                                                         | Recon Probe          |
| `freighter.log`   | `info(message)`, `warn(message)`, `error(message)`                                                                                                                                                | Freighter Bot        |
| `freighter.route` | `here()`, `lanes()`, `seconds_to(node_id)`, `depart(node_id)`, `first_action(steps)`                                                                                                              | Freighter Bot        |
| `freighter.trade` | `cargo()`, `quote(symbol)`, `held(symbol)`, `free_space()`, `buy(symbol, qty)`, `sell(symbol, qty)`, `sell_all(symbol)`                                                                           | Freighter Bot        |

See [Typed API Reference — PlayKit v1](reference/fluent-v1.md) for full docstrings.
