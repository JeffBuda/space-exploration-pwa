"""The player's ship, as a read-only copy."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Ship:
    """A frozen copy of the ship.

    Attributes:
        energy: Remaining energy, in units of energy.
    """

    energy: float
