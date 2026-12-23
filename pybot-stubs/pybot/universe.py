"""Read-only fog-safe universe summary exposed as `universe`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SystemSummary:
    """Fog-safe summary of one revealed star system.

    Invariants:
        Only revealed systems appear in `universe.systems`; body counts never leak hidden systems.

    Attributes:
        id: Revealed star system identifier. Visibility: revealed only.
        name: Display name of the star system. Visibility: revealed only.
        has_spaceport: Whether the system hosts a dockable spaceport. Visibility: revealed only.
        scanned: Whether the star system has been scanned. Visibility: revealed only.
        body_count: Total count of celestial bodies in the system.
        scanned_body_count: Total count of scanned celestial bodies in the system.
        planet_count: Total count of planets in the system.
        scanned_planet_count: Total count of scanned planets in the system.
        resource_hints: Known element symbol hints for the system. Visibility: revealed only.
    """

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
        known_pirate_edges: Edge identifiers already known to have pirates. Visibility: revealed only.
    """

    revealed: list[str]
    scanned_systems: list[str]
    systems: list[SystemSummary]
    known_pirate_edges: list[str]
