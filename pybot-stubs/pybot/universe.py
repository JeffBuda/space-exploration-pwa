"""Read-only fog-safe universe summary exposed as `universe`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Universe:
    """Fog-safe summary of discovered systems (`universe`).

    Invariants:
        Never exposes unrevealed system identifiers.

    Attributes:
        revealed: List of revealed system identifiers. Visibility: revealed only.
        scanned_systems: List of scanned system identifiers. Visibility: revealed only.
    """

    revealed: list[str]
    scanned_systems: list[str]
