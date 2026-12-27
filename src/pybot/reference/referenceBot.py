# PyBot v1 reference script (S5-1): surveys by scanning, discovers all 118 Periodic Table elements
# and achieves CODEX_VICTORY using explicit imports only.

from pybot.v1 import (
    Verb,
    acknowledge_toll,
    back_to_system,
    buy,
    chart_edge,
    close_discovery,
    codex,
    contracts,
    dismiss_notice,
    energy_for,
    enter_market,
    land,
    leave_market,
    legal,
    market,
    memory,
    nearest_port,
    next_hop,
    orbit,
    probes,
    reachable,
    scan_body,
    scan_system,
    select_mining_element,
    sell,
    ship,
    skip_time,
    system,
    take_off,
    travel,
    undock,
    universe,
)

ELEMENT_NUM = {
    "H": 1, "He": 2, "Li": 3, "Be": 4, "B": 5, "C": 6, "N": 7, "O": 8, "F": 9, "Ne": 10,
    "Na": 11, "Mg": 12, "Al": 13, "Si": 14, "P": 15, "S": 16, "Cl": 17, "Ar": 18, "K": 19, "Ca": 20,
    "Sc": 21, "Ti": 22, "V": 23, "Cr": 24, "Mn": 25, "Fe": 26, "Co": 27, "Ni": 28, "Cu": 29, "Zn": 30,
    "Ga": 31, "Ge": 32, "As": 33, "Se": 34, "Br": 35, "Kr": 36, "Rb": 37, "Sr": 38, "Y": 39, "Zr": 40,
    "Nb": 41, "Mo": 42, "Tc": 43, "Ru": 44, "Rh": 45, "Pd": 46, "Ag": 47, "Cd": 48, "In": 49, "Sn": 50,
    "Sb": 51, "Te": 52, "I": 53, "Xe": 54, "Cs": 55, "Ba": 56, "La": 57, "Ce": 58, "Pr": 59, "Nd": 60,
    "Pm": 61, "Sm": 62, "Eu": 63, "Gd": 64, "Tb": 65, "Dy": 66, "Ho": 67, "Er": 68, "Tm": 69, "Yb": 70,
    "Lu": 71, "Hf": 72, "Ta": 73, "W": 74, "Re": 75, "Os": 76, "Ir": 77, "Pt": 78, "Au": 79, "Hg": 80,
    "Tl": 81, "Pb": 82, "Bi": 83, "Po": 84, "At": 85, "Rn": 86, "Fr": 87, "Ra": 88, "Ac": 89, "Th": 90,
    "Pa": 91, "U": 92, "Np": 93, "Pu": 94, "Am": 95, "Cm": 96, "Bk": 97, "Cf": 98, "Es": 99, "Fm": 100,
    "Md": 101, "No": 102, "Lr": 103, "Rf": 104, "Db": 105, "Sg": 106, "Bh": 107, "Hs": 108, "Mt": 109, "Ds": 110,
    "Rg": 111, "Cn": 112, "Nh": 113, "Fl": 114, "Mc": 115, "Lv": 116, "Ts": 117, "Og": 118,
}

ELEMENT_VAL = {
    "H": 10, "He": 15, "Li": 45, "Be": 55, "B": 70, "C": 30, "N": 25, "O": 35, "F": 80, "Ne": 90,
    "Na": 40, "Mg": 50, "Al": 65, "Si": 40, "P": 85, "S": 55, "Cl": 85, "Ar": 70, "K": 50, "Ca": 45,
    "Sc": 180, "Ti": 200, "V": 220, "Cr": 190, "Mn": 175, "Fe": 55, "Co": 250, "Ni": 210, "Cu": 90, "Zn": 75,
    "Ga": 230, "Ge": 215, "As": 160, "Se": 95, "Br": 88, "Kr": 100, "Rb": 260, "Sr": 240, "Y": 270, "Zr": 250,
    "Nb": 280, "Mo": 230, "Tc": 300, "Ru": 350, "Rh": 400, "Pd": 360, "Ag": 120, "Cd": 200, "In": 220, "Sn": 80,
    "Sb": 250, "Te": 210, "I": 100, "Xe": 110, "Cs": 290, "Ba": 240, "La": 295, "Ce": 260, "Pr": 285, "Nd": 270,
    "Pm": 320, "Sm": 280, "Eu": 290, "Gd": 380, "Tb": 420, "Dy": 410, "Ho": 430, "Er": 370, "Tm": 440, "Yb": 360,
    "Lu": 310, "Hf": 400, "Ta": 450, "W": 420, "Re": 480, "Os": 600, "Ir": 620, "Pt": 580, "Au": 550, "Hg": 560,
    "Tl": 520, "Pb": 480, "Bi": 510, "Po": 570, "At": 530, "Rn": 500, "Fr": 650, "Ra": 610, "Ac": 660, "Th": 590,
    "Pa": 630, "U": 570, "Np": 680, "Pu": 640, "Am": 670, "Cm": 700, "Bk": 660, "Cf": 720, "Es": 750, "Fm": 710,
    "Md": 760, "No": 700, "Lr": 730, "Rf": 780, "Db": 750, "Sg": 790, "Bh": 800, "Hs": 770, "Mt": 820, "Ds": 810,
    "Rg": 850, "Cn": 840, "Nh": 880, "Fl": 830, "Mc": 870, "Lv": 860, "Ts": 900, "Og": 890,
}

