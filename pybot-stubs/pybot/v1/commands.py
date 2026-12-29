"""Player verbs. Each returns a command value for the host to plan through the command registry."""

from __future__ import annotations

from pybot.v1.enums import Direction, ProbeTier


class Command:
    """A command value: the inert result of calling a player verb such as `warp()`.

    The host plans it after the run, when `main()` returns it. A script can return a command or pass it to
    `is_legal_action`, but cannot read anything inside it.
    """


def accept_contract(id: str) -> Command:
    """Accept a contract listing from the spaceport job board.

    Args:
        id: Listing identifier from `contracts.offers`.

    Example:
        return accept_contract(contracts.offers[0].id)

    Returns:
        A command value planned as `ACCEPT_CONTRACT`.
    """
    ...


def acknowledge_result() -> Command:
    """Acknowledge a pending minigame result so gameplay continues.

    Example:
        if minigame.result_pending:
            return acknowledge_result()

    Returns:
        A command value planned as `MINIGAME_ACKNOWLEDGE_RESULT`.
    """
    ...


def acknowledge_toll() -> Command:
    """Acknowledge a pirate ambush toll in `PIRATE_LOSS` and resume transit.

    Example:
        if ship.phase == Phase.PIRATE_LOSS:
            return acknowledge_toll()

    Returns:
        A command value planned as `ACKNOWLEDGE_PIRATE_LOSS`.
    """
    ...


def assist() -> Command:
    """Settle the active minigame using the seeded d100 assist roll.

    Example:
        if minigame.active is not None:
            return assist()

    Returns:
        A command value planned as `MINIGAME_ASSIST`.
    """
    ...


def back_to_system() -> Command:
    """Leave body orbit and return to the star system hub.

    Example:
        if ship.phase == Phase.ORBITING_BODY:
            return back_to_system()

    Returns:
        A command value planned as `BACK_TO_SYSTEM`.
    """
    ...


def buy(symbol: str, qty: int) -> Command:
    """Buy whole units of an element at the current spaceport market.

    Args:
        symbol: Element symbol listed in `market.prices`.
        qty: Positive whole count of units to purchase.

    Example:
        return buy("Fe", 5)

    Returns:
        A command value planned as `EXECUTE_TRADE` (buy).
    """
    ...


def buy_probe(tier: ProbeTier) -> Command:
    """Purchase an unmanned recon probe in the spaceport market.

    Args:
        tier: Probe tier (`ProbeTier.RECON_MK1`, `ProbeTier.RECON_MK2`, or `ProbeTier.RECON_MK3`).

    Example:
        from pybot.v1 import ProbeTier, buy_probe

        def main():
            return buy_probe(ProbeTier.RECON_MK1)

    Returns:
        A command value planned as `BUY_PROBE`.
    """
    ...


def chart_edge(system_id: str) -> Command:
    """Scan the ship's own system, naming it. A system is scanned only from inside it.

    Any other `system_id` is refused with `CommandRejected`: fly there first, then
    scan. `scan_system()` does the same without naming the system.

    Args:
        system_id: The system the ship is in (`ship.location`).

    Example:
        if not system.scanned:
            return chart_edge(ship.location)

    Returns:
        A command value planned as `CHART_FRONTIER_EDGE`.
    """
    ...


def clear_route() -> Command:
    """Clear the currently plotted multi-hop route.

    Example:
        if len(ship.route) > 0:
            return clear_route()

    Returns:
        A command value planned as `CLEAR_ROUTE`.
    """
    ...


def close_discovery() -> Command:
    """Acknowledge a pending new-element discovery card.

    Example:
        if codex.pending_discovery:
            return close_discovery()

    Returns:
        A command value planned as `ACK_DISCOVERY`.
    """
    ...


def complete_contract(id: str) -> Command:
    """Complete a deliverable active contract at the current port.

    Args:
        id: Contract identifier present in `contracts.deliverable`.

    Example:
        return complete_contract(contracts.deliverable[0])

    Returns:
        A command value planned as `COMPLETE_CONTRACT`.
    """
    ...


def dismiss_notice() -> Command:
    """Dismiss an active expired-contract or retired-probe notice.

    Example:
        if Verb.DISMISS_NOTICE in legal:
            return dismiss_notice()

    Returns:
        A command value planned as `DISMISS_EXPIRED_CONTRACT_NOTICE` or `DISMISS_PROBE_NOTICE`.
    """
    ...


def dock() -> Command:
    """Dock at the current system's spaceport from the star system hub.

    Example:
        if system.has_spaceport:
            return dock()

    Returns:
        A command value planned as `ENTER_SPACEPORT`.
    """
    ...


def enter_bank() -> Command:
    """Enter the spaceport bank from the spaceport concourse.

    Example:
        return enter_bank()

    Returns:
        A command value planned as `ENTER_BANK`.
    """
    ...


def enter_job_board() -> Command:
    """Enter the spaceport job board from the spaceport concourse.

    Example:
        return enter_job_board()

    Returns:
        A command value planned as `ENTER_JOB_BOARD`.
    """
    ...


def enter_market() -> Command:
    """Enter the spaceport market from the spaceport concourse.

    Example:
        return enter_market()

    Returns:
        A command value planned as `ENTER_MARKET`.
    """
    ...


