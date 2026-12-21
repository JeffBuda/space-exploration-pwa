# The PyBot helper library (API.md section 3). `from pybot import *` binds these names.
# This file is the source: src/pybot/prelude/helpers.generated.ts is rendered from it by `npm run pybot:sync`,
# and scripts/pybot/golden.py runs it under CPython. A helper reads the game and returns the next command, or None
# when it has nothing to do now. Each one issues only verbs that `legal` lists. The only progress a helper keeps is
# in memory under a `_helper_` key (API.md section 3), and only where the game state alone cannot say what happened.


def sort_by(items, fn):
    keyed = []
    for item in items:
        keyed.append((fn(item), len(keyed), item))
    result = []
    for entry in sorted(keyed):
        result.append(entry[2])
    return result


def max_by(items, fn):
    found = False
    best = None
    best_key = None
    for item in items:
        key = fn(item)
        if not found or key > best_key:
            found = True
            best = item
            best_key = key
    return best


def min_by(items, fn):
    found = False
    best = None
    best_key = None
    for item in items:
        key = fn(item)
        if not found or key < best_key:
            found = True
            best = item
            best_key = key
    return best


def _quote(symbol):
    for price in market.prices:
        if price.symbol == symbol:
            return price
    return None


def minigame_step():
    if minigame.result_pending:
        if "acknowledge_result" in legal:
            return acknowledge_result()
        return None
    if minigame.active is None:
        if memory.get("_helper_assisted") is not None:
            memory["_helper_assisted"] = None
        return None
    if memory.get("_helper_assisted") == minigame.active:
        return None
    if "assist" in legal:
        memory["_helper_assisted"] = minigame.active
        return assist()
    return None


def survey_step():
    if "scan_system" in legal and not system.scanned:
        return scan_system()
    if ship.phase == "ORBITING_BODY":
        body = system.selected_body
        if body is not None and not body.scanned and "scan_body" in legal:
            return scan_body(body.id)
        if "back_to_system" in legal:
            return back_to_system()
        return None
    if "orbit" in legal:
        for body in system.bodies:
            if not body.scanned:
                return orbit(body.id)
    return None


def mine_step(symbol, units):
    if ship.cargo.get(symbol, 0) >= units:
        if ship.phase == "LANDED_MINING" and "take_off" in legal:
            return take_off()
        return None
    if ship.phase == "LANDED_MINING":
        body = system.selected_body
        if body is not None and symbol in body.minable:
            if ship.mining_element != symbol and "mine" in legal:
                return mine(symbol)
            return None
        if "take_off" in legal:
            return take_off()
        return None
    if ship.phase == "ORBITING_BODY":
        body = system.selected_body
        if body is None or not body.scanned:
            return survey_step()
        if symbol in body.minable and body.safety == "Safe" and "land" in legal:
            return land()
        if "back_to_system" in legal:
            return back_to_system()
        return None
    if ship.phase == "STAR_SYSTEM_HUB":
        for body in system.bodies:
            if body.scanned and body.safety == "Safe" and symbol in body.minable:
                if "orbit" in legal:
                    return orbit(body.id)
                return None
        return survey_step()
    return None


def trade_step(symbol):
    if not market.open:
        if "enter_market" in legal:
            return enter_market()
        return None
    quote = _quote(symbol)
    held = ship.cargo.get(symbol, 0)
    if quote is not None and held > 0 and "sell" in legal:
        return sell(symbol, held)
    if quote is not None and quote.ask > 0 and "buy" in legal:
        count = ship.credits // quote.ask
        room = 40 - ship.cargo_used
        if room < count:
            count = room
        if count > 0:
            return buy(symbol, count)
    if "leave_market" in legal:
        return leave_market()
    return None


def travel_step(system_id):
    if ship.phase == "PIRATE_LOSS":
        if "acknowledge_toll" in legal:
            return acknowledge_toll()
        return None
    if "close_discovery" in legal:
        return close_discovery()
    if ship.hop is not None or ship.location == system_id:
        return None
    hop = next_hop(system_id)
    if hop is None:
        return None
    if len(ship.route) > 0:
        if ship.route[0] != hop:
            if "clear_route" in legal:
                return clear_route()
            return None
        if "warp" in legal:
            return warp()
        return None
    if "plot_route" in legal:
        return plot_route(hop)
    return None
