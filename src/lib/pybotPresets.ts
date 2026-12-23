/**
 * Built-in, player-editable Python preset scripts for AutoPylot and Recon Probes.
 * Survey Charter and Full Codex Explorer live in dedicated sibling modules to keep
 * each module within the ESLint file-length budget.
 */
export { AUTOBOT_SURVEY_CHARTER_ID, AUTOBOT_SURVEY_CHARTER_SOURCE } from './pybotPresetSurvey';
export { FULL_CODEX_EXPLORER_SOURCE } from './pybotPresetExplorer';

export const STARTER_MINER_SOURCE = `# Auto-Miner & Port Seller (PlayKit / PyBot v1)
# Mines a target element, respects energy reserves, and sells safely at the nearest port.
# Active minigames are resolved automatically by the host via the d100 roll.
from pybot.v1 import (
    Element,
    Verb,
    clear_route,
    dock,
    enter_market,
    leave_market,
    legal,
    market,
    memory,
    mine,
    nearest_port,
    plot_route,
    safe_energy_for,
    safe_next_hop,
    sell,
    ship,
    survey,
    system,
    transit_expense,
    undock,
    warp,
)

DEFAULT_SYMBOL = Element.Fe
DEFAULT_TARGET_UNITS = 6
DEFAULT_MIN_ENERGY_RESERVE = 20


def get_setting(section, key, fallback):
    block = memory.get(section, {})
    return block.get(key, fallback)


def main():
    symbol = get_setting("miner", "symbol", DEFAULT_SYMBOL)
    target_units = get_setting("miner", "target_units", DEFAULT_TARGET_UNITS)
    reserve = get_setting("orders", "min_energy_reserve", DEFAULT_MIN_ENERGY_RESERVE)

    held = ship.cargo_amount(symbol)
    if held >= target_units:
        if system.has_spaceport:
            if ship.in_star_system_hub() and Verb.DOCK in legal:
                memory["_status"] = "Docking to sell " + symbol
                memory["_holding"] = False
                return dock()
            if not market.open and Verb.ENTER_MARKET in legal:
                memory["_status"] = "Entering market to sell " + symbol
                memory["_holding"] = False
                return enter_market()
            if market.open and Verb.SELL in legal:
                memory["_status"] = "Selling " + str(held) + " " + symbol
                memory["_holding"] = False
                return sell(symbol, held)
            if market.open and Verb.LEAVE_MARKET in legal:
                return leave_market()
        port = nearest_port()
        if port is not None and port != ship.location:
            hop = safe_next_hop(port)
            if hop is not None:
                if ship.has_route() and ship.route[0] != hop and Verb.CLEAR_ROUTE in legal:
                    return clear_route()
                if not ship.has_route() and Verb.PLOT_ROUTE in legal:
                    memory["_status"] = "Routing to port " + port
                    memory["_holding"] = False
                    return plot_route(hop)
                cost = safe_energy_for(hop)
                fee = transit_expense(hop)
                if cost is not None and ship.energy - cost < reserve:
                    memory["_status"] = "Charging solar energy for port return"
                    memory["_holding"] = True
                    return None
                if fee is not None and ship.credits - fee < 0:
                    memory["_status"] = "Credits too low for transit"
                    memory["_control"] = "PAUSE"
                    return None
                if Verb.WARP in legal:
                    memory["_status"] = "Warping to " + hop
                    memory["_holding"] = False
                    return warp()

    if ship.in_spaceport_welcome() and Verb.UNDOCK in legal:
        memory["_status"] = "Undocking to mine " + symbol
        memory["_holding"] = False
        return undock()

    mine_cmd = mine(symbol, target_units)
    if mine_cmd is not None:
        memory["_status"] = "Mining " + symbol + " (" + str(held) + "/" + str(target_units) + ")"
        memory["_holding"] = False
        return mine_cmd

    survey_cmd = survey()
    if survey_cmd is not None:
        memory["_status"] = "Surveying for " + symbol
        memory["_holding"] = False
        return survey_cmd

    memory["_status"] = "Holding — waiting for mining cycle"
    memory["_holding"] = True
    return None
`;

