"""Phase 1 probe telemetry interface (`from pybot.telemetry import ...`)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ProbeStatusRecord:
    """Read-only status snapshot for the active recon unit.

    Invariants:
        remaining_range is bounded by 0 <= remaining_range <= max_range.
        visited systems and current_node reflect only fog-visible locations.

    Attributes:
        id: Visibility: active entity identifier.
        tier: Visibility: hardware tier identifier (`recon_mk1`, `recon_mk2`, `recon_mk3`).
        status: Visibility: lifecycle status (`active`, `traveling`, `faulted`).
        direction: Visibility: requested compass bearing string.
        resolved_direction: Visibility: resolved compass bearing after fallback.
        current_node: Visibility: current star system identifier.
        system_scanned: Visibility: whether the current star system has been scanned.
        remaining_range: Remaining light-year travel budget in units.
        max_range: Maximum light-year travel budget in units.
        turn_index: Completed deterministic turn count.
    """

    id: str
    tier: str
    status: str
    direction: str
    resolved_direction: str
    current_node: str
    system_scanned: bool
    remaining_range: float
    max_range: float
    turn_index: int


def ping_status() -> ProbeStatusRecord:
    """Return the current fog-safe telemetry snapshot for this entity.

    Example:
        from pybot.telemetry import ping_status

        def main():
            status = ping_status()
            return None

    Returns:
        A read-only `ProbeStatusRecord` snapshot.
    """
    ...


def remaining_range() -> float:
    """Return the remaining travel range budget in light-year units.

    Example:
        from pybot.telemetry import remaining_range

        def main():
            left = remaining_range()
            return None

    Returns:
        Non-negative remaining travel range in light-year units.
    """
    ...


def visited_systems() -> list[str]:
    """Return the ordered list of star system identifiers visited so far.

    Example:
        from pybot.telemetry import visited_systems

        def main():
            seen = visited_systems()
            return None

    Returns:
        List of star system identifiers, origin first.
    """
    ...


def current_node() -> str:
    """Return the star system identifier where this entity is currently located.

    Example:
        from pybot.telemetry import current_node

        def main():
            here = current_node()
            return None

    Returns:
        Current star system identifier string.
    """
    ...
