/**
 * Built-in, player-editable Python preset scripts for AutoPylot and Recon Probes.
 * Survey Charter and Full Codex Explorer live in dedicated sibling modules to keep
 * each module within the ESLint file-length budget.
 */
export { AUTOBOT_SURVEY_CHARTER_ID, AUTOBOT_SURVEY_CHARTER_SOURCE } from './pybotPresetSurvey';
export { FULL_CODEX_EXPLORER_SOURCE } from './pybotPresetExplorer';

export const STARTER_MINER_SOURCE = `# Auto-Miner & Port Seller (PlayKit / PyBot)
# Mines a target element, respects energy reserves, and sells safely at the nearest port.
from pybot.state import legal, market, memory, minigame, ship, system
from pybot.commands import (
    acknowledge_result,
    assist,
    clear_route,
    dock,
    enter_market,
    leave_market,
    plot_route,
    sell,
    undock,
    warp,
)
from pybot.helpers import mine_step, survey_step
from pybot.queries import nearest_port, safe_energy_for, safe_next_hop, transit_expense

DEFAULT_SYMBOL = "Fe"
DEFAULT_TARGET_UNITS = 6
DEFAULT_MIN_ENERGY_RESERVE = 20
DEFAULT_ALLOW_MINIGAME_D100 = False


def get_setting(section, key, fallback):
    block = memory.get(section, {})
    return block.get(key, fallback)


def main():
    symbol = get_setting("miner", "symbol", DEFAULT_SYMBOL)
    target_units = get_setting("miner", "target_units", DEFAULT_TARGET_UNITS)
    reserve = get_setting("orders", "min_energy_reserve", DEFAULT_MIN_ENERGY_RESERVE)
    allow_d100 = get_setting("orders", "allow_minigame_d100", DEFAULT_ALLOW_MINIGAME_D100)

    if ship.phase == "MINIGAME":
        if allow_d100:
            if minigame.result_pending and "acknowledge_result" in legal:
                memory["_status"] = "Acknowledging d100 assist result"
                memory["_holding"] = False
                return acknowledge_result()
            if minigame.active is not None and "assist" in legal:
                memory["_status"] = "Rolling d100 assist"
                memory["_holding"] = False
                return assist()
        memory["_status"] = "Waiting for minigame at the helm"
        memory["_holding"] = True
        return None

    held = ship.cargo.get(symbol, 0)
    if held >= target_units:
        if system.has_spaceport:
            if ship.phase == "STAR_SYSTEM_HUB" and "dock" in legal:
                memory["_status"] = "Docking to sell " + symbol
                memory["_holding"] = False
                return dock()
            if not market.open and "enter_market" in legal:
                memory["_status"] = "Entering market to sell " + symbol
                memory["_holding"] = False
                return enter_market()
            if market.open and "sell" in legal:
                memory["_status"] = "Selling " + str(held) + " " + symbol
                memory["_holding"] = False
                return sell(symbol, held)
            if market.open and "leave_market" in legal:
                return leave_market()
        port = nearest_port()
        if port is not None and port != ship.location:
            hop = safe_next_hop(port)
            if hop is not None:
                if len(ship.route) > 0 and ship.route[0] != hop and "clear_route" in legal:
                    return clear_route()
                if len(ship.route) == 0 and "plot_route" in legal:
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
                if "warp" in legal:
                    memory["_status"] = "Warping to " + hop
                    memory["_holding"] = False
                    return warp()

    if ship.phase == "SPACEPORT_WELCOME" and "undock" in legal:
        memory["_status"] = "Undocking to mine " + symbol
        memory["_holding"] = False
        return undock()

    step_cmd = mine_step(symbol, target_units)
    if step_cmd is not None:
        memory["_status"] = "Mining " + symbol + " (" + str(held) + "/" + str(target_units) + ")"
        memory["_holding"] = False
        return step_cmd

    survey_cmd = survey_step()
    if survey_cmd is not None:
        memory["_status"] = "Surveying for " + symbol
        memory["_holding"] = False
        return survey_cmd

    memory["_status"] = "Holding — waiting for mining cycle"
    memory["_holding"] = True
    return None
`;

