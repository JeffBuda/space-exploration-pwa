"""Recon Probe fog-safe exploration fluent helpers (`pybot.fluent.v1.probe.recon`)."""

from __future__ import annotations

from typing import Any, Callable


def status() -> Any:
    """Return the fog-safe telemetry snapshot for this Recon Probe.

    Example:
        from pybot.fluent.v1.probe import recon

        def main():
            snap = recon.status()
            return None

    Returns:
        Read-only probe telemetry record.
    """
    ...


def current_system() -> str:
    """Return the star system identifier where this Recon Probe is currently stationed.

    Example:
        from pybot.fluent.v1.probe import recon

        def main():
            node = recon.current_system()
            return None

    Returns:
        Current star system identifier string.
    """
    ...


def remaining_range() -> float:
    """Return remaining travel range units (light-years) available to this Recon Probe.

    Example:
        from pybot.fluent.v1.probe import recon

        def main():
            left = recon.remaining_range()
            return None

    Returns:
        Remaining travel range in light-years.
    """
    ...


def scan_system_and_bodies() -> Any:
    """Scan the current system, then every unscanned body, then catalog discovered elements.

    Example:
        from pybot.fluent.v1.probe import recon

        def main():
            return recon.scan_system_and_bodies()

    Returns:
        The next probe scan or catalog command, or `None` once the current system is complete.
    """
    ...


def advance(preferred_bearing: str | None = None) -> Any:
    """Advance one hop along `preferred_bearing` (or the probe's resolved bearing) if range allows.

    Args:
        preferred_bearing: Optional compass bearing (`"N"`, `"NE"`, `"E"`, `"SE"`, `"S"`, `"SW"`, `"W"`, `"NW"`).

    Example:
        from pybot.fluent.v1.probe import recon

        def main():
            return recon.advance()

    Returns:
        A `next_hop_toward` probe command, or `None` when no affordable outbound hop exists.
    """
    ...


def first_action(steps: list[Callable[[], Any]]) -> Any:
    """Call each zero-argument probe step callable in order and return the first non-`None` command.

    Args:
        steps: Ordered list of zero-argument probe step functions.

    Example:
        from pybot.fluent.v1.probe import recon

        def main():
            return recon.first_action([recon.scan_system_and_bodies, recon.advance])

    Returns:
        The first non-`None` probe command returned, or `None`.
    """
    ...
