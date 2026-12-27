# Example Scripts & Recipes

Every script on this page uses **explicit imports** from **`pybot.v1`** (or **`pybot.v1.probe`** for Recon Probes and **`pybot.v1.freighter`** for Freighter Bots), obeys PyBot language and aliasing rules, and is **automatically verified** against the real PyBot static checker (`checkSource`) in the test suite. You can paste any of them directly into **[PyBot IDE](../../pybot-ide/)** or **Comms → PyBot**.

Active minigames are resolved automatically by the host via the seeded d100 roll while AutoPylot is active, so scripts never need minigame boilerplate.

## 1. Starter Miner (AutoPylot — `pybot.v1`)

Mines Iron (`Element.Fe`) until holding `6` units, then docks and sells at the nearest known spaceport.

```python
from pybot.v1 import Element, cargo, exchange, flight

SYMBOL = Element.Fe
TARGET_UNITS = 6


def sell_if_full():
    # Wait until we hold at least TARGET_UNITS before heading to market.
    if cargo.amount(SYMBOL) < TARGET_UNITS:
        return None
    # Dock if a spaceport is right here, otherwise trade or travel to the nearest port.
    port = flight.nearest_port()
    if port is None:
        return flight.survey()
    return flight.first_action([
        flight.dock_if_possible,
        lambda: exchange.trade(SYMBOL),
        lambda: flight.travel(port),
    ])


def main():
    # Resolve interrupts first, sell if full, otherwise keep mining.
    return flight.first_action([
        flight.handle_interrupts,
        sell_if_full,
        lambda: cargo.mine(SYMBOL, TARGET_UNITS),
    ])
```

## 2. System Scout (AutoPylot — `pybot.v1`)

Undocks from a spaceport concourse using `ship.in_spaceport_welcome()` and systematically scans the current star system and every celestial body orbiting it.

```python
from pybot.v1 import Verb, legal, ship, survey, undock


def main():
    if ship.in_spaceport_welcome() and Verb.UNDOCK in legal:
        return undock()
    return survey()
```

## 3. Careful Trader with Persistent Notes (AutoPylot — `pybot.v1`)

Records the highest bid seen in persistent `notes` across runs and sells held cargo once inside an open spaceport market.

```python
from pybot.v1 import Element, cargo, exchange, flight, notes


def trade_best_cargo():
    # Check today's highest market bid and update our persistent record if it beats the old max.
    top = exchange.highest_bid()
    if top is not None and notes.write_if_max("best_bid", top.bid):
        notes.write("best_symbol", top.symbol)

    # Read our best-paying element (defaulting to Iron) and sell all held units when legal.
    target = notes.read("best_symbol", Element.Fe)
    return cargo.sell_all(target)


def main():
    return flight.first_action([
        flight.handle_interrupts,
        trade_best_cargo,
    ])
```

## 4. Safe Navigation & Route Budgeting (AutoPylot — `pybot.v1`)

Handles pirate tolls, discovery cards, and notices via `flight.handle_interrupts()`, accelerates transit with `flight.fast_forward()`, and checks energy affordability before travelling to the nearest spaceport.

```python
from pybot.v1 import flight


def travel_to_port():
    # Find the closest known spaceport and verify our drive energy covers the trip.
    port = flight.nearest_port()
    if port is None:
        return None
    if not flight.can_afford_trip(port):
        print("Waiting for energy before hopping to " + port)
        return None
    return flight.travel(port)


def main():
    # Priority order: clear interrupts, fast-forward active transit, then plot/warp to port.
    return flight.first_action([
        flight.handle_interrupts,
        lambda: flight.fast_forward(tier=5),
        travel_to_port,
    ])
```

## 5. Phase 1 Recon Probe Explorer (`pybot.v1.probe`)

Scans each arrived star system, scans every celestial body, catalogs discovered Periodic Table elements, logs structured progress to **Comms → Log (Probe)**, counts hops in persistent `notes`, and continues along its resolved compass bearing.

