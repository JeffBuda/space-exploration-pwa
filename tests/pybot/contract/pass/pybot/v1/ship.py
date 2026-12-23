"""The player's ship, as a read-only copy."""

from __future__ import annotations

from dataclasses import dataclass

type Cargo = dict[str, int]


@dataclass(frozen=True)
class Ship:
    """A frozen copy of the ship.

    Invariants:
        Changing this copy changes nothing in the game.

    Attributes:
        energy: Remaining energy, in units of energy.
        credits: Money held, in credits.
        hidden_cargo: Cargo the crew has not counted. Visibility: hidden.
    """

    energy: float
    credits: int
    hidden_cargo: int
