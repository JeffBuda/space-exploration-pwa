"""Ship flight, navigation, interrupts, and priority-dispatch helpers (`pybot.fluent.v1.ship.flight`)."""

from __future__ import annotations

from typing import Any, Callable


def handle_minigame() -> Any:
    """Return `acknowledge_result()` or `assist()` when a minigame needs action, else `None`.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            return flight.handle_minigame()

    Returns:
        A minigame command value, or `None`.
    """
    ...


def handle_interrupts() -> Any:
    """Resolve pirate tolls, pending discoveries, notices, and active minigames in priority order.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            return flight.handle_interrupts()

    Returns:
        The next interrupt-handling command value, or `None`.
    """
    ...


def first_action(steps: list[Callable[[], Any]]) -> Any:
    """Call each zero-argument callable in `steps` in order and return the first non-`None` action.

    Args:
        steps: Ordered list of zero-argument step functions to evaluate lazily.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            return flight.first_action([flight.handle_interrupts, flight.survey_system])

    Returns:
        The first non-`None` command returned, or `None`.
    """
    ...


def dock_if_possible() -> Any:
    """Return `dock()` when in `STAR_SYSTEM_HUB` at a system with a spaceport, else `None`.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            return flight.dock_if_possible()

    Returns:
        A `dock` command value, or `None`.
    """
    ...


def undock_if_docked() -> Any:
    """Return `undock()` when on the spaceport concourse and undocking is legal, else `None`.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            return flight.undock_if_docked()

    Returns:
        An `undock` command value, or `None`.
    """
    ...


def survey_system() -> Any:
    """Return the next command to scan the current star system and all unscanned celestial bodies.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            return flight.survey_system()

    Returns:
        A survey command value, or `None` once complete.
    """
    ...


def travel_to(system_id: str) -> Any:
    """Return the next command to plot a route hop toward `system_id` and engage warp.

    Args:
        system_id: Revealed destination star system identifier.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            return flight.travel_to("sirius")

    Returns:
        A navigation command value, or `None`.
    """
    ...


def nearest_port() -> str | None:
    """Return the closest known spaceport star system identifier, or `None` if none is known.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            port = flight.nearest_port()
            return None

    Returns:
        Star system identifier string, or `None`.
    """
    ...


def can_afford_trip(system_id: str) -> bool:
    """Return `True` when `system_id` is reachable and current ship energy covers the route cost.

    Args:
        system_id: Revealed destination star system identifier.

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            ready = flight.can_afford_trip("sirius")
            return None

    Returns:
        Boolean indicating whether the ship can currently afford the trip's energy cost.
    """
    ...


def fast_forward(tier: int = 5) -> Any:
    """Return `skip_time(tier)` when time-skipping is legal (in transit or landed mining), else `None`.

    Args:
        tier: Time-skip tier (`0` to `20`, defaulting to `5`).

    Example:
        from pybot.fluent.v1.ship import flight

        def main():
            return flight.fast_forward(5)

    Returns:
        A `skip_time` command value, or `None`.
    """
    ...
