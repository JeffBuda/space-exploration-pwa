"""Phase 1 fog-safe navigation interface (`from pybot.nav import ...`)."""

from __future__ import annotations

from typing import Any


def next_hop_toward(bearing: str) -> Any:
    """Issue a command to depart along the best unvisited hyperlane near `bearing`.

    Args:
        bearing: Compass sector string (`"N"`, `"NE"`, `"E"`, `"SE"`, `"S"`, `"SW"`, `"W"`, `"NW"`).

    Example:
        from pybot.nav import next_hop_toward

        def main():
            return next_hop_toward("NE")

    Returns:
        A command value requesting a hop toward `bearing`.
    """
    ...


def available_bearings() -> list[str]:
    """Return the sorted compass bearings of fog-visible outgoing hyperlanes from the current system.

    Example:
        from pybot.nav import available_bearings

        def main():
            bearings = available_bearings()
            return None

    Returns:
        List of compass bearing strings in canonical compass order.
    """
    ...


def can_afford_hop(edge_id: str) -> bool:
    """Check whether remaining travel range covers the full distance of a fog-visible hyperlane.

    Args:
        edge_id: Identifier of a fog-visible outgoing hyperlane edge.

    Example:
        from pybot.nav import can_afford_hop

        def main():
            ok = can_afford_hop("sol-alpha")
            return None

    Returns:
        `True` if `edge_id` is visible and within remaining range, else `False`.
    """
    ...