export const CONTRACT_TRADER_SOURCE = `# Contract Runner & Trader (PlayKit / PyBot)
# Delivers active contracts, accepts safe affordable jobs, and sells cargo at spaceports.
from pybot.state import contracts, legal, market, memory, minigame, ship, system
from pybot.commands import (
    accept_contract,
    acknowledge_result,
    assist,
    clear_route,
    complete_contract,
    dock,
    enter_job_board,
    enter_market,
    leave_job_board,
    leave_market,
    plot_route,
    sell,
    warp,
)
from pybot.queries import nearest_port, safe_energy_for, safe_next_hop, safe_reachable, transit_expense

DEFAULT_CREDIT_RESERVE = 300
DEFAULT_MIN_ENERGY_RESERVE = 20
DEFAULT_ALLOW_MINIGAME_D100 = False


def get_setting(section, key, fallback):
    block = memory.get(section, {})
    return block.get(key, fallback)


def fly_safe(target_id, reserve):
    hop = safe_next_hop(target_id)
    if hop is None:
        memory["_status"] = "No pirate-safe route to " + target_id
        memory["_control"] = "PAUSE"
        return None
    if len(ship.route) > 0 and ship.route[0] != hop and "clear_route" in legal:
        return clear_route()
    if len(ship.route) == 0 and "plot_route" in legal:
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
    if "warp" in legal:
        memory["_status"] = "Warping to " + hop
        memory["_holding"] = False
        return warp()
    return None


def main():
    reserve = get_setting("orders", "min_energy_reserve", DEFAULT_MIN_ENERGY_RESERVE)
    allow_d100 = get_setting("orders", "allow_minigame_d100", DEFAULT_ALLOW_MINIGAME_D100)
    credit_reserve = get_setting("trader", "credit_reserve", DEFAULT_CREDIT_RESERVE)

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

    if len(contracts.deliverable) > 0 and "complete_contract" in legal:
        cid = contracts.deliverable[0]
        memory["_status"] = "Completing contract " + cid
        memory["_holding"] = False
        return complete_contract(cid)

    if ship.phase == "SPACEPORT_MARKET":
        if ship.cargo_used > 0 and "sell" in legal:
            for quote in market.prices:
                qty = ship.cargo.get(quote.symbol, 0)
                if qty > 0:
                    memory["_status"] = "Selling " + str(qty) + " " + quote.symbol
                    memory["_holding"] = False
                    return sell(quote.symbol, qty)
        if "leave_market" in legal:
            return leave_market()
        return None

    if ship.phase == "SPACEPORT_JOB_BOARD":
        best_offer = None
        best_bid = -1
        for offer in contracts.offers:
            if offer.deposit <= ship.credits - credit_reserve and safe_reachable(offer.to):
                if offer.bid > best_bid:
                    best_bid = offer.bid
                    best_offer = offer
        if best_offer is not None and "accept_contract" in legal:
            memory["_status"] = "Accepting contract to " + best_offer.to
            memory["_holding"] = False
            return accept_contract(best_offer.id)
        memory["checked_board_at"] = ship.location
        if "leave_job_board" in legal:
            return leave_job_board()
        return None

    if len(contracts.active) > 0:
        goal = contracts.active[0].to
        if goal == ship.location and ship.phase == "STAR_SYSTEM_HUB" and "dock" in legal:
            return dock()
        if goal != ship.location:
            return fly_safe(goal, reserve)

    if system.has_spaceport:
        if ship.phase == "STAR_SYSTEM_HUB" and "dock" in legal:
            return dock()
        if ship.cargo_used > 0 and "enter_market" in legal:
            return enter_market()
        if memory.get("checked_board_at", "") != ship.location and "enter_job_board" in legal:
            return enter_job_board()

    port = nearest_port()
    if port is not None and port != ship.location:
        return fly_safe(port, reserve)

    memory["_status"] = "Idle at port — no safe contracts available"
    memory["_holding"] = True
    return None
`;

export const RECON_PROBE_STARTER_SOURCE = `# Recon Probe Starter (Fluent v1 Probe API)
# Surveys each system completely before hopping onward and counts hops in notes.
from pybot.fluent.v1.probe import log, notes, recon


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

export const BLANK_CUSTOM_SCRIPT_SOURCE = `# Custom AutoPylot Script (Fluent v1 Ship API)
# Scans the current system and its bodies, resolving any interrupts first.
from pybot.fluent.v1.ship import flight, notes


def survey_or_hold():
    # Survey the current star system if anything remains unscanned.
    action = flight.survey_system()
    if action is not None:
        notes.write("_status", "Surveying current system")
        notes.write("_holding", False)
        return action
    # Otherwise hold position until the player updates this script.
    notes.write("_status", "Holding")
    notes.write("_holding", True)
    return None


def main():
    # Handle active minigames or interrupts before running custom orders.
    return flight.first_action([flight.handle_interrupts, survey_or_hold])
`;
