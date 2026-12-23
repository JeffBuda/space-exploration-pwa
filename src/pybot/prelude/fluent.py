# PyBot Fluent v1 standard library (`pybot.fluent.v1`).
# Written in PyBot Python and compiled into `fluent.generated.ts` by `npm run pybot:sync`.
# Each function sits directly on top of raw `pybot.state`, `pybot.commands`, `pybot.queries`,
# `pybot.helpers`, and Phase 1 probe virtual libraries, so power users can freely drop down.
#
# Function naming convention inside this prelude file:
#   __ship_cargo_<name>     -> pybot.fluent.v1.ship.cargo.<name>
#   __ship_exchange_<name>  -> pybot.fluent.v1.ship.exchange.<name>
#   __ship_flight_<name>    -> pybot.fluent.v1.ship.flight.<name>
#   __probe_log_<name>      -> pybot.fluent.v1.probe.log.<name>
#   __probe_recon_<name>    -> pybot.fluent.v1.probe.recon.<name>


def __ship_cargo_amount(symbol):
    return ship.cargo.get(symbol, 0)


def __ship_cargo_free_space():
    room = 40 - ship.cargo_used
    if room < 0:
        return 0
    return room


def __ship_cargo_sell_all(symbol):
    held = ship.cargo.get(symbol, 0)
    if "sell" in legal and held > 0:
        return sell(symbol, held)
    return None


def __ship_cargo_mine_until(symbol, units):
    return mine_step(symbol, units)


def __ship_exchange_is_open():
    return market.open


def __ship_exchange_highest_bid():
    if not market.open or len(market.prices) == 0:
        return None
    best = None
    for quote in market.prices:
        if best is None or quote.bid > best.bid:
            best = quote
    return best


def __ship_exchange_quote(symbol):
    for price in market.prices:
        if price.symbol == symbol:
            return price
    return None


def __ship_exchange_trade(symbol):
    return trade_step(symbol)


def __ship_flight_handle_minigame():
    return minigame_step()


def __ship_flight_handle_interrupts():
    if ship.phase == "PIRATE_LOSS" and "acknowledge_toll" in legal:
        return acknowledge_toll()
    if codex.pending_discovery and "close_discovery" in legal:
        return close_discovery()
    if len(contracts.expired_notices) > 0 and "dismiss_notice" in legal:
        return dismiss_notice()
    if probes.retired_notice is not None and "dismiss_notice" in legal:
        return dismiss_notice()
    return minigame_step()


def __ship_flight_first_action(steps):
    for step in steps:
        action = step()
        if action is not None:
            return action
    return None


def __ship_flight_dock_if_possible():
    if ship.phase == "STAR_SYSTEM_HUB" and system.has_spaceport and "dock" in legal:
        return dock()
    return None


def __ship_flight_undock_if_docked():
    if ship.phase == "SPACEPORT_WELCOME" and "undock" in legal:
        return undock()
    return None


def __ship_flight_survey_system():
    return survey_step()


def __ship_flight_travel_to(system_id):
    return travel_step(system_id)


def __ship_flight_nearest_port():
    return nearest_port()


def __ship_flight_can_afford_trip(system_id):
    if not reachable(system_id):
        return False
    needed = energy_for(system_id)
    if needed is None:
        return False
    return ship.energy >= needed


def __ship_flight_fast_forward(tier=5):
    if "skip_time" in legal:
        return skip_time(tier)
    return None


def __probe_log_info(message):
    pybot.log.emit(message, "info")
    return None


def __probe_log_warn(message):
    pybot.log.emit(message, "warn")
    return None


def __probe_log_error(message):
    pybot.log.emit(message, "error")
    return None


def __probe_recon_status():
    return pybot.telemetry.ping_status()


def __probe_recon_current_system():
    return pybot.telemetry.current_node()


def __probe_recon_remaining_range():
    return pybot.telemetry.remaining_range()


def __probe_recon_scan_system_and_bodies():
    status = pybot.telemetry.ping_status()
    if not status.system_scanned:
        return pybot.sensors.scan_system()
    bodies = pybot.sensors.known_bodies()
    for body in bodies:
        if not body.scanned:
            return pybot.sensors.scan_body(body.id)
    for body in bodies:
        if body.scanned and len(body.elements) > 0 and not body.elements_cataloged:
            return pybot.sensors.catalog_elements()
    return None


def __probe_recon_advance(preferred_bearing=None):
    bearings = pybot.nav.available_bearings()
    if len(bearings) == 0 or pybot.telemetry.remaining_range() <= 0:
        return None
    status = pybot.telemetry.ping_status()
    target = preferred_bearing
    if target is None:
        target = status.resolved_direction
    if target not in bearings:
        target = bearings[0]
    return pybot.nav.next_hop_toward(target)


def __probe_recon_first_action(steps):
    for step in steps:
        action = step()
        if action is not None:
            return action
    return None
