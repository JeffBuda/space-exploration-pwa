"""Recon Probe scouting and navigation helpers (`pybot.v1.probe.recon`)."""

from __future__ import annotations

from typing import Any, Callable

from pybot.v1.enums import Direction


def status() -> Any:
    """Return the fog-safe probe telemetry snapshot.

    Returns:
        A record with the probe's tier, status, and range fields.

    Example:
        ```python
        from pybot.v1.probe.recon import status

        def main():
            s = status()
            return s.tier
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


def scan_system_and_bodies() -> Any:
    """Scan the current system, then every unscanned body, then catalog discovered elements.

    Returns:
        The next scan action.

    Example:
        ```python
        from pybot.v1.probe.recon import scan_system_and_bodies

        def main():
            return scan_system_and_bodies()
        ```
    """
    ...


def advance(preferred_bearing: Direction | None = None) -> Any:
    """Hop onward along `preferred_bearing` or the probe's resolved compass bearing if range allows.

    Args:
        preferred_bearing: Compass bearing to try first, or `None` to use the resolved bearing.

    Returns:
        The next hop action.

    Example:
        ```python
        from pybot.v1.probe.recon import advance

        def main():
            return advance(Direction.N)
        ```
    """
    ...


def first_action(steps: list[Callable[[], Any]]) -> Any:
    """Call each zero-argument callable in `steps` in order and return the first non-`None` action.

    Args:
        steps: Zero-argument callables tried in order.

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
