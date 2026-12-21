# PyBot game API

This file lists what a script can read and do. Field names come from the engine's real read model
(`Observation` in `src/playkit/types.ts`) and the real action names in `GameAction`; the Python spelling of
each command is **[Proposed]** until Phase 0b writes the registry and Phase 3 fixes the exact binding. Every
field listed here exists on `main` today; the draft's `size`, `radius` and `mass` do not
([REVIEW.md](REVIEW.md), M1).

Scripts get **player verbs only** [Owner, PB-011]: no payload arguments such as a cost, a price or a
stolen-cargo table. The host builds those from state.

## 1. Commands

A command is a value. Returning it from `main()` asks the host to run it. Building one does nothing.

### Navigation and the map

| Python                         | Engine action(s)                                | Legal when (via the playkit ledger)                   |
| ------------------------------ | ----------------------------------------------- | ----------------------------------------------------- |
| `plot_route(system_id)`        | `PLOT_ROUTE_NODE` (one step per command)        | In a system with the node revealed                    |
| `clear_route()`                | `CLEAR_ROUTE`                                   | A route is plotted                                    |
| `save_route()`, `load_route()` | `SAVE_ROUTE_SLOT`, `LOAD_ROUTE_SLOT`            | Save: a route is plotted. Load: a saved course exists |
| `warp()`                       | `ENGAGE_WARP` (the host fills in the first leg) | Route plotted, enough energy, a warp-ready phase      |
| `scan_system()`                | `SCAN_CURRENT_SYSTEM`, `START_OR_ADVANCE_SCAN`  | In the system hub, not yet scanned                    |
| `chart_edge(system_id)`        | `CHART_FRONTIER_EDGE`                           | A frontier edge exists                                |
| `close_discovery()`            | `ACK_DISCOVERY`                                 | `legal` contains it when a discovery is pending       |

### Bodies, mining and flight

| Python               | Engine action(s)                                                                            | Legal when                                         |
| -------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `orbit(body_id)`     | `SELECT_BODY`, `UNDOCK_TO_ORBIT`                                                            | A body of the current system is selectable         |
| `scan_body(body_id)` | the scan actions for a body                                                                 | In orbit, not yet scanned                          |
| `land()`             | `APPROACH_LANDING` (a minigame follows)                                                     | In orbit around a scanned, safe body               |
| `mine(symbol)`       | `SELECT_MINING_ELEMENT`                                                                     | Landed; the element is in `body.minable`           |
| `take_off()`         | `TAKE_OFF`                                                                                  | Landed                                             |
| `skip_time(tier)`    | `TIME_SKIP_CLICK` (the engine clamps `tier`, a whole number 0 to 20, with `clampComboTier`) | In transit or while mining; no cap [Owner, PB-130] |
| `back_to_system()`   | `BACK_TO_SYSTEM`                                                                            | In orbit                                           |

