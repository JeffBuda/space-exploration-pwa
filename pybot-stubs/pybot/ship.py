"""Read-only ship telemetry record exposed as the `ship` global."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Hop:
    """In-flight transit leg record (`ship.hop`).

    Invariants:
        Read-only snapshot; only present while `ship.phase == "IN_TRANSIT"`.

    Attributes:
        to: Destination system identifier. Visibility: revealed.
        remaining_seconds: Remaining transit time in seconds.
        total_seconds: Total leg travel duration in seconds.
    """

    to: str
    remaining_seconds: float
    total_seconds: float


@dataclass(frozen=True)
class Ship:
    """Frozen copy of the player's ship state (`ship`).

    Invariants:
        Read-only snapshot; assigning to any field raises an error and changes nothing in the game.

    Attributes:
        phase: Current canonical `GamePhase` name. Visibility: always.
        credits: Available ship balance in credits.
        energy: Current drive energy in energy units.
        max_energy: Maximum drive energy capacity in energy units.
        location: Current star system identifier. Visibility: revealed.
        last_port: Most recently docked spaceport system identifier. Visibility: revealed.
        cargo: Mapping from element symbol to held units.
        cargo_used: Total count of cargo units held.
        route: Plotted list of destination system identifiers. Visibility: revealed.
        saved_course: Saved route list of system identifiers. Visibility: revealed.
        hop: Active transit leg record or `None`. Visibility: always.
        mining_element: Selected element symbol while mining, or `None`. Visibility: always.
        endless: Whether endless play mode is active. Visibility: always.
    """

    phase: str
    credits: int
    energy: float
    max_energy: float
    location: str
    last_port: str
    cargo: dict[str, int]
    cargo_used: int
    route: list[str]
    saved_course: list[str]
    hop: Hop | None
    mining_element: str | None
    endless: bool
