"""Read-only periodic table discovery telemetry exposed as `codex`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Codex:
    """Read-only Codex progress (`codex`).

    Invariants:
        Atomic numbers are unique integers from 1 through 118.

    Attributes:
        discovered_elements: Atomic number count entries discovered so far.
        pending_discovery: Whether a new-element discovery card awaits `close_discovery()`. Visibility: always.
    """

    discovered_elements: list[int]
    pending_discovery: bool
