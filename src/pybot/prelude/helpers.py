# The PyBot v1 helper library (API.md section 3). `from pybot.v1 import ...` binds these names.
# This file is the source: src/pybot/prelude/helpers.generated.ts is rendered from it by `npm run pybot:sync`,
# and scripts/pybot/golden.py runs it under CPython. A helper reads the game and returns the next command, or None
# when it has nothing to do now. Each one issues only verbs that `legal` lists.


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


def survey():
    if "scan_system" in legal and not system.scanned:
        return scan_system()
    if ship.is_orbiting():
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


def mine(symbol, units):
    if ship.cargo_amount(symbol) >= units:
        if ship.is_mining() and "take_off" in legal:
            return take_off()
        return None
    if ship.is_mining():
        body = system.selected_body
        if body is not None and symbol in body.minable:
            if ship.mining_element != symbol and "select_mining_element" in legal:
                return select_mining_element(symbol)
            return None
        if "take_off" in legal:
            return take_off()
        return None
    if ship.is_orbiting():
        body = system.selected_body
        if body is None or not body.scanned:
            return survey()
        if symbol in body.minable and body.safety == "Safe" and "land" in legal:
            return land()
        if "back_to_system" in legal:
            return back_to_system()
        return None
    if ship.in_star_system_hub():
        for body in system.bodies:
            if body.scanned and body.safety == "Safe" and symbol in body.minable:
                if "orbit" in legal:
                    return orbit(body.id)
                return None
        return survey()
    return None


def trade(symbol):
    if not market.open:
        if "enter_market" in legal:
            return enter_market()
        return None
    quote = _quote(symbol)
    held = ship.cargo_amount(symbol)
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


def travel(system_id):
    if ship.in_pirate_loss():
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
    if ship.has_route():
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
