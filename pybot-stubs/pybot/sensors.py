"""Phase 1 fog-safe sensor interface (`from pybot.sensors import ...`)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class KnownBodyRecord:
    """Fog-safe summary of one celestial body in the scanned current system.

    Invariants:
        safety is None and elements is empty until scanned is True.
        elements_cataloged is False whenever scanned is False.

    Attributes:
        id: Visibility: celestial body identifier.
        name: Visibility: display name of the body.
        kind: Visibility: celestial body classification.
        scanned: Visibility: whether this body has been scanned.
        safety: Visibility: landing safety once scanned, else None.
        elements: Visibility: minable element symbols once scanned, else empty.
        elements_cataloged: Visibility: whether elements on this body are cataloged.
    """

    id: str
    name: str
    kind: str
    scanned: bool
    safety: str | None
    elements: list[str]
    elements_cataloged: bool


def scan_system() -> Any:
    """Issue a command to scan the current star system and reveal its bodies and lanes.

    Example:
        from pybot.sensors import scan_system

        def main():
            return scan_system()

    Returns:
        A command value requesting a system scan.
    """
    ...


def scan_body(body_id: str) -> Any:
    """Issue a command to scan one celestial body in the current star system.

    Args:
        body_id: Identifier of a visible body returned by `known_bodies()`.

    Example:
        from pybot.sensors import known_bodies, scan_body

        def main():
            bodies = known_bodies()
            if len(bodies) > 0:
                return scan_body(bodies[0].id)
            return None

    Returns:
        A command value requesting a body scan.
    """
    ...


def catalog_elements() -> Any:
    """Issue a command to catalog discovered elements from scanned bodies into the Periodic Table.

    Example:
        from pybot.sensors import catalog_elements

        def main():
            return catalog_elements()

    Returns:
        A command value requesting Periodic Table element cataloging.
    """
    ...


def known_bodies() -> list[KnownBodyRecord]:
    """Return fog-safe summaries of bodies in the current system (empty until system is scanned).

    Example:
        from pybot.sensors import known_bodies

        def main():
            bodies = known_bodies()
            return None

    Returns:
        List of `KnownBodyRecord` items for the scanned current system.
    """
    ...
