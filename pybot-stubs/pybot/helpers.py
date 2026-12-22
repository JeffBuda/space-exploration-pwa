"""PyBot prelude helpers imported explicitly via `from pybot.helpers import ...` or `from pybot import ...`."""

from __future__ import annotations

from typing import Any, Callable


def sort_by(items: list[Any], fn: Callable[[Any], Any]) -> list[Any]:
    """Return a stably sorted copy of `items` ordered by `fn(item)`.

    Args:
        items: Sequence of elements to sort.
        fn: Key projection function.

    Example:
        ```python
        from pybot.helpers import sort_by
        from pybot.state import market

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
        from pybot.helpers import max_by
        from pybot.state import market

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
        from pybot.helpers import min_by
        from pybot.state import market

        def ask_of(price):
            return price.ask

        cheapest = min_by(market.prices, ask_of)
        ```

    Returns:
        The winning item, or `None` when `items` is empty.
    """
    ...


def minigame_step() -> Any:
    """Return `acknowledge_result()` or `assist()` when a minigame needs action, else `None`.

    Example:
        step = minigame_step()
        if step is not None:
            return step

    Returns:
        A command value or `None`.
    """
    ...


def survey_step() -> Any:
    """Return the next command to scan the current system and its unscanned bodies.

    Example:
        return survey_step()

    Returns:
        A command value or `None` when the current system is fully surveyed.
    """
    ...


def mine_step(symbol: str, units: int) -> Any:
    """Return the next command to land on a safe body and mine until `units` of `symbol` are held.

    Args:
        symbol: Element symbol to extract.
        units: Target cargo units count.

    Example:
        return mine_step("Fe", 6)

    Returns:
        A command value or `None` once the target is met.
    """
    ...


def trade_step(symbol: str) -> Any:
    """Return the next command to enter the market, sell held `symbol`, or buy affordable units.

    Args:
        symbol: Element symbol to trade.

    Example:
        return trade_step("Fe")

    Returns:
        A command value or `None`.
    """
    ...


def travel_step(system_id: str) -> Any:
    """Return the next command to handle hazards and travel toward `system_id`.

    Args:
        system_id: Destination star system identifier.

    Example:
        return travel_step("sirius")

    Returns:
        A command value or `None` once arrived or while waiting on transit.
    """
    ...
