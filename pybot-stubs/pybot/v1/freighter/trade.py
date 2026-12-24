"""Freighter Bot trading helpers (`pybot.v1.freighter.trade`)."""

from __future__ import annotations

from dataclasses import dataclass

from pybot.v1.commands import Command


@dataclass(frozen=True)
class Cargo:
    """What the freighter's hold carries, returned by `cargo()`. A freighter carries one commodity at a time.

    Invariants:
        `qty` is between `0` and `capacity`, and `free_space` is `capacity - qty`. `symbol` is `None` when `qty` is `0`.
        Changing this snapshot changes nothing in the game.

    Attributes:
        symbol: Commodity symbol in the hold. Visibility: always.
        qty: Units in the hold. Visibility: always.
        capacity: Units the hold can carry. Visibility: always.
        free_space: Units of room left in the hold. Visibility: always.
    """

    symbol: str | None
    qty: int
    capacity: int
    free_space: int


@dataclass(frozen=True)
class Quote:
    """What the current port pays and charges for one commodity, returned by `quote()`.

    Invariants:
        `bid` is at most `ask`. Changing this snapshot changes nothing in the game.

    Attributes:
        symbol: Commodity symbol. Visibility: always.
        bid: Credits per unit the port pays when the freighter sells. Visibility: always.
        ask: Credits per unit the port charges when the freighter buys. Visibility: always.
    """

    symbol: str
    bid: float
    ask: float


def cargo() -> Cargo:
    """Return what the freighter's hold carries.

    Returns:
        A `Cargo` snapshot of the commodity, units, capacity and free space.

    Example:
        ```python
        from pybot.v1.freighter.trade import cargo

        def main():
            return None if cargo().qty == 0 else None
        ```
    """
    ...


def quote(symbol: str) -> Quote | None:
    """Return the current port's price for one commodity.

    Args:
        symbol: Commodity symbol to look up.

    Returns:
        A `Quote`, or `None` when the current port does not trade `symbol`.

    Example:
        ```python
        from pybot.v1.freighter.trade import quote

        def main():
            return None if quote("IRON") is None else None
        ```
    """
    ...


def held(symbol: str) -> int:
    """Return how many units of a commodity the hold carries.

    Args:
        symbol: Commodity symbol to count.

    Returns:
        Units of `symbol` in the hold, or `0` when the hold carries another commodity or nothing.

    Example:
        ```python
        from pybot.v1.freighter.trade import held

        def main():
            return None if held("IRON") == 0 else None
        ```
    """
    ...


def free_space() -> int:
    """Return the units of room left in the hold.

    Returns:
        Units of free space, between `0` and the hold's capacity.

    Example:
        ```python
        from pybot.v1.freighter.trade import free_space

        def main():
            return None if free_space() == 0 else None
        ```
    """
    ...


def buy(symbol: str, qty: int) -> Command:
    """Buy units of a commodity at the current port's ask price.

    Args:
        symbol: Commodity symbol to buy.
        qty: Units to buy. Must be a positive whole number.

    Returns:
        The buy action. The game refuses it, and the freighter faults, when the hold lacks room or holds another commodity,
        or when the settlement account cannot pay.

    Example:
        ```python
        from pybot.v1.freighter.trade import buy

        def main():
            return buy("IRON", 12)
        ```
    """
    ...


def sell(symbol: str, qty: int) -> Command:
    """Sell units of a commodity at the current port's bid price.

    Args:
        symbol: Commodity symbol to sell.
        qty: Units to sell. Must be a positive whole number.

    Returns:
        The sell action. The game refuses it, and the freighter faults, when the hold carries fewer than `qty` units.

    Example:
        ```python
        from pybot.v1.freighter.trade import sell

        def main():
            return sell("IRON", 12)
        ```
    """
    ...


def sell_all(symbol: str) -> Command | None:
    """Sell every unit of a commodity the hold carries.

    Args:
        symbol: Commodity symbol to sell.

    Returns:
        The sell action for the whole hold, or `None` when the hold carries none of `symbol`.

    Example:
        ```python
        from pybot.v1.freighter.trade import sell_all

        def main():
            return sell_all("IRON")
        ```
    """
    ...
