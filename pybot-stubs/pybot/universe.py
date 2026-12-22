"""Read-only fog-safe universe summary exposed as `universe`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SystemSummary:
    """Fog-safe summary of one revealed star system."""

    id: str
    name: str
    has_spaceport: bool
    scanned: bool
    body_count: int
    scanned_body_count: int
    planet_count: int
    scanned_planet_count: int
    resource_hints: list[str]


@dataclass(frozen=True)
class Universe:
    """Fog-safe summary of discovered systems (`universe`).

    Invariants:
        Never exposes unrevealed system identifiers or unscanned body safety/minables.

    Attributes:
        revealed: List of revealed system identifiers. Visibility: revealed only.
        scanned_systems: List of scanned system identifiers. Visibility: revealed only.
        systems: Fog-safe summaries of each revealed system. Visibility: revealed only.
        known_pirate_edges: Edge identifiers already known by the player to have pirates.
    """

    revealed: list[str]
    scanned_systems: list[str]
    systems: list[SystemSummary]
    known_pirate_edges: list[str]
