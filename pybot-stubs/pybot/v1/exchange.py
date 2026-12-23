"""Ship market and trading helpers (`pybot.v1.exchange`)."""

from __future__ import annotations

from typing import Any


def is_open() -> bool:
    """Return `True` when the ship is currently inside a spaceport market."""
    ...


def highest_bid() -> Any:
    """Return the market quote record with the highest bid price, or `None` when market is closed."""
    ...


def quote(symbol: str) -> Any:
    """Return the open market quote for `symbol`, or `None` when unavailable."""
    ...


def trade(symbol: str) -> Any:
    """Return the next command to enter market, sell held `symbol` or buy what fits, then leave."""
    ...
