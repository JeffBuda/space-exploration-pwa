"""Recon Probe scouting and navigation helpers (`pybot.v1.probe.recon`)."""

from __future__ import annotations

from typing import Any, Callable


def status() -> Any:
    """Return the fog-safe probe telemetry snapshot."""
    ...


def current_system() -> str:
    """Return the identifier of the star system the probe currently occupies."""
    ...


def remaining_range() -> float:
    """Return remaining outbound travel range in light-years."""
    ...


def scan_system_and_bodies() -> Any:
    """Scan the current system, then every unscanned body, then catalog discovered elements."""
    ...


def advance(preferred_bearing: str | None = None) -> Any:
    """Hop onward along `preferred_bearing` or the probe's resolved compass bearing if range allows."""
    ...


def first_action(steps: list[Callable[[], Any]]) -> Any:
    """Call each zero-argument callable in `steps` in order and return the first non-`None` action."""
    ...
