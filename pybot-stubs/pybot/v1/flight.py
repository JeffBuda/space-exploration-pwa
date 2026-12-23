"""Ship flight, navigation, interrupts, and priority-dispatch helpers (`pybot.v1.flight`)."""

from __future__ import annotations

from typing import Any, Callable


def handle_interrupts() -> Any:
    """Resolve pirate tolls, pending discoveries, and notices in priority order.

    Note:
        Active minigames are resolved automatically by the host via the d100 roll without
        invoking `main()`.
    """
    ...


def first_action(steps: list[Callable[[], Any]]) -> Any:
    """Call each zero-argument callable in `steps` in order and return the first non-`None` action."""
    ...


def dock_if_possible() -> Any:
    """Return `dock()` when in `Phase.STAR_SYSTEM_HUB` at a system with a spaceport, else `None`."""
    ...


def undock_if_docked() -> Any:
    """Return `undock()` when on the spaceport concourse and undocking is legal, else `None`."""
    ...


def survey() -> Any:
    """Return the next command to scan the current star system and all unscanned celestial bodies."""
    ...


def travel(system_id: str) -> Any:
    """Return the next command to plot a route hop toward `system_id` and engage warp."""
    ...


def nearest_port() -> str | None:
    """Return the closest known spaceport star system identifier, or `None` if none is known."""
    ...


def can_afford_trip(system_id: str) -> bool:
    """Return `True` when `system_id` is reachable and current ship energy covers the route cost."""
    ...


def fast_forward(tier: int = 5) -> Any:
    """Return `skip_time(tier)` when time-skipping is legal (in transit or landed mining), else `None`."""
    ...
