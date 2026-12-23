"""Ship spaceport market fluent helpers (`pybot.fluent.v1.ship.exchange`)."""

from __future__ import annotations

from typing import Any


def is_open() -> bool:
    """Return `True` when the ship is currently inside an open spaceport market.

    Example:
        from pybot.fluent.v1.ship import exchange

        def main():
            if exchange.is_open():
                return None
            return None

    Returns:
        Boolean indicating whether the spaceport market is open.
    """
    ...


def highest_bid() -> Any:
    """Return the market quote record with the highest `bid`, or `None` when the market is closed or empty.

    Example:
        from pybot.fluent.v1.ship import exchange

        def main():
            top = exchange.highest_bid()
            return None

    Returns:
        A read-only market quote record, or `None`.
    """
    ...


def quote(symbol: str) -> Any:
    """Return the open market quote record for `symbol`, or `None` if unavailable.

    Args:
        symbol: Periodic Table element symbol to look up.

    Example:
        from pybot.fluent.v1.ship import exchange

        def main():
            iron = exchange.quote("Fe")
            return None

    Returns:
        A read-only market quote record, or `None`.
    """
    ...


def trade(symbol: str) -> Any:
    """Return the next command to enter the market, sell held `symbol` or buy affordable units, and leave.

    Args:
        symbol: Periodic Table element symbol to trade.

    Example:
        from pybot.fluent.v1.ship import exchange

        def main():
            return exchange.trade("Fe")

    Returns:
        A ship command value, or `None`.
    """
    ...
