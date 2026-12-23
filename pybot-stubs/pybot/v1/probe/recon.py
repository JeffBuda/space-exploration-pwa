"""Recon Probe scouting and navigation helpers (`pybot.v1.probe.recon`)."""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass

from pybot.v1.commands import Command
from pybot.v1.enums import Direction, ProbeStatus, ProbeTier


@dataclass(frozen=True)
class ProbeTelemetry:
    """A fog-safe snapshot of the probe's own telemetry, returned by `status()`.

    Invariants:
        `remaining_range` is between `0` and `max_range`, inclusive. Changing this snapshot changes nothing in the game.

    Attributes:
        id: Probe identifier. Visibility: always.
        tier: Recon Probe tier. Visibility: always.
        status: Lifecycle status. Visibility: always.
        direction: Requested compass bearing. Visibility: always.
        resolved_direction: Bearing used for the current leg, after any fallback. Visibility: always.
        current_node: Star system the probe occupies. Visibility: always.
        system_scanned: Whether the current system has been scanned. Visibility: always.
        remaining_range: Outbound range left, in light-years. Visibility: always.
        max_range: Full outbound range, in light-years. Visibility: always.
        turn_index: Turns this probe has taken so far. Visibility: always.
    """

    id: str
    tier: ProbeTier
    status: ProbeStatus
    direction: Direction
    resolved_direction: Direction
    current_node: str
    system_scanned: bool
    remaining_range: float
    max_range: float
    turn_index: int


def status() -> ProbeTelemetry:
    """Return the fog-safe probe telemetry snapshot.

    Returns:
        A `ProbeTelemetry` snapshot of the probe's tier, status, and range.

    Example:
        ```python
        from pybot.v1.probe.recon import advance, status

        def main():
            if status().remaining_range > 0:
                return advance()
            return None
        ```
    """
    ...


def current_system() -> str:
    """Return the identifier of the star system the probe currently occupies.

    Returns:
        The current star system identifier.

    Example:
        ```python
        from pybot.v1.probe.recon import current_system

        def main():
            return current_system()
        ```
    """
    ...


def remaining_range() -> float:
    """Return remaining outbound travel range in light-years.

    Returns:
        Remaining range in light-years.

    Example:
        ```python
        from pybot.v1.probe.recon import remaining_range

        def main():
            return remaining_range()
        ```
    """
    ...


def scan_system_and_bodies() -> Command | None:
    """Scan the current system, then every unscanned body, then catalog discovered elements.

    Returns:
        The next scan action, or `None` when there is nothing left to scan or catalog.

    Example:
        ```python
        from pybot.v1.probe.recon import scan_system_and_bodies

        def main():
            return scan_system_and_bodies()
        ```
    """
    ...


def advance(preferred_bearing: Direction | None = None) -> Command | None:
    """Hop onward along `preferred_bearing` or the probe's resolved compass bearing if range allows.

    Args:
        preferred_bearing: Compass bearing to try first, or `None` to use the resolved bearing.

    Returns:
        The next hop action, or `None` when no bearing is open or the probe has no range left.

    Example:
        ```python
        from pybot.v1.probe.recon import advance

        def main():
            return advance(Direction.N)
        ```
    """
    ...


def first_action(steps: Iterable[Callable[[], Command | None]]) -> Command | None:
    """Call each zero-argument callable in `steps` in order and return the first non-`None` action.

    Args:
        steps: Zero-argument callables tried in order, each returning a command or `None`.

    Returns:
        The first non-`None` action, or `None` when every step returns `None`.

    Example:
        ```python
        from pybot.v1.probe.recon import first_action, scan_system_and_bodies

        def main():
            return first_action([scan_system_and_bodies])
        ```
    """
    ...