```python
from pybot.v1.probe import log, notes, recon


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

## 5b. Freighter Bot Trade Loop (`pybot.v1.freighter`)

A freighter documents its whole route in the script that drives it: one comment line for each hop, and a `STOPS` list that the script follows. It buys a batch at one port, sells it at another, and otherwise flies to the next stop. `main()` returns one command per run, and the game runs it again at the same port after each trade.

```python
# Freighter loop route: 3 hops, 5h 10m of flight per lap.
#
#   hop 1: Sol -> Alpha Centauri       4.3 ly   2h 10m
#   hop 2: Alpha Centauri -> Barnard   2.1 ly   1h 05m
#   hop 3: Barnard -> Sol              5.9 ly   1h 55m
#
# Trade: buys 12 IRON at Sol and sells all of it at Barnard.
from pybot.v1.freighter import log, route, trade

STOPS = ["sol", "alpha-centauri", "barnard"]
BUY_AT = "sol"
SELL_AT = "barnard"
GOOD = "IRON"
BATCH = 12


def next_stop(here):
    return STOPS[(STOPS.index(here) + 1) % len(STOPS)]


def main():
    here = route.here()
    if here == SELL_AT and trade.held(GOOD) > 0:
        return trade.sell_all(GOOD)
    if here == BUY_AT and trade.held(GOOD) == 0:
        return trade.buy(GOOD, BATCH)
    target = next_stop(here)
    log.info("leaving " + here + " for " + target)
    return route.depart(target)
```

## 6. Dropping Down to Direct State, Commands & Debugging (`pybot.v1`)

Power users can use `ship.in_market()`, `ship.cargo_amount(...)`, `sorted(..., key=...)`, list comprehensions, `lambda`, and `pybot.v1.debug` directly alongside `pybot.v1`.

```python
from pybot.v1.debug import breakpoint, dump_memory, watch
from pybot.v1 import Verb, legal, market, sell, ship


def main():
    # Inspect the raw market record directly when open.
    if not ship.in_market() or len(market.prices) == 0:
        return None

    # Use list comprehensions, lambda, and sorted(..., key=..., reverse=True) directly.
    held_quotes = [q for q in market.prices if ship.cargo_amount(q.symbol) > 0]
    by_spread = sorted(market.prices, key=lambda q: q.bid - q.ask, reverse=True)
    best_spread = by_spread[0]

    # Emit debug telemetry (safe no-op logged to PythonVM in-game; pauses in PyBot IDE).
    watch(best_spread.symbol)
    watch(ship.credits)
    dump_memory()
    breakpoint()

    # Sell the highest-bid held element using the raw sell() command when legal.
    if len(held_quotes) > 0 and Verb.SELL in legal:
        best_held = max(held_quotes, key=lambda q: q.bid)
        return sell(best_held.symbol, ship.cargo_amount(best_held.symbol))
    return None
```

## 7. Full Codex Victory Reference Bot

For a complete end-to-end AutoPylot script that discovers all 118 Periodic Table elements and reaches `CODEX_VICTORY` using explicit `pybot.v1` imports, inspect `src/pybot/reference/referenceBot.py` in the repository. It demonstrates:

- Interrupt priority (`ship.in_pirate_loss()` → pending discovery → notices), with active minigames handled automatically by the host via the d100 roll.
- Safe `memory` list/mark helpers that obey PyBot's aliasing rules (`list(out)` copies).
- Phase-dispatched handlers using `ship.in_transit()`, `ship.is_mining()`, `ship.is_orbiting()`, `ship.in_market()`, `ship.in_spaceport_welcome()`, and `ship.in_star_system_hub()`.
- Multi-priority route selection using `energy_for()`, `nearest_port()`, `next_hop()`, `reachable()`, and `travel()`.
- Surveying by scanning: each body's `scanned` flag and `minable` list (visible after a scan) decide which body to scan, which to land on, and which system to visit next.
