"""PyBot v1 prelude helpers imported explicitly via `from pybot.v1 import ...`."""

from __future__ import annotations

from collections.abc import Callable, Iterable, Sequence

from pybot.v1.commands import Command
from pybot.v1.enums import Element

type Sortable = int | float | str | Sequence[Sortable]


def sort_by[T, K: Sortable](items: Iterable[T], fn: Callable[[T], K]) -> list[T]:
    """Return a stably sorted copy of `items` ordered by `fn(item)`.

    Args:
        items: Elements to sort.
        fn: Key projection. Its results must be orderable with each other: numbers, strings, or lists and tuples of those.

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


def max_by[T, K: Sortable](items: Iterable[T], fn: Callable[[T], K]) -> T | None:
    """Return the item with the largest `fn(item)` value, or `None` for an empty list.

    Args:
        items: Elements to compare.
        fn: Key projection. Its results must be orderable with each other: numbers, strings, or lists and tuples of those.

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


def min_by[T, K: Sortable](items: Iterable[T], fn: Callable[[T], K]) -> T | None:
    """Return the item with the smallest `fn(item)` value, or `None` for an empty list.

    Args:
        items: Elements to compare.
        fn: Key projection. Its results must be orderable with each other: numbers, strings, or lists and tuples of those.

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


def survey() -> Command | None:
    """Return the next command to scan the current system and its unscanned bodies.

    Example:
        return survey()

    Returns:
        A command value or `None` when the current system is fully surveyed.
    """
    ...


def mine(symbol: Element, units: int) -> Command | None:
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


def trade(symbol: Element) -> Command | None:
    """Return the next command to enter the market, sell held `symbol`, or buy affordable units.

    Args:
        symbol: Element symbol to trade (e.g. `Element.Fe`).

    Example:
        return trade(Element.Fe)

    Returns:
        A command value or `None`.
    """
    ...


def travel(system_id: str) -> Command | None:
    """Return the next command to handle hazards and travel toward `system_id`.

    Args:
        system_id: Destination star system identifier.

    Example:
        return travel("sirius")

    Returns:
        A command value or `None` once arrived or while waiting on transit.
    """
    ...
