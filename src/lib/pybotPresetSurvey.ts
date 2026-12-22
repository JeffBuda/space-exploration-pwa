/**
 * Full 1:1 PyBot PlayKit reimplementation of AutoBot:
 * - All 4 charter objectives (SURVEY_SYSTEMS, SCAN_CURRENT_SYSTEM, SCAN_LOCAL_BODIES, ROUTE_AND_SCAN)
 * - All 8 standing orders (energy reserve, max hops, scan systems/bodies, body filter,
 *   stop on safe/unsafe body, opt-in d100 assist)
 * - Safety guards: pirate-lane avoidance, transit credit expense check, energy reserve hold, phase gates
 * - Live progress counters, human-readable status reasons, auto-completion
 */

export const AUTOBOT_SURVEY_CHARTER_ID = 'autobot-survey-charter';

export const AUTOBOT_SURVEY_CHARTER_SOURCE = `# AutoBot Survey Charter (PlayKit / PyBot)
# Edit constants below or use the Charter & Orders panel / StarBot commands.
from pybot.state import codex, contracts, legal, memory, minigame, probes, ship, system, universe
from pybot.commands import (
    acknowledge_result,
    assist,
    back_to_system,
    clear_route,
    close_discovery,
    dismiss_notice,
    orbit,
    plot_route,
    scan_body,
    scan_system,
    undock,
    warp,
)
from pybot.queries import (
    safe_energy_for,
    safe_next_hop,
    safe_reachable,
    transit_expense,
)

DEFAULT_OBJECTIVE = "SURVEY_SYSTEMS"
DEFAULT_TARGET_SYSTEMS = 3
DEFAULT_MIN_ENERGY_RESERVE = 20
DEFAULT_MAX_HOPS = 10
DEFAULT_SCAN_SYSTEMS = True
DEFAULT_SCAN_BODIES = True
DEFAULT_BODY_FILTER = "ALL"
DEFAULT_STOP_ON_SAFE_BODY = False
DEFAULT_STOP_ON_UNSAFE_BODY = False
DEFAULT_ALLOW_MINIGAME_D100 = False
SYSTEM_SCAN_COST = 5


def get_orders():
    raw = memory.get("orders", {})
    return {
        "min_energy_reserve": raw.get("min_energy_reserve", DEFAULT_MIN_ENERGY_RESERVE),
        "max_hops": raw.get("max_hops", DEFAULT_MAX_HOPS),
        "scan_systems": raw.get("scan_systems", DEFAULT_SCAN_SYSTEMS),
        "scan_bodies": raw.get("scan_bodies", DEFAULT_SCAN_BODIES),
        "body_filter": raw.get("body_filter", DEFAULT_BODY_FILTER),
        "stop_on_safe_body": raw.get("stop_on_safe_body", DEFAULT_STOP_ON_SAFE_BODY),
        "stop_on_unsafe_body": raw.get("stop_on_unsafe_body", DEFAULT_STOP_ON_UNSAFE_BODY),
        "allow_minigame_d100": raw.get("allow_minigame_d100", DEFAULT_ALLOW_MINIGAME_D100),
    }


def get_charter():
    raw = memory.get("charter", {})
    return {
        "objective": raw.get("objective", DEFAULT_OBJECTIVE),
        "target_systems": raw.get("target_systems", DEFAULT_TARGET_SYSTEMS),
        "target_system_id": raw.get("target_system_id", None),
        "systems_surveyed": raw.get("systems_surveyed", 0),
        "bodies_scanned": raw.get("bodies_scanned", 0),
        "hops_taken": raw.get("hops_taken", 0),
        "visited_systems": list(raw.get("visited_systems", [])),
        "completed": raw.get("completed", False),
        "status_reason": raw.get("status_reason", None),
    }


def save_charter(charter, reason, holding):
    updated = dict(charter)
    updated["status_reason"] = reason
    memory["charter"] = dict(updated)
    memory["_status"] = reason
    memory["_holding"] = holding


def hold_with(charter, reason):
    save_charter(charter, reason, True)
    return None


def pause_with(charter, reason):
    save_charter(charter, reason, False)
    memory["_control"] = "PAUSE"
    return None


def complete_with(charter, reason):
    updated = dict(charter)
    updated["completed"] = True
    save_charter(dict(updated), reason, False)
    memory["_control"] = "COMPLETE"
    return None


def act_with(charter, reason, cmd):
    save_charter(charter, reason, False)
    return cmd


def sync_progress(charter, orders):
    updated = dict(charter)
    prev_loc = memory.get("_last_loc", "")
    if prev_loc != "" and prev_loc != ship.location:
        updated["hops_taken"] = updated["hops_taken"] + 1
    memory["_last_loc"] = ship.location

    seen = list(memory.get("_seen_bodies", []))
    stop_hit = None
    for body in system.bodies:
        if body.scanned and body.id not in seen:
            seen.append(body.id)
            updated["bodies_scanned"] = updated["bodies_scanned"] + 1
            if orders["stop_on_safe_body"] and body.safety == "Safe":
                stop_hit = "Stop rule triggered: safe body " + body.name
            if orders["stop_on_unsafe_body"] and body.safety == "Unsafe":
                stop_hit = "Stop rule triggered: unsafe body " + body.name
    memory["_seen_bodies"] = list(seen)
    return (dict(updated), stop_hit)


def handle_interrupts(charter):
    if codex.pending_discovery and "close_discovery" in legal:
        return act_with(charter, "Closing discovery card", close_discovery())
    if len(contracts.expired_notices) > 0 and "dismiss_notice" in legal:
        return act_with(charter, "Dismissing contract notice", dismiss_notice())
    if probes.retired_notice is not None and "dismiss_notice" in legal:
        return act_with(charter, "Dismissing probe notice", dismiss_notice())
    return None


def handle_minigame(charter, orders):
    if orders["allow_minigame_d100"]:
        if minigame.result_pending and "acknowledge_result" in legal:
            return act_with(charter, "Acknowledging d100 assist result", acknowledge_result())
        if minigame.active is not None and "assist" in legal:
            return act_with(charter, "Rolling d100 assist for minigame", assist())
        return hold_with(charter, "Waiting for minigame resolution")
    if minigame.result_pending:
        return hold_with(charter, "Waiting for you to acknowledge the minigame result")
    return hold_with(charter, "Waiting for the minigame at the helm to finish")


def duties_for(charter, orders):
    obj = charter["objective"]
    if obj == "SCAN_CURRENT_SYSTEM":
        return (True, False)
    if obj == "SCAN_LOCAL_BODIES":
        return (False, True)
    return (orders["scan_systems"], orders["scan_bodies"])


def body_matches(body, orders):
    if orders["body_filter"] == "PLANETS_ONLY":
        return body.kind == "planet"
    return True


def next_unscanned_body(orders):
    for body in system.bodies:
        if not body.scanned and body_matches(body, orders):
            return body
    return None


def system_needs_work(summary, want_sys, want_bodies, orders):
    if want_sys and not summary.scanned:
        return True
    if want_bodies:
        if orders["body_filter"] == "PLANETS_ONLY":
            return summary.scanned_planet_count < summary.planet_count
        return summary.scanned_body_count < summary.body_count
    return False


def mark_surveyed(charter):
    updated = dict(charter)
    visited = list(updated["visited_systems"])
    if ship.location not in visited:
        visited.append(ship.location)
    updated["visited_systems"] = list(visited)
    updated["systems_surveyed"] = len(visited)
    return dict(updated)


def pick_next_survey_target(charter, orders, want_sys, want_bodies):
    best_id = None
    best_energy = 999999999.0
    blocked_exists = False
    for summary in universe.systems:
        if summary.id == ship.location:
            continue
        if summary.id in charter["visited_systems"]:
            continue
        if not system_needs_work(summary, want_sys, want_bodies, orders):
            continue
        cost = safe_energy_for(summary.id)
        if cost is not None:
            if cost < best_energy:
                best_energy = cost
                best_id = summary.id
        else:
            blocked_exists = True
    return (best_id, blocked_exists)


def fly_toward(charter, orders, target_id):
    hop = safe_next_hop(target_id)
    if hop is None:
        return pause_with(charter, "No pirate-safe route available to target")
    if len(ship.route) > 0 and ship.route[0] != hop:
        if "clear_route" in legal:
            return act_with(charter, "Clearing stale route", clear_route())
    if len(ship.route) == 0:
        if "plot_route" in legal:
            return act_with(charter, "Plotting safe hop to " + hop, plot_route(hop))
        return hold_with(charter, "Waiting to plot route")
    hop_energy = safe_energy_for(hop)
    if hop_energy is None:
        return pause_with(charter, "Next hop is blocked by a pirated lane")
    reserve = orders["min_energy_reserve"]
    if hop_energy > ship.max_energy:
        return pause_with(charter, "Next hop exceeds ship max energy")
    if ship.energy - hop_energy < reserve or ship.energy < hop_energy:
        return hold_with(charter, "Charging solar energy to maintain reserve")
    fee = transit_expense(hop)
    if fee is not None and ship.credits - fee < 0:
        return pause_with(charter, "Credits too low for next transit expense")
    if "warp" in legal:
        return act_with(charter, "Warping safely to " + hop, warp())
    return hold_with(charter, "Holding before warp")


def main():
    orders = get_orders()
    charter = get_charter()

    if charter["completed"]:
        return complete_with(charter, charter["status_reason"] or "Charter complete")

    charter, stop_hit = sync_progress(charter, orders)
    if stop_hit is not None:
        return pause_with(charter, stop_hit)

    interrupt = handle_interrupts(charter)
    if interrupt is not None:
        return interrupt

    if ship.phase in ("INSTALL_GATE", "PIRATE_LOSS", "LANDED_MINING", "END_GAME"):
        return pause_with(charter, "Manual helm required in current phase")
    if ship.phase == "SPACEPORT_MARKET":
        return hold_with(charter, "Waiting for you to leave the market")
    if ship.phase == "SPACEPORT_JOB_BOARD":
        return hold_with(charter, "Waiting for you to leave the job board")
    if ship.phase == "SPACEPORT_BANK":
        return hold_with(charter, "Waiting for you to leave the bank")
    if ship.phase == "MINIGAME":
        return handle_minigame(charter, orders)
    if ship.phase == "IN_TRANSIT":
        return hold_with(charter, "In warp transit — awaiting arrival")

    want_sys, want_bodies = duties_for(charter, orders)

    if ship.phase == "ORBITING_BODY":
        body = system.selected_body
        if body is not None and not body.scanned and want_bodies and body_matches(body, orders):
            if "scan_body" in legal:
                return act_with(charter, "Scanning " + body.name, scan_body(body.id))
        if "back_to_system" in legal:
            return act_with(charter, "Returning from orbit", back_to_system())
        return hold_with(charter, "Holding in orbit")

    obj = charter["objective"]
    target_id = charter["target_system_id"]
    work_here = obj != "ROUTE_AND_SCAN" or target_id == ship.location

    if work_here:
        if want_sys and not system.scanned:
            reserve = orders["min_energy_reserve"]
            if ship.energy - SYSTEM_SCAN_COST < reserve or ship.energy < SYSTEM_SCAN_COST:
                return hold_with(charter, "Holding for energy reserve before system scan")
            if "scan_system" in legal:
                return act_with(charter, "Scanning system " + ship.location, scan_system())
        if want_bodies:
            body = next_unscanned_body(orders)
            if body is not None:
                if ship.phase == "SPACEPORT_WELCOME" and "undock" in legal:
                    return act_with(charter, "Undocking to scan " + body.name, undock())
                if "orbit" in legal:
                    return act_with(charter, "Orbiting " + body.name, orbit(body.id))
        charter = mark_surveyed(charter)

    if obj == "SCAN_CURRENT_SYSTEM":
        return complete_with(charter, "Scanned system " + ship.location)
    if obj == "SCAN_LOCAL_BODIES":
        return complete_with(
            charter,
            "Scanned " + str(charter["bodies_scanned"]) + " local bodies",
        )
    if obj == "ROUTE_AND_SCAN":
        if target_id is None or target_id == "":
            return pause_with(charter, "No target system configured for Route & Scan")
        if ship.location == target_id:
            return complete_with(charter, "Arrived and surveyed " + target_id)
        if not safe_reachable(target_id):
            return pause_with(charter, "Target system is unreachable or behind a pirated lane")
        return fly_toward(charter, orders, target_id)

    if not want_sys and not want_bodies:
        return pause_with(charter, "No scans enabled in standing orders")
    if charter["systems_surveyed"] >= charter["target_systems"]:
        return complete_with(
            charter,
            "Surveyed "
            + str(charter["systems_surveyed"])
            + " of "
            + str(charter["target_systems"])
            + " systems",
        )
    if charter["hops_taken"] >= orders["max_hops"]:
        return complete_with(
            charter,
            "Hop limit of "
            + str(orders["max_hops"])
            + " reached after surveying "
            + str(charter["systems_surveyed"])
            + " systems",
        )

    next_target, blocked = pick_next_survey_target(charter, orders, want_sys, want_bodies)
    if next_target is not None:
        return fly_toward(charter, orders, next_target)
    if blocked:
        return pause_with(charter, "Remaining systems are out of range or behind a pirated lane")
    return complete_with(charter, "All reachable known systems surveyed")
`;