# floor(1.35 ** tier) for tier 0..20.
SKIP_SECONDS = [
    1, 1, 1, 2, 3, 4, 6, 8, 11, 14, 20, 27, 36, 49, 66, 90, 121, 164, 221, 299, 403,
]

CODEX_SIZE = 118
UNSCANNED_BODY_WORTH = 1
CASH_RESERVE = 1200
MINE_CASH_THRESHOLD = 10000
MINING_CARGO_TARGET = 40
NORMAL_MIN_RATE = 3500
EMERGENCY_CREDITS = 2500
EMERGENCY_MIN_RATE = 900


def has_mark(key, item):
    text = memory.get(key, "")
    return ("|" + item + "|") in text


def add_mark(key, item):
    text = memory.get(key, "")
    token = "|" + item + "|"
    if token not in text:
        memory[key] = text + token


def remove_from_list(key, item):
    old = memory.get(key, [])
    out = []
    for entry in old:
        if entry != item:
            out.append(entry)
    memory[key] = list(out)


def add_to_list(key, item):
    old = memory.get(key, [])
    out = []
    found = False
    for entry in old:
        if entry == item:
            found = True
        out.append(entry)
    if not found:
        out.append(item)
    memory[key] = list(out)


def is_discovered(symbol):
    num = ELEMENT_NUM.get(symbol, 0)
    if num == 0:
        return True
    return num in codex.discovered_elements


def best_skip_tier(seconds):
    best = 0
    tier = 0
    while tier < len(SKIP_SECONDS):
        if SKIP_SECONDS[tier] <= seconds:
            best = tier
        tier += 1
    return best


def first_undiscovered(symbols):
    for sym in symbols:
        if not is_discovered(sym):
            return sym
    return None


def element_rate(symbol):
    val = ELEMENT_VAL.get(symbol, 0)
    if val <= 65:
        return val * 90
    if val <= 120:
        return val * 30
    if val <= 320:
        return val * 9
    if val <= 480:
        return val * 3
    return val


def richest_symbol(symbols):
    best_sym = None
    best_rate = -1
    for sym in symbols:
        rate = element_rate(sym)
        if rate > best_rate:
            best_rate = rate
            best_sym = sym
    return best_sym


def want_cash():
    goal = memory.get("cash_goal", MINE_CASH_THRESHOLD)
    return ship.credits < goal


def codex_incomplete():
    return len(codex.discovered_elements) < CODEX_SIZE


def undiscovered_in(symbols):
    out = []
    for sym in symbols:
        if not is_discovered(sym):
            out.append(sym)
    return out


def body_worth(body):
    if not body.scanned:
        if codex_incomplete():
            return UNSCANNED_BODY_WORTH
        return 0
    return len(undiscovered_in(body.minable))


def record_survey(sid):
    if not system.scanned:
        return
    unscanned = 0
    pending = []
    for body in system.bodies:
        if body.scanned:
            for sym in body.minable:
                if not is_discovered(sym) and sym not in pending:
                    pending.append(sym)
        else:
            unscanned += 1
    memory["unscanned_" + sid] = unscanned
    memory["undiscovered_" + sid] = list(pending)


def survey_worth(sid):
    return memory.get("unscanned_" + sid, 0) + len(memory.get("undiscovered_" + sid, []))


def pick_survey_target():
    best_id = None
    best_worth = 0
    best_cost = 0.0
    for sid in universe.revealed:
        if sid == ship.location:
            continue
        worth = survey_worth(sid)
        cost = energy_for(sid)
        if worth > 0 and cost is not None:
            if best_id is None or worth * (best_cost + 1.0) > best_worth * (cost + 1.0):
                best_id = sid
                best_worth = worth
                best_cost = cost
    return best_id


