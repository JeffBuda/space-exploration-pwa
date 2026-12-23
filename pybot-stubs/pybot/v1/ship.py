"""Read-only ship telemetry record exposed as the `ship` global."""

from __future__ import annotations

from dataclasses import dataclass

from pybot.v1.enums import Element, Phase


@dataclass(frozen=True)
class Hop:
    """In-flight transit leg record (`ship.hop`).

    Invariants:
        Read-only snapshot; only present while `ship.in_transit()` (`Phase.IN_TRANSIT`).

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
    """Frozen copy of the player's ship state (`ship`) with read-only convenience predicates.

    Invariants:
        Read-only snapshot; assigning to any field raises an error and changes nothing in the game.

    Attributes:
        phase: Current canonical `GamePhase` name (compare with `Phase.*` or use `ship.in_*()`). Visibility: always.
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

    phase: Phase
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

    def in_star_system_hub(self) -> bool:
        """Check whether the ship is in `Phase.STAR_SYSTEM_HUB`.

        Returns:
            `True` when `ship.phase == Phase.STAR_SYSTEM_HUB`.
        """
        ...

    def in_spaceport_welcome(self) -> bool:
        """Check whether the ship is on the spaceport concourse (`Phase.SPACEPORT_WELCOME`).

        Returns:
            `True` when `ship.phase == Phase.SPACEPORT_WELCOME`.
        """
        ...

    def in_spaceport_market(self) -> bool:
        """Check whether the ship is in the spaceport market (`Phase.SPACEPORT_MARKET`).

        Returns:
            `True` when `ship.phase == Phase.SPACEPORT_MARKET`.
        """
        ...

    def in_market(self) -> bool:
        """Alias for `in_spaceport_market()` (`Phase.SPACEPORT_MARKET`).

        Returns:
            `True` when `ship.phase == Phase.SPACEPORT_MARKET`.
        """
        ...

    def in_spaceport_job_board(self) -> bool:
        """Check whether the ship is at the spaceport job board (`Phase.SPACEPORT_JOB_BOARD`).

        Returns:
            `True` when `ship.phase == Phase.SPACEPORT_JOB_BOARD`.
        """
        ...

    def in_job_board(self) -> bool:
        """Alias for `in_spaceport_job_board()` (`Phase.SPACEPORT_JOB_BOARD`).

        Returns:
            `True` when `ship.phase == Phase.SPACEPORT_JOB_BOARD`.
        """
        ...

    def in_spaceport_bank(self) -> bool:
        """Check whether the ship is in the spaceport bank (`Phase.SPACEPORT_BANK`).

        Returns:
            `True` when `ship.phase == Phase.SPACEPORT_BANK`.
        """
        ...

    def in_bank(self) -> bool:
        """Alias for `in_spaceport_bank()` (`Phase.SPACEPORT_BANK`).

        Returns:
            `True` when `ship.phase == Phase.SPACEPORT_BANK`.
        """
        ...

    def is_docked(self) -> bool:
        """Check whether the ship is docked in any spaceport phase.

        Returns:
            `True` in concourse, market, job board, or bank phases.
        """
        ...

    def in_transit(self) -> bool:
        """Check whether the ship is warping between star systems (`Phase.IN_TRANSIT`).

        Returns:
            `True` when `ship.phase == Phase.IN_TRANSIT`.
        """
        ...

    def in_pirate_loss(self) -> bool:
        """Check whether the ship is facing a pirate ambush toll (`Phase.PIRATE_LOSS`).

        Returns:
            `True` when `ship.phase == Phase.PIRATE_LOSS`.
        """
        ...

    def is_orbiting(self) -> bool:
        """Check whether the ship is orbiting a celestial body (`Phase.ORBITING_BODY`).

        Returns:
            `True` when `ship.phase == Phase.ORBITING_BODY`.
        """
        ...

    def in_minigame(self) -> bool:
        """Check whether the ship is in `Phase.MINIGAME`.

        Returns:
            `True` when `ship.phase == Phase.MINIGAME`.
        """
        ...

    def is_mining(self) -> bool:
        """Check whether the ship is landed on a body extracting elements (`Phase.LANDED_MINING`).

        Returns:
            `True` when `ship.phase == Phase.LANDED_MINING`.
        """
        ...

    def has_route(self) -> bool:
        """Check whether at least one warp hop is plotted in `ship.route`.

        Returns:
            `True` when `len(ship.route) > 0`.
        """
        ...

    def has_cargo(self) -> bool:
        """Check whether the ship currently carries any cargo.

        Returns:
            `True` when `ship.cargo_used > 0`.
        """
        ...

    def cargo_amount(self, symbol: Element) -> int:
        """Read how many units of `symbol` are held in cargo.

        Args:
            symbol: Element symbol (e.g. `Element.Fe`).

        Returns:
            Whole unit count held in cargo (`0` when absent).
        """
        ...
