# Example Scripts & Recipes

Every script on this page uses **explicit imports**, obeys PyBot v1 language and aliasing rules, and is **automatically verified** against the real PyBot static checker (`checkSource`) in the test suite. You can paste any of them directly into **[PyBot IDE](/space-exploration-pwa/pybot-ide/)** or **Comms → PyBot**.

## 1. Starter Miner (AutoPylot)

Mines Iron (`Fe`) until holding `6` units, then docks and sells at the nearest known spaceport while automatically assisting minigames.

```python
from pybot.commands import dock
from pybot.helpers import mine_step, minigame_step, survey_step, trade_step, travel_step
from pybot.queries import nearest_port
from pybot.state import ship, system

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
        return trade_step(SYMBOL)

    if held < TARGET_UNITS:
        return mine_step(SYMBOL, TARGET_UNITS)

    port = nearest_port()
    if port is None:
        return survey_step()
    return travel_step(port)
```

## 2. System Scout (AutoPylot)

Undocks from a spaceport concourse and systematically scans the current star system and every celestial body orbiting it.

```python
from pybot.commands import undock
from pybot.helpers import minigame_step, survey_step
from pybot.state import legal, ship


def main():
    step = minigame_step()
    if step is not None:
        return step
    if ship.phase == "SPACEPORT_WELCOME" and "undock" in legal:
        return undock()
    survey = survey_step()
    if survey is not None:
        return survey
    return None
```

## 3. Careful Trader with Persistent Memory (AutoPylot)

Records the highest bid seen in `memory` across runs and sells held cargo once inside an open spaceport market.

```python
from pybot.commands import sell
from pybot.helpers import minigame_step
from pybot.state import legal, market, memory, ship


def main():
    step = minigame_step()
    if step is not None:
        return step

    best_bid = memory.get("best_bid", 0)
    for price in market.prices:
        if price.bid > best_bid:
            best_bid = price.bid
            memory["best_bid"] = best_bid
            memory["best_symbol"] = price.symbol

    target = memory.get("best_symbol", "Fe")
    held = ship.cargo.get(target, 0)
    if "sell" in legal and held > 0:
        return sell(target, held)
    return None
```

## 4. Safe Navigation & Route Budgeting (AutoPylot)

Checks energy costs with `energy_for()` before travelling to the nearest spaceport, accelerates transit with `skip_time()`, and handles pirate tolls or discovery cards cleanly.

```python
from pybot.commands import acknowledge_toll, close_discovery, dismiss_notice, skip_time
from pybot.helpers import minigame_step, travel_step
from pybot.queries import energy_for, nearest_port, reachable
from pybot.state import codex, contracts, legal, probes, ship


def handle_interrupts():
    if ship.phase == "PIRATE_LOSS" and "acknowledge_toll" in legal:
        return acknowledge_toll()
    if codex.pending_discovery and "close_discovery" in legal:
        return close_discovery()
    if len(contracts.expired_notices) > 0 and "dismiss_notice" in legal:
        return dismiss_notice()
    if probes.retired_notice is not None and "dismiss_notice" in legal:
        return dismiss_notice()
    return minigame_step()


def main():
    interrupt = handle_interrupts()
    if interrupt is not None:
        return interrupt

    if ship.hop is not None and "skip_time" in legal:
        return skip_time(5)

    port = nearest_port()
    if port is None or port == ship.location or not reachable(port):
        return None

    needed = energy_for(port)
    if needed is None or ship.energy < needed:
        print("Waiting for energy before hopping to " + port)
        return None

    return travel_step(port)
```

## 5. Phase 1 Recon Probe Explorer

Scans each arrived star system, scans every celestial body, catalogs discovered Periodic Table elements, logs structured progress to **Comms → Log (Probe)**, tracks hop count in `pybot.memory`, and continues along its resolved compass bearing.

```python
from pybot.log import emit
from pybot.memory import get, set
from pybot.nav import available_bearings, next_hop_toward
from pybot.sensors import catalog_elements, known_bodies, scan_body, scan_system
from pybot.telemetry import ping_status, remaining_range


def main():
    status = ping_status()
    if not status.system_scanned:
        emit("Scanning system " + status.current_node, "info")
        return scan_system()

    bodies = known_bodies()
    for body in bodies:
        if not body.scanned:
            emit("Scanning body " + body.name, "info")
            return scan_body(body.id)

    for body in bodies:
        if body.scanned and len(body.elements) > 0 and not body.elements_cataloged:
            emit("Cataloging elements in " + status.current_node, "info")
            return catalog_elements()

    bearings = available_bearings()
    if len(bearings) == 0 or remaining_range() <= 0:
        emit("No outbound hop from " + status.current_node, "warn")
        return None

    target_bearing = status.resolved_direction
    if target_bearing not in bearings:
        target_bearing = bearings[0]

    hops = get("hops", 0) + 1
    set("hops", hops)
    emit("Hop " + str(hops) + " toward " + target_bearing, "info")
    return next_hop_toward(target_bearing)
```

## 6. Sorting & Debugging Without `lambda`

PyBot v1 does not include `lambda` or `sorted(..., key=...)`. Define a top-level key function and pass it to `sort_by`, `max_by`, or `min_by` from `pybot.helpers`. You can also instrument scripts with `pybot.debug` (`watch`, `dump_memory`, `breakpoint`)—safe no-ops logged to `PythonVM` in the live game and interactive pause hooks in PyBot IDE.

```python
from pybot.debug import breakpoint, dump_memory, watch
from pybot.helpers import max_by, sort_by
from pybot.state import market, ship


def price_spread(quote):
    return quote.bid - quote.ask


def price_ask(quote):
    return quote.ask


def main():
    if not market.open or len(market.prices) == 0:
        return None

    cheapest_first = sort_by(market.prices, price_ask)
    best_spread = max_by(cheapest_first, price_spread)
    watch(best_spread.symbol)
    watch(ship.credits)
    dump_memory()
    breakpoint()
    return None
```

## 7. Full Codex Victory Reference Bot

For a complete end-to-end AutoPylot script that discovers all 118 Periodic Table elements and reaches `CODEX_VICTORY` using only PyBot v1 and explicit imports, inspect `src/pybot/reference/referenceBot.py` in the repository. It demonstrates:

- Interrupt priority (`PIRATE_LOSS` → pending discovery → notices → `minigame_step()`).
- Safe `memory` list/mark helpers that obey PyBot's aliasing rules (`list(out)` copies).
- Phase-dispatched handlers (`IN_TRANSIT`, `LANDED_MINING`, `ORBITING_BODY`, `SPACEPORT_MARKET`, `SPACEPORT_WELCOME`, `STAR_SYSTEM_HUB`).
- Multi-priority route selection using `energy_for()`, `nearest_port()`, `next_hop()`, `reachable()`, and `travel_step()`.