export const CONTRACT_TRADER_SOURCE = `# Contract Runner & Trader (PlayKit / PyBot v1)
# Delivers active contracts, accepts safe affordable jobs, and sells cargo at spaceports.
# Active minigames are resolved automatically by the host via the d100 roll.
from pybot.v1 import (
    Verb,
    accept_contract,
    clear_route,
    complete_contract,
    contracts,
    dock,
    enter_job_board,
    enter_market,
    leave_job_board,
    leave_market,
    legal,
    market,
    memory,
    nearest_port,
    plot_route,
    safe_energy_for,
    safe_next_hop,
    safe_reachable,
    sell,
    ship,
    system,
    transit_expense,
    warp,
)

DEFAULT_CREDIT_RESERVE = 300
DEFAULT_MIN_ENERGY_RESERVE = 20


def get_setting(section, key, fallback):
    block = memory.get(section, {})
    return block.get(key, fallback)


def fly_safe(target_id, reserve):
    hop = safe_next_hop(target_id)
    if hop is None:
        memory["_status"] = "No pirate-safe route to " + target_id
        memory["_control"] = "PAUSE"
        return None
    if ship.has_route() and ship.route[0] != hop and Verb.CLEAR_ROUTE in legal:
        return clear_route()
    if not ship.has_route() and Verb.PLOT_ROUTE in legal:
        memory["_status"] = "Plotting safe route to " + target_id
        memory["_holding"] = False
        return plot_route(hop)
    cost = safe_energy_for(hop)
    if cost is not None and (ship.energy < cost or ship.energy - cost < reserve):
        memory["_status"] = "Charging solar energy to maintain reserve"
        memory["_holding"] = True
        return None
    fee = transit_expense(hop)
    if fee is not None and ship.credits - fee < 0:
        memory["_status"] = "Credits too low for transit expense"
        memory["_control"] = "PAUSE"
        return None
    if Verb.WARP in legal:
        memory["_status"] = "Warping to " + hop
        memory["_holding"] = False
        return warp()
    return None


def main():
    reserve = get_setting("orders", "min_energy_reserve", DEFAULT_MIN_ENERGY_RESERVE)
    credit_reserve = get_setting("trader", "credit_reserve", DEFAULT_CREDIT_RESERVE)

    if ship.in_transit():
        memory["_status"] = "In warp transit"
        memory["_holding"] = True
        return None

    if len(contracts.deliverable) > 0 and Verb.COMPLETE_CONTRACT in legal:
        cid = contracts.deliverable[0]
        memory["_status"] = "Completing contract " + cid
        memory["_holding"] = False
        return complete_contract(cid)

    if ship.in_market():
        if ship.has_cargo() and Verb.SELL in legal:
            for quote in market.prices:
                qty = ship.cargo_amount(quote.symbol)
                if qty > 0:
                    memory["_status"] = "Selling " + str(qty) + " " + quote.symbol
                    memory["_holding"] = False
                    return sell(quote.symbol, qty)
        if Verb.LEAVE_MARKET in legal:
            return leave_market()
        return None

    if ship.in_job_board():
        best_offer = None
        best_bid = -1
        for offer in contracts.offers:
            if offer.deposit <= ship.credits - credit_reserve and safe_reachable(offer.to):
                if offer.bid > best_bid:
                    best_bid = offer.bid
                    best_offer = offer
        if best_offer is not None and Verb.ACCEPT_CONTRACT in legal:
            memory["_status"] = "Accepting contract to " + best_offer.to
            memory["_holding"] = False
            return accept_contract(best_offer.id)
        memory["checked_board_at"] = ship.location
        if Verb.LEAVE_JOB_BOARD in legal:
            return leave_job_board()
        return None

    if len(contracts.active) > 0:
        goal = contracts.active[0].to
        if goal == ship.location and ship.in_star_system_hub() and Verb.DOCK in legal:
            return dock()
        if goal != ship.location:
            return fly_safe(goal, reserve)

    if system.has_spaceport:
        if ship.in_star_system_hub() and Verb.DOCK in legal:
            return dock()
        if ship.has_cargo() and Verb.ENTER_MARKET in legal:
            return enter_market()
        if memory.get("checked_board_at", "") != ship.location and Verb.ENTER_JOB_BOARD in legal:
            return enter_job_board()

    port = nearest_port()
    if port is not None and port != ship.location:
        return fly_safe(port, reserve)

    memory["_status"] = "Idle at port — no safe contracts available"
    memory["_holding"] = True
    return None
`;

export const RECON_PROBE_STARTER_SOURCE = `# Recon Probe Starter (PyBot v1 Probe API)
# Surveys each system completely before hopping onward and counts hops in notes.
from pybot.v1.probe import log, notes, recon


def survey_here():
    # Scan the star system, then every unscanned body, then catalog discovered elements.
    action = recon.scan_system_and_bodies()
    if action is not None:
        log.info("Surveying " + recon.current_system())
    return action


def hop_forward():
    # Move to the next system along our compass bearing if enough range remains.
    hop = recon.advance()
    if hop is None:
        log.warn("Out of outbound hops at " + recon.current_system())
        return None
    hops = notes.increment("hops")
    log.info("Hop " + str(hops) + " (" + str(recon.remaining_range()) + " LY left)")
    return hop


def main():
    # Priority order: finish surveying the current system before advancing.
    return recon.first_action([survey_here, hop_forward])
`;

export const BLANK_CUSTOM_SCRIPT_SOURCE = `# Custom AutoPylot Script (PyBot v1 API)
# Scans the current system and its bodies, resolving any interrupts first.
from pybot.v1 import flight, notes


def survey_or_hold():
    # Survey the current star system if anything remains unscanned.
    action = flight.survey()
    if action is not None:
        notes.write("_status", "Surveying current system")
        notes.write("_holding", False)
        return action
    # Otherwise hold position until the player updates this script.
    notes.write("_status", "Holding")
    notes.write("_holding", True)
    return None


def main():
    # Handle active interrupts before running custom orders.
    return flight.first_action([flight.handle_interrupts, survey_or_hold])
`;
