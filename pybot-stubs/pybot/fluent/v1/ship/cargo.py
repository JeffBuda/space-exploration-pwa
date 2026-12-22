"""Ship cargo and mining fluent helpers (`pybot.fluent.v1.ship.cargo`)."""

from __future__ import annotations

from typing import Any


def amount(symbol: str) -> int:
    """Return how many units of `symbol` are currently held in the ship's cargo hold.

    Args:
        symbol: Periodic Table element symbol (for example, `"Fe"`).

    Example:
        from pybot.fluent.v1.ship import cargo

        def main():
            held = cargo.amount("Fe")
            return None

    Returns:
        Integer units count currently held (`0` if absent).
    """
    ...


def free_space() -> int:
    """Return remaining trade-batch capacity units (`40 - ship.cargo_used`, clamped at `0`).

    Example:
        from pybot.fluent.v1.ship import cargo

        def main():
            room = cargo.free_space()
            return None

    Returns:
        Non-negative integer units count remaining.
    """
    ...


def sell_all(symbol: str) -> Any:
    """Return a `sell(symbol, held)` command when inside a market and holding units of `symbol`.

    Args:
        symbol: Periodic Table element symbol to sell.

    Example:
        from pybot.fluent.v1.ship import cargo

        def main():
            return cargo.sell_all("Fe")

    Returns:
        A `sell` command value, or `None` if selling is not legal or none is held.
    """
    ...


def mine_until(symbol: str, units: int) -> Any:
    """Return the next command to orbit a safe body, land, and mine `symbol` until `units` are held.

    Args:
        symbol: Periodic Table element symbol to mine.
        units: Target cargo units count to reach before taking off.

    Example:
        from pybot.fluent.v1.ship import cargo

        def main():
            return cargo.mine_until("Fe", 6)

    Returns:
        A ship command value, or `None` once the target is met.
    """
    ...