def pick_frontier():
    best_id = None
    best_cost = 999999999.0
    for sid in universe.revealed:
        if sid == ship.location or sid in universe.scanned_systems:
            continue
        cost = energy_for(sid)
        if cost is not None and cost < best_cost:
            best_cost = cost
            best_id = sid
    return best_id


def handle_interrupts():
    if ship.in_pirate_loss() and Verb.ACKNOWLEDGE_TOLL in legal:
        return acknowledge_toll()
    if codex.pending_discovery and Verb.CLOSE_DISCOVERY in legal:
        return close_discovery()
    if len(contracts.expired_notices) > 0 and Verb.DISMISS_NOTICE in legal:
        return dismiss_notice()
    if probes.retired_notice is not None and Verb.DISMISS_NOTICE in legal:
        return dismiss_notice()
    return None


def handle_transit():
    if ship.hop is None:
        return None
    if Verb.SKIP_TIME in legal:
        tier = best_skip_tier(ship.hop.remaining_seconds)
        return skip_time(tier)
    return None


def record_rich_system(val):
    best = memory.get("cash_val", 0)
    if val > best:
        memory["cash_val"] = val
        memory["cash_system"] = ship.location


def min_cash_rate():
    if ship.credits < EMERGENCY_CREDITS:
        return EMERGENCY_MIN_RATE
    return NORMAL_MIN_RATE


def handle_mining():
    body = system.selected_body
    if body is None:
        if Verb.TAKE_OFF in legal:
            return take_off()
        return None
    sym = first_undiscovered(body.minable)
    if sym is not None:
        if ship.mining_element != sym and Verb.SELECT_MINING_ELEMENT in legal:
            return select_mining_element(sym)
        if Verb.SKIP_TIME in legal:
            return skip_time(20)
        return None
    rich = richest_symbol(body.minable)
    if rich is not None:
        rate = element_rate(rich)
        record_rich_system(rate)
        if want_cash() and ship.cargo_used < MINING_CARGO_TARGET and rate >= min_cash_rate():
            if ship.mining_element != rich and Verb.SELECT_MINING_ELEMENT in legal:
                return select_mining_element(rich)
            if Verb.SKIP_TIME in legal:
                return skip_time(20)
            return None
    if Verb.TAKE_OFF in legal:
        return take_off()
    return None


def body_worth_landing(body):
    if not body.scanned:
        return False
    if len(undiscovered_in(body.minable)) > 0:
        return True
    rich = richest_symbol(body.minable)
    if rich is None:
        return False
    rate = element_rate(rich)
    record_rich_system(rate)
    return want_cash() and ship.cargo_used < MINING_CARGO_TARGET and rate >= min_cash_rate()


def handle_orbit():
    body = system.selected_body
    if body is None:
        if Verb.BACK_TO_SYSTEM in legal:
            return back_to_system()
        return None
    if not body.scanned and Verb.SCAN_BODY in legal:
        return scan_body(body.id)
    if body_worth_landing(body) and Verb.LAND in legal:
        return land()
    if Verb.BACK_TO_SYSTEM in legal:
        return back_to_system()
    return None


def sell_held_cargo():
    if Verb.SELL not in legal or ship.cargo_used == 0:
        return None
    for price in market.prices:
        qty = ship.cargo.get(price.symbol, 0)
        if qty > 0:
            if ship.cargo_used >= 30 or not has_mark("bought_here", price.symbol):
                return sell(price.symbol, qty)
    return None


def buy_missing_elements():
    if Verb.BUY not in legal:
        return None
    reserve = CASH_RESERVE
    if len(codex.discovered_elements) >= 117:
        reserve = 0
    best_sym = None
    best_ask = 999999999
    missing_unaffordable = False
    for price in market.prices:
        if price.atomic_number not in codex.discovered_elements:
            if price.ask <= ship.credits - reserve:
                if price.ask < best_ask:
                    best_ask = price.ask
                    best_sym = price.symbol
            else:
                missing_unaffordable = True
                goal = memory.get("cash_goal", MINE_CASH_THRESHOLD)
                needed = price.ask + CASH_RESERVE
                if needed > goal:
                    memory["cash_goal"] = needed
    if best_sym is not None:
        add_mark("bought_here", best_sym)
        return buy(best_sym, 1)
    if missing_unaffordable:
        add_to_list("pending_ports", ship.location)
    else:
        remove_from_list("pending_ports", ship.location)
    return None


