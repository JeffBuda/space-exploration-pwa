/**
 * Customizable Full Codex Explorer preset script (explicit imports, PlayKit queries,
 * opt-in d100 assist, energy reserve, and configurable cash/cargo thresholds).
 */
export const FULL_CODEX_EXPLORER_SOURCE = `# Full Codex Explorer (PlayKit / PyBot)
# Explores revealed systems, mines undiscovered elements, sells cargo, and buys missing elements.
from pybot.state import codex, contracts, legal, market, memory, minigame, probes, ship, system, universe
from pybot.commands import (
    acknowledge_result,
    acknowledge_toll,
    assist,
    back_to_system,
    buy,
    clear_route,
    close_discovery,
    dismiss_notice,
    dock,
    enter_market,
    land,
    leave_market,
    mine,
    orbit,
    plot_route,
    scan_body,
    scan_system,
    sell,
    take_off,
    undock,
    warp,
)
from pybot.queries import nearest_port, safe_energy_for, safe_next_hop, transit_expense

DEFAULT_CASH_RESERVE = 1200
DEFAULT_MIN_ENERGY_RESERVE = 15
DEFAULT_CARGO_TARGET = 30
DEFAULT_ALLOW_MINIGAME_D100 = False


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
    if len(ship.route) > 0 and ship.route[0] != hop and "clear_route" in legal:
        return clear_route()
    if len(ship.route) == 0 and "plot_route" in legal:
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
    if "warp" in legal:
        memory["_status"] = "Warping to " + hop
        memory["_holding"] = False
        return warp()
    return None


def main():
    reserve = get_setting("orders", "min_energy_reserve", DEFAULT_MIN_ENERGY_RESERVE)
    allow_d100 = get_setting("orders", "allow_minigame_d100", DEFAULT_ALLOW_MINIGAME_D100)
    cash_reserve = get_setting("explorer", "cash_reserve", DEFAULT_CASH_RESERVE)
    cargo_target = get_setting("explorer", "cargo_target", DEFAULT_CARGO_TARGET)

    if ship.phase == "PIRATE_LOSS" and "acknowledge_toll" in legal:
        return acknowledge_toll()
    if codex.pending_discovery and "close_discovery" in legal:
        return close_discovery()
    if len(contracts.expired_notices) > 0 and "dismiss_notice" in legal:
        return dismiss_notice()
    if probes.retired_notice is not None and "dismiss_notice" in legal:
        return dismiss_notice()

    if ship.phase == "MINIGAME":
        if allow_d100:
            if minigame.result_pending and "acknowledge_result" in legal:
                return acknowledge_result()
            if minigame.active is not None and "assist" in legal:
                return assist()
        memory["_status"] = "Waiting for minigame at the helm"
        memory["_holding"] = True
        return None

    if ship.phase == "IN_TRANSIT":
        memory["_status"] = "In warp transit"
        memory["_holding"] = True
        return None

    if ship.phase == "SPACEPORT_MARKET":
        if ship.cargo_used > 0 and "sell" in legal:
            for quote in market.prices:
                qty = ship.cargo.get(quote.symbol, 0)
                if qty > 0 and not has_mark("bought_here", quote.symbol):
                    memory["_status"] = "Selling " + str(qty) + " " + quote.symbol
                    return sell(quote.symbol, qty)
        if "buy" in legal:
            for quote in market.prices:
                if quote.atomic_number not in codex.discovered_elements:
                    if quote.ask <= ship.credits - cash_reserve:
                        add_mark("bought_here", quote.symbol)
                        memory["_status"] = "Buying undiscovered " + quote.symbol
                        return buy(quote.symbol, 1)
        add_mark("visited_ports", ship.location)
        if "leave_market" in legal:
            return leave_market()
        return None

    if ship.phase == "LANDED_MINING":
        body = system.selected_body
        if body is not None and ship.cargo_used < cargo_target and len(body.minable) > 0:
            sym = body.minable[0]
            if ship.mining_element != sym and "mine" in legal:
                memory["_status"] = "Mining " + sym
                return mine(sym)
            memory["_status"] = "Extracting " + sym
            memory["_holding"] = True
            return None
        if "take_off" in legal:
            return take_off()
        return None

    if ship.phase == "ORBITING_BODY":
        body = system.selected_body
        if body is None:
            if "back_to_system" in legal:
                return back_to_system()
            return None
        if not body.scanned and "scan_body" in legal:
            memory["_status"] = "Scanning " + body.name
            return scan_body(body.id)
        if body.safety == "Safe" and ship.cargo_used < cargo_target and "land" in legal:
            memory["_status"] = "Landing on " + body.name
            return land()
        if "back_to_system" in legal:
            return back_to_system()
        return None

    if not system.scanned:
        if ship.energy - 5 < reserve:
            memory["_status"] = "Charging solar energy before system scan"
            memory["_holding"] = True
            return None
        if "scan_system" in legal:
            memory["_status"] = "Scanning system " + ship.location
            return scan_system()

    if system.has_spaceport and (ship.cargo_used > 0 or not has_mark("visited_ports", ship.location)):
        if ship.phase == "STAR_SYSTEM_HUB" and "dock" in legal:
            return dock()
        if "enter_market" in legal:
            memory["bought_here"] = ""
            return enter_market()

    for body in system.bodies:
        if not body.scanned:
            if ship.phase == "SPACEPORT_WELCOME" and "undock" in legal:
                return undock()
            if "orbit" in legal:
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
    if port is not None and port != ship.location and ship.cargo_used > 0:
        return fly_safe(port, reserve)

    memory["_status"] = "All known sectors explored"
    memory["_holding"] = True
    return None
`;
