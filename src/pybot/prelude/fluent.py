# PyBot v1 domain standard library (`pybot.v1`).
# Written in PyBot Python and compiled into `fluent.generated.ts` by `npm run pybot:sync`.
# Each function sits directly on top of the host records, verbs, queries and helpers that `pybot.v1`
# exposes, plus the probe and freighter services reached through the internal `host` root (`host.telemetry`,
# `host.sensors`, `host.nav`, `host.log`, `host.freighter`), which no script can import.
#
# Function naming convention inside this prelude file:
#   __ship_cargo_<name>       -> pybot.v1.cargo.<name>
#   __ship_exchange_<name>    -> pybot.v1.exchange.<name>
#   __ship_flight_<name>      -> pybot.v1.flight.<name>
#   __probe_recon_<name>      -> pybot.v1.probe.recon.<name>
#   __freighter_route_<name>  -> pybot.v1.freighter.route.<name>
#   __freighter_trade_<name>  -> pybot.v1.freighter.trade.<name>
#   __entity_<name>           -> written once, published by every module named for it in `fluentPrelude.ts`
#                                (`first_action` in flight, probe.recon and freighter.route; the log levels in
#                                probe.log and freighter.log)


def __ship_cargo_amount(symbol):
    return ship.cargo_amount(symbol)


def __ship_cargo_free_space():
    room = 40 - ship.cargo_used
    if room < 0:
        return 0
    return room


def __ship_cargo_sell_all(symbol):
    held = ship.cargo_amount(symbol)
    if "sell" in legal and held > 0:
        return sell(symbol, held)
    return None


def __ship_cargo_mine(symbol, units):
    return mine(symbol, units)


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
    return trade(symbol)


def __ship_flight_handle_interrupts():
    if ship.in_pirate_loss() and "acknowledge_toll" in legal:
        return acknowledge_toll()
    if codex.pending_discovery and "close_discovery" in legal:
        return close_discovery()
    if len(contracts.expired_notices) > 0 and "dismiss_notice" in legal:
        return dismiss_notice()
    if probes.retired_notice is not None and "dismiss_notice" in legal:
        return dismiss_notice()
    return None


def __ship_flight_dock_if_possible():
    if ship.in_star_system_hub() and system.has_spaceport and "dock" in legal:
        return dock()
    return None


def __ship_flight_undock_if_docked():
    if ship.in_spaceport_welcome() and "undock" in legal:
        return undock()
    return None


def __ship_flight_survey():
    return survey()


def __ship_flight_travel(system_id):
    return travel(system_id)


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


def __probe_recon_status():
    return host.telemetry.ping_status()


def __probe_recon_current_system():
    return host.telemetry.current_node()


def __probe_recon_remaining_range():
    return host.telemetry.remaining_range()


def __probe_recon_scan_system_and_bodies():
    status = host.telemetry.ping_status()
    if not status.system_scanned:
        return host.sensors.scan_system()
    bodies = host.sensors.known_bodies()
    for body in bodies:
        if not body.scanned:
            return host.sensors.scan_body(body.id)
    for body in bodies:
        if body.scanned and len(body.elements) > 0 and not body.elements_cataloged:
            return host.sensors.catalog_elements()
    return None


def __probe_recon_advance(preferred_bearing=None):
    bearings = host.nav.available_bearings()
    if len(bearings) == 0 or host.telemetry.remaining_range() <= 0:
        return None
    status = host.telemetry.ping_status()
    target = preferred_bearing
    if target is None:
        target = status.resolved_direction
    if target not in bearings:
        target = bearings[0]
    return host.nav.next_hop_toward(target)


def __entity_first_action(steps):
    for step in steps:
        action = step()
        if action is not None:
            return action
    return None


def __entity_log_info(message):
    host.log.emit(message, "info")
    return None


def __entity_log_warn(message):
    host.log.emit(message, "warn")
    return None


def __entity_log_error(message):
    host.log.emit(message, "error")
    return None


def __freighter_route_here():
    return host.freighter.here()


def __freighter_route_lanes():
    return host.freighter.lanes()


def __freighter_route_seconds_to(node_id):
    return host.freighter.seconds_to(node_id)


def __freighter_route_depart(node_id):
    return host.freighter.depart(node_id)


def __freighter_trade_cargo():
    return host.freighter.cargo()


def __freighter_trade_quote(symbol):
    return host.freighter.quote(symbol)


def __freighter_trade_held(symbol):
    return host.freighter.held(symbol)


def __freighter_trade_free_space():
    return host.freighter.free_space()


def __freighter_trade_buy(symbol, qty):
    return host.freighter.buy(symbol, qty)


def __freighter_trade_sell(symbol, qty):
    return host.freighter.sell(symbol, qty)


def __freighter_trade_sell_all(symbol):
    held = host.freighter.held(symbol)
    if held > 0:
        return host.freighter.sell(symbol, held)
    return None
