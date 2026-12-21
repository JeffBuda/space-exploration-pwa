"""Read-only spaceport market telemetry exposed as `market`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Price:
    """One market quote entry in `market.prices`.

    Invariants:
        `ask` is strictly greater than `bid` for every listed element.

    Attributes:
        symbol: Element symbol. Visibility: market open only.
        atomic_number: Periodic table atomic number count.
        bid: Sell quote in credits per unit.
        ask: Buy quote in credits per unit.
    """

    symbol: str
    atomic_number: int
    bid: int
    ask: int


@dataclass(frozen=True)
class Market:
    """Read-only market telemetry (`market`).

    Invariants:
        `prices` is empty unless `open` is `True`.

    Attributes:
        open: Whether the ship is currently in `SPACEPORT_MARKET`. Visibility: always.
        prices: Element quotes for the open port market. Visibility: market open only.
    """

    open: bool
    prices: list[Price]
