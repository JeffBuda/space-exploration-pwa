"""Read-only star system and celestial body telemetry exposed as `system`."""

from __future__ import annotations

from dataclasses import dataclass

from pybot.v1.enums import BodyKind, Safety


@dataclass(frozen=True)
class Body:
    """One celestial body in the current system.

    Invariants:
        `safety` and `minable` remain hidden (`None` and `[]`) until `scanned` is `True`.

    Attributes:
        id: Unique celestial body identifier. Visibility: current system.
        name: Display name of the planet or moon. Visibility: current system.
        kind: Body classification (`BodyKind.PLANET` or `BodyKind.MOON`). Visibility: current system.
        scanned: Whether orbital scan completed. Visibility: current system.
        resource_hints: Spectral resource hints before scanning. Visibility: current system.
        safety: `Safety.SAFE`, `Safety.UNSAFE`, or `None` before scanning. Visibility: scanned only.
        minable: Minable element symbols, empty until scanned. Visibility: scanned only.
    """

    id: str
    name: str
    kind: BodyKind
    scanned: bool
    resource_hints: list[str]
    safety: Safety | None
    minable: list[str]


@dataclass(frozen=True)
class System:
    """Read-only view of the ship's current star system (`system`).

    Invariants:
        Reflects only the current system and scanned body facts.

    Attributes:
        id: Current star system identifier. Visibility: revealed.
        has_spaceport: Whether this system has a spaceport. Visibility: revealed.
        scanned: Whether a system scan has been completed here. Visibility: revealed.
        bodies: Celestial bodies orbiting this star. Visibility: current system.
        selected_body: Currently orbited body record, or `None`. Visibility: current system.
        destination_has_spaceport: Whether the current hop target has a spaceport. Visibility: revealed.
    """

    id: str
    has_spaceport: bool
    scanned: bool
    bodies: list[Body]
    selected_body: Body | None
    destination_has_spaceport: bool