def handle_market():
    if memory.get("market_loc", "") != ship.location:
        memory["market_loc"] = ship.location
        memory["bought_here"] = ""
    sell_cmd = sell_held_cargo()
    if sell_cmd is not None:
        return sell_cmd
    buy_cmd = buy_missing_elements()
    if buy_cmd is not None:
        return buy_cmd
    memory["just_left_port"] = ship.location
    add_mark("visited_ports", ship.location)
    if Verb.LEAVE_MARKET in legal:
        return leave_market()
    return None


def pick_body_in_system():
    best = None
    best_worth = 0
    for body in system.bodies:
        worth = body_worth(body)
        if worth > best_worth:
            best = body
            best_worth = worth
    if best is not None:
        return best
    if want_cash() and ship.cargo_used < MINING_CARGO_TARGET:
        floor_rate = min_cash_rate()
        for body in system.bodies:
            if body.scanned:
                rich = richest_symbol(body.minable)
                if rich is not None and element_rate(rich) >= floor_rate:
                    return body
    return None


def is_pending_port(sys_id):
    for port in memory.get("pending_ports", []):
        if port == sys_id:
            return True
    return False


def pick_next_target():
    # First priority: the surveyed system whose undiscovered elements and unscanned bodies are worth the most per energy.
    survey = pick_survey_target()
    if survey is not None:
        return survey
    # Second priority: if we have cargo to sell, go to nearest port.
    if ship.cargo_used >= 20:
        port = nearest_port()
        if port is not None and port != ship.location:
            return port
    # Third priority: explore the nearest revealed system that has not been scanned yet.
    frontier = pick_frontier()
    if frontier is not None:
        return frontier
    # Fourth priority: if we still need cash for a pending port, visit the richest known mining system.
    cash_sys = memory.get("cash_system", "")
    if want_cash() and ship.cargo_used < MINING_CARGO_TARGET and cash_sys != "" and cash_sys != ship.location:
        if reachable(cash_sys):
            return cash_sys
    # Fifth priority: visit pending ports with missing unaffordable elements.
    pending = memory.get("pending_ports", [])
    if len(pending) > 0:
        best_port = None
        best_cost = 999999999.0
        for port in pending:
            if port != ship.location:
                cost = energy_for(port)
                if cost is not None and cost < best_cost:
                    best_cost = cost
                    best_port = port
        if best_port is not None:
            return best_port
    # Fallback: revisit nearest port.
    port = nearest_port()
    if port is not None and port != ship.location:
        return port
    return None


def still_wanted(target):
    if target == "" or target == ship.location or target not in universe.revealed:
        return False
    return survey_worth(target) > 0 or target not in universe.scanned_systems


def navigate():
    target = memory.get("target", "")
    if not still_wanted(target):
        picked = pick_next_target()
        if picked is None:
            memory["target"] = ""
            return None
        target = picked
        memory["target"] = target
    hop = next_hop(target)
    if hop is None:
        if Verb.CHART_EDGE in legal:
            return chart_edge(target)
        memory["target"] = ""
        return None
    cost = energy_for(hop)
    if cost is not None and ship.energy < cost:
        return None
    return travel(target)


def handle_spaceport():
    if memory.get("last_loc", "") != ship.location:
        memory["last_loc"] = ship.location
        memory["just_left_port"] = ""
    if not system.scanned:
        if Verb.SCAN_SYSTEM in legal:
            return scan_system()
        if ship.energy < 5:
            return None
    just_left = memory.get("just_left_port", "") == ship.location
    should_enter = not has_mark("visited_ports", ship.location)
    if ship.cargo_used > 0 and not just_left:
        should_enter = True
    if is_pending_port(ship.location) and not just_left:
        should_enter = True
    if should_enter and Verb.ENTER_MARKET in legal:
        return enter_market()
    record_survey(ship.location)
    if survey_worth(ship.location) > 0 and Verb.UNDOCK in legal:
        return undock()
    return navigate()


def handle_hub():
    if memory.get("last_loc", "") != ship.location:
        memory["last_loc"] = ship.location
        memory["just_left_port"] = ""
    if not system.scanned:
        if Verb.SCAN_SYSTEM in legal:
            return scan_system()
        if ship.energy < 5:
            return None
    record_survey(ship.location)
    body = pick_body_in_system()
    if body is not None and Verb.ORBIT in legal:
        return orbit(body.id)
    return navigate()


def main():
    cmd = handle_interrupts()
    if cmd is not None:
        return cmd
    if ship.in_transit():
        return handle_transit()
    if ship.is_mining():
        return handle_mining()
    if ship.is_orbiting():
        return handle_orbit()
    if ship.in_market():
        return handle_market()
    if ship.in_spaceport_welcome():
        return handle_spaceport()
    if ship.in_star_system_hub():
        return handle_hub()
    return None