Mining itself is not a verb. The clock advances it inside `TICK` and cargo accrues; `ADVANCE_MINING`
is internal and unreachable ([SAFETY.md](SAFETY.md#phase-0-reducer-audit)).

### Port, money and contracts

| Python                                   | Engine action(s)                                          | Legal when                                                     |
| ---------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------- |
| `dock()`, `undock()`                     | `ENTER_SPACEPORT`, `UNDOCK_TO_ORBIT`                      | Dock: in a hub with a spaceport. Undock: in the port concourse |
| `enter_market()`, `leave_market()`       | `ENTER_MARKET`, `LEAVE_MARKET`                            | In the port                                                    |
| `buy(symbol, qty)`, `sell(symbol, qty)`  | `EXECUTE_TRADE` (the host fills in the quoted price)      | In the market, with money or cargo                             |
| `enter_job_board()`, `leave_job_board()` | `ENTER_JOB_BOARD`, `LEAVE_JOB_BOARD`                      | In the port                                                    |
| `accept_contract(id)`                    | `ACCEPT_CONTRACT`                                         | The listing is on the board                                    |
| `complete_contract(id)`                  | `COMPLETE_CONTRACT`                                       | The contract is deliverable here                               |
| `enter_bank()`, `leave_bank()`           | `ENTER_BANK`, `LEAVE_BANK`                                | In the port                                                    |
| `take_loan(offer_id)`, `payoff_loan(id)` | `TAKE_LOAN`, `PAYOFF_LOAN`                                | In the bank                                                    |
| `buy_probe(tier)`                        | `BUY_PROBE`                                               | In the market, with money                                      |
| `launch_probe(tier, direction)`          | `LAUNCH_PROBE`                                            | Free flight, with a probe owned                                |
| `dismiss_notice()`                       | `DISMISS_EXPIRED_CONTRACT_NOTICE`, `DISMISS_PROBE_NOTICE` | A notice is showing                                            |

### Minigames and hazards

| Python                 | Engine action(s)              | Legal when                                                            |
| ---------------------- | ----------------------------- | --------------------------------------------------------------------- |
| `assist()`             | `MINIGAME_ASSIST`             | A minigame is active; settles it with the seeded d100 [Owner, PB-030] |
| `acknowledge_result()` | `MINIGAME_ACKNOWLEDGE_RESULT` | A result is pending (the registry marks it callable by PyBot, PB-134) |
| `acknowledge_toll()`   | `ACKNOWLEDGE_PIRATE_LOSS`     | In `PIRATE_LOSS`; the host derives the toll, the script cannot        |
| `continue_endless()`   | `CONTINUE_ENDLESS_MODE`       | Not exposed in v1 [Owner, PB-131]                                     |

### Never exposed

`TICK`, every `DEBUG_*`, `RESET_NEW_RUN`, `COMPLETE_INSTALL`, `MINIGAME_SUBMIT`, `MINIGAME_ABORT`,
`ABORT_LANDING`, `START_MINIGAME`, `TRIGGER_PIRATE_AMBUSH`, `PIRATE_BREACH`, `ADVANCE_MINING`,
`TOGGLE_*`, `TAP_ROUTE_NODE` (a pointer gesture), `RECORD_AUTOBOT_STEP`,
`START_AUTOBOT_CHARTER`, `UPDATE_AUTOBOT_ORDERS`, `SET_AUTOBOT_MODE`, `DISMISS_FINANCIAL_ALERT`
(a UI banner). The registry marks each with `pybot: false`, and a parity test fails if an action is missing
from the table.

### The command registry [Owner, PB-012, staged]

```ts
// src/engine/commands.ts (Phase 0b)
export const COMMANDS = {
  ENGAGE_WARP: {
    callers: ['ui', 'starbot', 'autobot', 'pybot'],
    python: 'warp',
    risk: 'spend',
    args: [],
  },
  TICK: { callers: ['ui'], python: null, risk: 'internal', args: [] },
  // ...one entry per GameAction type
} as const satisfies Record<GameAction['type'], CommandSpec>;
```

A missing action is a compile error. Phase 0b only adds metadata; legality and planning stay in the playkit
ledger, and a parity test checks that both agree about every action.

## 2. Telemetry (read-only records)

Everything is fog-safe (built from `observe()`), frozen, and lazy: a record is built on first read and
charged to the allocation budget. A record has dot access, supports `len` and iteration where it is a
collection, and cannot be assigned to.

| Global      | Fields                                                                                                                                                                                                          |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ship`      | `phase`, `credits`, `energy`, `max_energy`, `location`, `last_port`, `cargo` (dict symbol to count), `cargo_used`, `route` (list of ids), `saved_course`, `hop` (record or `None`), `mining_element`, `endless` |
| `ship.hop`  | `to`, `remaining_seconds`, `total_seconds`, `first_leg` (record with `to`, `energy_cost`, `seconds`)                                                                                                            |
| `system`    | `id`, `has_spaceport`, `scanned`, `bodies` (list), `selected_body` (record or `None`), `destination_has_spaceport`                                                                                              |
| `body`      | `id`, `name`, `kind` (`"planet"` or `"moon"`), `scanned`, `resource_hints`, `safety` (`"Safe"`, `"Unsafe"` or `None`), `minable` (empty until scanned)                                                          |
| `universe`  | `revealed` (ids), `scanned_systems` (ids), `neighbours(id)` (query), `lanes_from(id)` (query)                                                                                                                   |
| `market`    | `open` (bool) and `prices` (list of records with `symbol`, `atomic_number`, `bid`, `ask`); empty unless the ship is in the market                                                                               |
| `contracts` | `offers` (board listings), `active`, `deliverable` (ids), `expired_notices`                                                                                                                                     |
| `loans`     | `active_count`, plus the loan terms the bank shows                                                                                                                                                              |
| `probes`    | `stock` (dict tier to count), `active` (list), `retired_notice`                                                                                                                                                 |
| `codex`     | `discovered_elements` (atomic numbers), `pending_discovery` (bool)                                                                                                                                              |
| `finances`  | `maintenance_due`, `loan_payment_due`, `bankruptcy_limit`                                                                                                                                                       |
| `clock`     | `elapsed_seconds`, `offline_seconds` (0 except on the wake run), `run_count`                                                                                                                                    |
| `minigame`  | `active` (kind or `None`), `result_pending` (bool), `attempt`                                                                                                                                                   |
| `legal`     | list of verb names whose game condition holds now (arguments are checked when the command is planned)                                                                                                           |
| `memory`    | the one writable dict ([LANGUAGE.md](LANGUAGE.md#7-memory))                                                                                                                                                     |

Rules [Proposed]:

- **No hidden information.** `body.minable` is empty before a scan, a hidden system id behaves exactly like a
  nonexistent one, and the error text for the two is byte-identical (an error oracle would leak the map).
- **Real fields only.** If a field is not in the engine, it is not in the API [Owner, PB-147].
- Records are frozen copies. A script that stores a record in a variable cannot change the game, and
  storing one in `memory` is a `MemoryTypeError` (convert with `list`/`dict` of the fields you want).
- Names are snake_case and stable across language versions; additions only.
- **Sub-record fields [Proposed, S3-1].** The records inside a list or a global are built by `src/pybot/host`:
  `market.prices` items have `symbol`, `atomic_number`, `bid`, `ask`; `contracts.offers` and `contracts.active` items
  have `id`, `kind`, `origin`, `destination`, `hop_count`, `bid_credits`, `element_symbol`, `element_quantity`, and an
  active contract adds `remaining_seconds`; `contracts.expired_notices` items have `id`, `kind`, `title`, `origin`,
  `destination`, `expired_at`; `probes.active` items have `id`, `tier`, `direction`, `current_system`, `destination`;
  `probes.retired_notice` has `id`, `tier`, `direction`, `systems_revealed`, `last_system`, `reason`.
- **Not built yet (S3-1).** Each waits for an engine read model that `observe()` lacks, or for a later story:
  `ship.hop.first_leg` (API.md lists it under the hop, but it describes the plotted route, so its place is open);
  `universe.neighbours` and `universe.lanes_from` (the map is in place since S3-3, but a record has no methods yet); `loans` terms (the loan
  fields are not in `Observation`); `minigame.result_pending` and `minigame.attempt`; the whole `finances` global;
  `legal` (S3-2). `clock.offline_seconds` and `clock.run_count` are built from the runner's own counters, which the
  S4 runner passes in; until then the host is given zeros.

### Native queries

Heavy read-only work is implemented in TypeScript and costs few instructions [Owner, PB-060].

| Query                      | Returns                                                     | Cost |
| -------------------------- | ----------------------------------------------------------- | ---- |
| `route_cost(system_id)`    | energy and seconds of the cheapest known route, or `None`   | 10   |
| `route_seconds(system_id)` | travel seconds of that route                                | 10   |
| `reachable(system_id)`     | `True` if a route over known lanes exists                   | 10   |
| `nearest_port()`           | system id of the closest known spaceport, or `None`         | 20   |
| `best_sell(symbol)`        | `(system_id, bid)` among ports the ship has seen, or `None` | 10   |
| `cargo_value()`            | credits the current hold would fetch here                   | 5    |
| `energy_for(system_id)`    | energy needed to reach it                                   | 10   |
| `next_hop(system_id)`      | the first system on that route, or `None`                   | 10   |

All queries obey fog (only revealed systems and seen prices).

`next_hop` [Proposed, S3-4] is the step that `travel_step` plots: the first system after the ship's own on the cheapest
route (the same route `route_cost` prices). It is `None` for the ship's own system, a hidden or missing system, and an
unreachable one.

Rules [Proposed, S3-3]:

- A hidden system answers exactly as a nonexistent one: None, or False for `reachable`. A start the map does not
  know has no routes at all.
- `route_cost`, `route_seconds`, `energy_for` and `reachable` use the cheapest known route: least energy, and on an
  energy tie, fewer travel seconds. `route_cost` answers `(energy, seconds)` as floats, and is one allocation.
- `nearest_port()` is the spaceport with the cheapest route from the ship's system. A tie goes to fewer seconds, then to
  the smaller system id. A spaceport the ship is in counts at zero.
- `best_sell` and `cargo_value` read only the port the ship is in. The engine keeps no price memory for other ports, so
  "ports the ship has seen" is that one port until a memory exists (to-do list in PLAN.md). `cargo_value` is 0 outside a
  market.
- The map is what the caller gives the host: the known subgraph with each lane's energy and seconds (src/pybot/queries).

## 3. Helper library

A small library written **in PyBot Python**, imported with `from pybot import *` (or by name, such as
`from pybot import trade_step`), read-only, shown in the IDE's Library pane [Owner, PB-060, PB-144]. Each helper is itself a PyBot test: it runs through the same VM, so the
language is exercised by real code.

| Helper                                   | Does                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `sort_by(items, fn)`                     | Stable sort by `fn(item)` until the ladder adds `key=`                           |
| `max_by(items, fn)`, `min_by(items, fn)` | The best item by `fn`, or `None` for an empty list                               |
| `survey_step()`                          | The next command to scan the current system and its bodies, or `None` when done  |
| `mine_step(symbol, units)`               | The next command to land, mine and return until the hold has `units` of `symbol` |
| `trade_step(symbol)`                     | The next command to sell cargo here and buy more where it is cheapest            |
| `travel_step(system_id)`                 | The next command towards `system_id`: plot, warp, handle toll and discovery      |
| `minigame_step()`                        | `assist()` or `acknowledge_result()`, or `None` when no minigame is open         |

Step helpers return a command or `None`, one at a time. They read the game, not their own history, so a helper keeps
progress in `memory` under a `_helper_` prefix only where the game cannot say what happened. Today that is one key:
`minigame_step` remembers the minigame it assisted, so it waits while the result is held instead of assisting again
(assisting a held result is refused, and a refusal halts PyBot). The Reset memory button clears these keys.

S3-4 limits, until the owner decides them ([PLAN.md](PLAN.md#to-do-unfinished-work-items)): `minigame_step` cannot
acknowledge a held result, so the player does; no verb undocks from a spaceport, so a script that docks waits there;
`trade_step` buys at most the hold's room, which is the engine's `HOLD_LIMIT_UNITS`.

## 4. Example scripts

### Starter miner [Proposed]

Mines iron whenever it can and sells at the first port it finds. It runs in the v1 grammar.

```python
from pybot import *

SYMBOL = "Fe"
TARGET_UNITS = 6

def main():
    step = minigame_step()
    if step is not None:
        return step

    held = ship.cargo.get(SYMBOL, 0)
    if held >= TARGET_UNITS and system.has_spaceport:
        if ship.phase == "STAR_SYSTEM_HUB":
            return dock()
        return sell(SYMBOL, held)

    if held < TARGET_UNITS:
        return mine_step(SYMBOL, TARGET_UNITS)

    port = nearest_port()
    if port is None:
        return survey_step()
    return travel_step(port)
```

### Careful trader with memory [Proposed]

Remembers the best price it has seen so a later heartbeat can decide without a fresh scan.

```python
from pybot import *

def main():
    step = minigame_step()
    if step is not None:
        return step
    best = memory.get("best_bid", 0)
    for price in market.prices:
        if price.bid > best:
            best = price.bid
            memory["best_bid"] = best
            memory["best_symbol"] = price.symbol
    if "sell" in legal and ship.cargo_used > 0:
        return sell(memory.get("best_symbol", "Fe"), ship.cargo.get(memory.get("best_symbol", "Fe"), 0))
    return None
```

Both examples are part of the test suite: they must pass Check, and the starter miner is the seed of the
acceptance script ([PLAN.md](PLAN.md#phase-5-reference-script)).
