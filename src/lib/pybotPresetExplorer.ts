/**
 * Customizable Full Codex Explorer preset script (explicit `pybot.v1` imports, PlayKit queries,
 * convenience ship phase checks, energy reserve, and configurable cash/cargo thresholds).
 */
export const FULL_CODEX_EXPLORER_SOURCE = `# Full Codex Explorer (PlayKit / PyBot v1)
# Explores revealed systems, mines undiscovered elements, sells cargo, and buys missing elements.
# Active minigames are resolved automatically by the host via the d100 roll.
from pybot.v1 import (
    Safety,
    Verb,
    acknowledge_toll,
    back_to_system,
    buy,
    clear_route,
    close_discovery,
    codex,
    contracts,
    dismiss_notice,
    dock,
    enter_market,
    land,
    leave_market,
    legal,
    market,
    memory,
    nearest_port,
    orbit,
    plot_route,
    probes,
    safe_energy_for,
    safe_next_hop,
    scan_body,
    scan_system,
    select_mining_element,
    sell,
    ship,
    system,
    take_off,
    transit_expense,
    undock,
    universe,
    warp,
)

DEFAULT_CASH_RESERVE = 1200
DEFAULT_MIN_ENERGY_RESERVE = 15
DEFAULT_CARGO_TARGET = 30


def get_setting(section, key, fallback):
    block = memory.get(section, {})
    return block.get(key, fallback)


def has_mark(key, item):
    return ("|" + item + "|") in memory.get(key, "")


def add_mark(key, item):
    text = memory.get(key, "")
    token = "|" + item + "|"
    if token not in text:
        memory[key] = text + token


def fly_safe(target_id, reserve):
    hop = safe_next_hop(target_id)
    if hop is None:
        return None
    if ship.has_route() and ship.route[0] != hop and Verb.CLEAR_ROUTE in legal:
        return clear_route()
    if not ship.has_route() and Verb.PLOT_ROUTE in legal:
        memory["_status"] = "Routing to " + target_id
        memory["_holding"] = False
        return plot_route(hop)
    cost = safe_energy_for(hop)
    if cost is not None and (ship.energy < cost or ship.energy - cost < reserve):
        memory["_status"] = "Charging solar energy to maintain reserve"
        memory["_holding"] = True
        return None
    fee = transit_expense(hop)
    if fee is not None and ship.credits - fee < 0:
        memory["_status"] = "Credits too low for transit"
        memory["_control"] = "PAUSE"
        return None
    if Verb.WARP in legal:
        memory["_status"] = "Warping to " + hop
        memory["_holding"] = False
        return warp()
    return None


def main():
    reserve = get_setting("orders", "min_energy_reserve", DEFAULT_MIN_ENERGY_RESERVE)
    cash_reserve = get_setting("explorer", "cash_reserve", DEFAULT_CASH_RESERVE)
    cargo_target = get_setting("explorer", "cargo_target", DEFAULT_CARGO_TARGET)

    if ship.in_pirate_loss() and Verb.ACKNOWLEDGE_TOLL in legal:
        return acknowledge_toll()
    if codex.pending_discovery and Verb.CLOSE_DISCOVERY in legal:
        return close_discovery()
    if len(contracts.expired_notices) > 0 and Verb.DISMISS_NOTICE in legal:
        return dismiss_notice()
    if probes.retired_notice is not None and Verb.DISMISS_NOTICE in legal:
        return dismiss_notice()

    if ship.in_transit():
        memory["_status"] = "In warp transit"
        memory["_holding"] = True
        return None

    if ship.in_market():
        if ship.has_cargo() and Verb.SELL in legal:
            for quote in market.prices:
                qty = ship.cargo_amount(quote.symbol)
                if qty > 0 and not has_mark("bought_here", quote.symbol):
                    memory["_status"] = "Selling " + str(qty) + " " + quote.symbol
                    return sell(quote.symbol, qty)
        if Verb.BUY in legal:
            for quote in market.prices:
                if quote.atomic_number not in codex.discovered_elements:
                    if quote.ask <= ship.credits - cash_reserve:
                        add_mark("bought_here", quote.symbol)
                        memory["_status"] = "Buying undiscovered " + quote.symbol
                        return buy(quote.symbol, 1)
        add_mark("visited_ports", ship.location)
        if Verb.LEAVE_MARKET in legal:
            return leave_market()
        return None

    if ship.is_mining():
        body = system.selected_body
        if body is not None and ship.cargo_used < cargo_target and len(body.minable) > 0:
            sym = body.minable[0]
            if ship.mining_element != sym and Verb.SELECT_MINING_ELEMENT in legal:
                memory["_status"] = "Mining " + sym
                return select_mining_element(sym)
            memory["_status"] = "Extracting " + sym
            memory["_holding"] = True
            return None
        if Verb.TAKE_OFF in legal:
            return take_off()
        return None

    if ship.is_orbiting():
        body = system.selected_body
        if body is None:
            if Verb.BACK_TO_SYSTEM in legal:
                return back_to_system()
            return None
        if not body.scanned and Verb.SCAN_BODY in legal:
            memory["_status"] = "Scanning " + body.name
            return scan_body(body.id)
        if body.safety == Safety.SAFE and ship.cargo_used < cargo_target and Verb.LAND in legal:
            memory["_status"] = "Landing on " + body.name
            return land()
        if Verb.BACK_TO_SYSTEM in legal:
            return back_to_system()
        return None

    if not system.scanned:
        if ship.energy - 5 < reserve:
            memory["_status"] = "Charging solar energy before system scan"
            memory["_holding"] = True
            return None
        if Verb.SCAN_SYSTEM in legal:
            memory["_status"] = "Scanning system " + ship.location
            return scan_system()

    if system.has_spaceport and (ship.has_cargo() or not has_mark("visited_ports", ship.location)):
        if ship.in_star_system_hub() and Verb.DOCK in legal:
            return dock()
        if Verb.ENTER_MARKET in legal:
            memory["bought_here"] = ""
            return enter_market()

    for body in system.bodies:
        if not body.scanned:
            if ship.in_spaceport_welcome() and Verb.UNDOCK in legal:
                return undock()
            if Verb.ORBIT in legal:
                memory["_status"] = "Orbiting " + body.name
                return orbit(body.id)

    add_mark("done_systems", ship.location)
    best_id = None
    best_cost = 999999999.0
    for sid in universe.revealed:
        if sid == ship.location or has_mark("done_systems", sid):
            continue
        cost = safe_energy_for(sid)
        if cost is not None and cost < best_cost:
            best_cost = cost
            best_id = sid
    if best_id is not None:
        return fly_safe(best_id, reserve)

    port = nearest_port()
    if port is not None and port != ship.location and ship.has_cargo():
        return fly_safe(port, reserve)

    memory["_status"] = "All known sectors explored"
    memory["_holding"] = True
    return None
`;
