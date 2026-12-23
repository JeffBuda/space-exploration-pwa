# Example Scripts & Recipes

Every script on this page uses **explicit imports**, obeys PyBot language and aliasing rules, and is **automatically verified** against the real PyBot static checker (`checkSource`) in the test suite. You can paste any of them directly into **[PyBot IDE](/space-exploration-pwa/pybot-ide/)** or **Comms → PyBot**.

Examples 1–5 use the natural-language **`pybot.fluent.v1`** layer organized by craft (`pybot.fluent.v1.ship` for AutoPylot, `pybot.fluent.v1.probe` for Recon Probes). Example 6 shows how power users can drop down directly to the raw `pybot.state` and `pybot.commands` APIs.

## 1. Starter Miner (AutoPylot — Fluent v1)

Mines Iron (`Fe`) until holding `6` units, then docks and sells at the nearest known spaceport while automatically handling interrupts and minigames.

```python
from pybot.fluent.v1.ship import cargo, exchange, flight

SYMBOL = "Fe"
TARGET_UNITS = 6


def sell_if_full():
    # Wait until we hold at least TARGET_UNITS before heading to market.
    if cargo.amount(SYMBOL) < TARGET_UNITS:
        return None
    # Dock if a spaceport is right here, otherwise trade or travel to the nearest port.
    port = flight.nearest_port()
    if port is None:
        return flight.survey_system()
    return flight.first_action([
        flight.dock_if_possible,
        lambda: exchange.trade(SYMBOL),
        lambda: flight.travel_to(port),
    ])


def main():
    # Always resolve interrupts/minigames first, sell if full, otherwise keep mining.
    return flight.first_action([
        flight.handle_interrupts,
        sell_if_full,
        lambda: cargo.mine_until(SYMBOL, TARGET_UNITS),
    ])
```

## 2. System Scout (AutoPylot — Fluent v1)

Undocks from a spaceport concourse and systematically scans the current star system and every celestial body orbiting it.

```python
from pybot.fluent.v1.ship import flight


def main():
    # Resolve minigames first, undock if still at a spaceport, then survey the system.
    return flight.first_action([
        flight.handle_minigame,
        flight.undock_if_docked,
        flight.survey_system,
    ])
```

## 3. Careful Trader with Persistent Notes (AutoPylot — Fluent v1)

Records the highest bid seen in persistent `notes` across runs and sells held cargo once inside an open spaceport market.

```python
from pybot.fluent.v1.ship import cargo, exchange, flight, notes


def trade_best_cargo():
    # Check today's highest market bid and update our persistent record if it beats the old max.
    top = exchange.highest_bid()
    if top is not None and notes.write_if_max("best_bid", top.bid):
        notes.write("best_symbol", top.symbol)

    # Read our best-paying element (defaulting to Iron) and sell all held units when legal.
    target = notes.read("best_symbol", "Fe")
    return cargo.sell_all(target)


def main():
    # Always finish any active minigame before running market trade logic.
    return flight.first_action([
        flight.handle_minigame,
        trade_best_cargo,
    ])
```

## 4. Safe Navigation & Route Budgeting (AutoPylot — Fluent v1)

Handles pirate tolls, discovery cards, and minigames via `flight.handle_interrupts()`, accelerates transit with `flight.fast_forward()`, and checks energy affordability before travelling to the nearest spaceport.

```python
from pybot.fluent.v1.ship import flight


def travel_to_port():
    # Find the closest known spaceport and verify our drive energy covers the trip.
    port = flight.nearest_port()
    if port is None:
        return None
    if not flight.can_afford_trip(port):
        print("Waiting for energy before hopping to " + port)
        return None
    return flight.travel_to(port)


def main():
    # Priority order: clear interrupts, fast-forward active transit, then plot/warp to port.
    return flight.first_action([
        flight.handle_interrupts,
        lambda: flight.fast_forward(tier=5),
        travel_to_port,
    ])
```

## 5. Phase 1 Recon Probe Explorer (Fluent v1 Probe API)

Scans each arrived star system, scans every celestial body, catalogs discovered Periodic Table elements, logs structured progress to **Comms → Log (Probe)**, counts hops in persistent `notes`, and continues along its resolved compass bearing.

```python
from pybot.fluent.v1.probe import log, notes, recon


def survey_here():
    # Scan the current system, then every unscanned body, then catalog discovered elements.
    action = recon.scan_system_and_bodies()
    if action is not None:
        log.info("Surveying " + recon.current_system())
    return action


def advance_and_count():
    # Advance along our resolved compass bearing if enough range remains.
    hop = recon.advance()
    if hop is None:
        log.warn("No outbound hop from " + recon.current_system())
        return None
    # Increment persistent hop counter and log progress to Comms -> Log (Probe).
    hops = notes.increment("hops")
    log.info("Hop " + str(hops) + " departing " + recon.current_system())
    return hop


def main():
    # Finish surveying this system completely before hopping to the next one.
    return recon.first_action([survey_here, advance_and_count])
```

## 6. Dropping Down to the Raw API (Sorting, Comprehensions & Debugging)

Power users can drop down directly to raw `pybot.state`, `pybot.commands`, `pybot.debug`, `sorted(..., key=...)`, list comprehensions, and `lambda`. You can also mix `pybot.fluent.v1` and raw `pybot.*` freely in the same script.

```python
from pybot.commands import sell
from pybot.debug import breakpoint, dump_memory, watch
from pybot.state import legal, market, ship


def main():
    # Inspect the raw market record directly when open.
    if not market.open or len(market.prices) == 0:
        return None

    # Use list comprehensions, lambda, and sorted(..., key=..., reverse=True) directly.
    held_quotes = [q for q in market.prices if ship.cargo.get(q.symbol, 0) > 0]
    by_spread = sorted(market.prices, key=lambda q: q.bid - q.ask, reverse=True)
    best_spread = by_spread[0]

    # Emit debug telemetry (safe no-op logged to PythonVM in-game; pauses in PyBot IDE).
    watch(best_spread.symbol)
    watch(ship.credits)
    dump_memory()
    breakpoint()

    # Sell the highest-bid held element using the raw sell() command when legal.
    if len(held_quotes) > 0 and "sell" in legal:
        best_held = max(held_quotes, key=lambda q: q.bid)
        return sell(best_held.symbol, ship.cargo.get(best_held.symbol, 0))
    return None
```

## 7. Full Codex Victory Reference Bot

For a complete end-to-end AutoPylot script that discovers all 118 Periodic Table elements and reaches `CODEX_VICTORY` using explicit imports, inspect `src/pybot/reference/referenceBot.py` in the repository. It demonstrates:

- Interrupt priority (`PIRATE_LOSS` → pending discovery → notices → `minigame_step()`).
- Safe `memory` list/mark helpers that obey PyBot's aliasing rules (`list(out)` copies).
- Phase-dispatched handlers (`IN_TRANSIT`, `LANDED_MINING`, `ORBITING_BODY`, `SPACEPORT_MARKET`, `SPACEPORT_WELCOME`, `STAR_SYSTEM_HUB`).
- Multi-priority route selection using `energy_for()`, `nearest_port()`, `next_hop()`, `reachable()`, and `travel_step()`.
