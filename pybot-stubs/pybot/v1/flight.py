"""Ship flight, navigation, interrupts, and priority-dispatch helpers (`pybot.v1.flight`)."""

from __future__ import annotations

from typing import Any, Callable


def handle_interrupts() -> Any:
    """Resolve pirate tolls, pending discoveries, and notices in priority order.

    Note:
        Active minigames are resolved automatically by the host via the d100 roll without
        invoking `main()`.

    Returns:
        The next interrupt action, or `None` when nothing is pending.
    """
    ...


def first_action(steps: list[Callable[[], Any]]) -> Any:
    """Call each zero-argument callable in `steps` in order and return the first non-`None` action.

    Args:
        steps: Zero-argument callables tried in order.

    Returns:
        The first non-`None` action, or `None` when every step returns `None`.
    """
    ...


def dock_if_possible() -> Any:
    """Return `dock()` when in `Phase.STAR_SYSTEM_HUB` at a system with a spaceport, else `None`.

    Returns:
        A dock command, or `None` when docking is not possible here.
    """
    ...


def undock_if_docked() -> Any:
    """Return `undock()` when on the spaceport concourse and undocking is legal, else `None`.

    Returns:
        An undock command, or `None` when undocking is not legal here.
    """
    ...


def survey() -> Any:
    """Return the next command to scan the current star system and all unscanned celestial bodies.

    Returns:
        The next survey action.
    """
    ...


def travel(system_id: str) -> Any:
    """Return the next command to plot a route hop toward `system_id` and engage warp.

    Args:
        system_id: Destination star system identifier.

    Returns:
        The next travel action toward `system_id`.
    """
    ...


def nearest_port() -> str | None:
    """Return the closest known spaceport star system identifier, or `None` if none is known.

    Returns:
        The nearest spaceport system identifier, or `None`.
    """
    ...


def can_afford_trip(system_id: str) -> bool:
    """Return `True` when `system_id` is reachable and current ship energy covers the route cost.

    Args:
        system_id: Destination star system identifier.

    Returns:
        `True` when the trip is reachable and affordable.
    """
    ...


def fast_forward(tier: int = 5) -> Any:
    """Return `skip_time(tier)` when time-skipping is legal (in transit or landed mining), else `None`.

    Args:
        tier: Time-skip tier; larger values skip more time.

    Returns:
        A time-skip command, or `None` when time-skipping is not legal here.
    """
    ...