def land() -> Command:
    """Begin landing approach onto the orbited scanned celestial body.

    Example:
        return land()

    Returns:
        A command value planned as `APPROACH_LANDING`.
    """
    ...


def launch_probe(tier: ProbeTier, direction: Direction) -> Command:
    """Launch an owned unmanned recon probe in a compass direction.

    Args:
        tier: Probe tier (`ProbeTier.RECON_MK1`, `ProbeTier.RECON_MK2`, or `ProbeTier.RECON_MK3`).
        direction: Compass heading (`Direction.N`, `Direction.NE`, ... `Direction.NW`).

    Example:
        from pybot.v1 import Direction, ProbeTier, launch_probe

        def main():
            return launch_probe(ProbeTier.RECON_MK1, Direction.N)

    Returns:
        A command value planned as `LAUNCH_PROBE`.
    """
    ...


def leave_bank() -> Command:
    """Leave the spaceport bank back to the concourse.

    Example:
        return leave_bank()

    Returns:
        A command value planned as `LEAVE_BANK`.
    """
    ...


def leave_job_board() -> Command:
    """Leave the spaceport job board back to the concourse.

    Example:
        return leave_job_board()

    Returns:
        A command value planned as `LEAVE_JOB_BOARD`.
    """
    ...


def leave_market() -> Command:
    """Leave the spaceport market back to the concourse.

    Example:
        return leave_market()

    Returns:
        A command value planned as `LEAVE_MARKET`.
    """
    ...


def load_route() -> Command:
    """Load the saved course into the active route.

    Example:
        return load_route()

    Returns:
        A command value planned as `LOAD_ROUTE_SLOT`.
    """
    ...


def select_mining_element(symbol: str) -> Command:
    """Select an element to extract while landed on a celestial body.

    Args:
        symbol: Element symbol present in `system.selected_body.minable` (e.g. `Element.Fe`).

    Example:
        from pybot.v1 import Element, select_mining_element

        return select_mining_element(Element.Fe)

    Returns:
        A command value planned as `SELECT_MINING_ELEMENT`.
    """
    ...


def orbit(body_id: str) -> Command:
    """Enter orbit around a celestial body in the current system.

    Args:
        body_id: Identifier of a body in `system.bodies`.

    Example:
        return orbit(system.bodies[0].id)

    Returns:
        A command value planned as `SELECT_BODY`.
    """
    ...


def payoff_loan(id: str) -> Command:
    """Pay off an active bank loan in full.

    Args:
        id: Active loan identifier from `loans.active`.

    Example:
        return payoff_loan(loans.active[0].id)

    Returns:
        A command value planned as `PAYOFF_LOAN`.
    """
    ...


def plot_route(system_id: str) -> Command:
    """Append a revealed neighbouring system to the active route.

    Args:
        system_id: Revealed star system identifier.

    Example:
        return plot_route("sirius")

    Returns:
        A command value planned as `PLOT_ROUTE_NODE`.
    """
    ...


def save_route() -> Command:
    """Save the active route to the ship's saved course slot.

    Example:
        return save_route()

    Returns:
        A command value planned as `SAVE_ROUTE_SLOT`.
    """
    ...


def scan_body(body_id: str) -> Command:
    """Scan the orbited celestial body to reveal its minable elements.

    Args:
        body_id: Identifier of the orbited body.

    Example:
        return scan_body(system.selected_body.id)

    Returns:
        A command value planned as `START_OR_ADVANCE_SCAN`.
    """
    ...


def scan_system() -> Command:
    """Scan the current star system to reveal outgoing hyperlanes.

    Example:
        if not system.scanned:
            return scan_system()

    Returns:
        A command value planned as `SCAN_CURRENT_SYSTEM`.
    """
    ...


def sell(symbol: str, qty: int) -> Command:
    """Sell whole units of an element from cargo at the current market.

    Args:
        symbol: Element symbol held in `ship.cargo`.
        qty: Positive whole count of units to sell.

    Example:
        return sell("Fe", 5)

    Returns:
        A command value planned as `EXECUTE_TRADE` (sell).
    """
    ...


def skip_time(tier: int) -> Command:
    """Accelerate active transit or mining using the engine's time-skip combo tier.

    Args:
        tier: Whole combo tier clamped by the engine to 0..20.

    Example:
        return skip_time(5)

    Returns:
        A command value planned as `TIME_SKIP_CLICK`.
    """
    ...


def take_loan(offer_id: str) -> Command:
    """Accept a spaceport bank loan offer.

    Args:
        offer_id: Loan offer identifier at the current port bank.

    Example:
        return take_loan("sol-offer-1")

    Returns:
        A command value planned as `TAKE_LOAN`.
    """
    ...


def take_off() -> Command:
    """Lift off from the planet surface back to body orbit.

    Example:
        return take_off()

    Returns:
        A command value planned as `TAKE_OFF`.
    """
    ...


def undock() -> Command:
    """Undock from the spaceport concourse back to the star system hub.

    Example:
        if ship.phase == Phase.SPACEPORT_WELCOME:
            return undock()

    Returns:
        A command value planned as `UNDOCK_TO_ORBIT`.
    """
    ...


def warp() -> Command:
    """Engage warp along the first leg of the plotted active route.

    Example:
        if Verb.WARP in legal:
            return warp()

    Returns:
        A command value planned as `ENGAGE_WARP`.
    """
    ...
