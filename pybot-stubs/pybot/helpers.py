"""PyBot v1 prelude helpers imported explicitly via `from pybot.v1 import ...` or `from pybot.helpers import ...`."""

from __future__ import annotations

from typing import Any, Callable


def sort_by(items: list[Any], fn: Callable[[Any], Any]) -> list[Any]:
    """Return a stably sorted copy of `items` ordered by `fn(item)`.

    Args:
        items: Sequence of elements to sort.
        fn: Key projection function.

    Example:
        ```python
        from pybot.v1 import market, sort_by

        def bid_of(price):
            return price.bid

        ordered = sort_by(market.prices, bid_of)
        ```

    Returns:
        A new list sorted in ascending key order.
    """
    ...


def max_by(items: list[Any], fn: Callable[[Any], Any]) -> Any:
    """Return the item with the largest `fn(item)` value, or `None` for an empty list.

    Args:
        items: Sequence of items to compare.
        fn: Key projection function.

    Example:
        ```python
        from pybot.v1 import market, max_by

        def bid_of(price):
            return price.bid

        richest = max_by(market.prices, bid_of)
        ```

    Returns:
        The winning item, or `None` when `items` is empty.
    """
    ...


def min_by(items: list[Any], fn: Callable[[Any], Any]) -> Any:
    """Return the item with the smallest `fn(item)` value, or `None` for an empty list.

    Args:
        items: Sequence of items to compare.
        fn: Key projection function.

    Example:
        ```python
        from pybot.v1 import market, min_by

        def ask_of(price):
            return price.ask

        cheapest = min_by(market.prices, ask_of)
        ```

    Returns:
        The winning item, or `None` when `items` is empty.
    """
    ...


def survey() -> Any:
    """Return the next command to scan the current system and its unscanned bodies.

    Example:
        return survey()

    Returns:
        A command value or `None` when the current system is fully surveyed.
    """
    ...


def mine(symbol: str, units: int) -> Any:
    """Return the next command to land on a safe body and mine until `units` of `symbol` are held.

    Args:
        symbol: Element symbol to extract (e.g. `Element.Fe`).
        units: Target cargo units count.

    Example:
        return mine(Element.Fe, 6)

    Returns:
        A command value or `None` once the target is met.
    """
    ...


def trade(symbol: str) -> Any:
    """Return the next command to enter the market, sell held `symbol`, or buy affordable units.

    Args:
        symbol: Element symbol to trade (e.g. `Element.Fe`).

    Example:
        return trade(Element.Fe)

    Returns:
        A command value or `None`.
    """
    ...


def travel(system_id: str) -> Any:
    """Return the next command to handle hazards and travel toward `system_id`.

    Args:
        system_id: Destination star system identifier.

    Example:
        return travel("sirius")

    Returns:
        A command value or `None` once arrived or while waiting on transit.
    """
    ...
