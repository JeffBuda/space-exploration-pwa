"""Ship market and trading helpers (`pybot.v1.exchange`)."""

from __future__ import annotations

from pybot.v1.commands import Command
from pybot.v1.market import Price


def is_open() -> bool:
    """Return `True` when the ship is currently inside a spaceport market.

    Returns:
        `True` inside a market, otherwise `False`.
    """
    ...


def highest_bid() -> Price | None:
    """Return the market quote with the highest bid price, or `None` when market is closed.

    Returns:
        The best bid quote, or `None` when the market is closed.
    """
    ...


def quote(symbol: str) -> Price | None:
    """Return the open market quote for `symbol`, or `None` when unavailable.

    Args:
        symbol: Element symbol to quote.

    Returns:
        The quote, or `None` when the market does not list `symbol`.
    """
    ...


def trade(symbol: str) -> Command | None:
    """Return the next command to enter market, sell held `symbol` or buy what fits, then leave.

    Args:
        symbol: Element symbol to trade.

    Returns:
        The next market action toward the trade, or `None` when there is nothing to do.
    """
    ...
