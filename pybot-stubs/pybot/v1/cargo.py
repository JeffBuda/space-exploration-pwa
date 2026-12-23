"""Ship cargo and mining helpers (`pybot.v1.cargo`)."""

from __future__ import annotations

from pybot.v1.commands import Command
from pybot.v1.enums import Element


def amount(symbol: Element) -> int:
    """Return how many units of element `symbol` are currently held in ship cargo.

    Args:
        symbol: Element to count, such as `Element.Fe`.

    Returns:
        Units held, or `0` when the element is absent.
    """
    ...


def free_space() -> int:
    """Return remaining cargo hold capacity in units (clamped at 0).

    Returns:
        Unused cargo capacity in units.
    """
    ...


def sell_all(symbol: Element) -> Command | None:
    """Return `sell(symbol, held)` when inside a market holding `symbol`, else `None`.

    Args:
        symbol: Element symbol to sell.

    Returns:
        A sell command, or `None` when no sale is possible here.
    """
    ...


def mine(symbol: Element, units: int) -> Command | None:
    """Return the next command to land on a safe body and mine `symbol` until holding `units`.

    Args:
        symbol: Element symbol to mine.
        units: Target cargo quantity of `symbol`.

    Returns:
        The next action toward the mining target, or `None` once the target is met.
    """
    ...
