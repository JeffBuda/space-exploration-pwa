"""Ship cargo and mining helpers (`pybot.v1.cargo`)."""

from __future__ import annotations

from typing import Any


def amount(symbol: str) -> int:
    """Return how many units of element `symbol` are currently held in ship cargo."""
    ...


def free_space() -> int:
    """Return remaining cargo hold capacity in units (clamped at 0)."""
    ...


def sell_all(symbol: str) -> Any:
    """Return `sell(symbol, held)` when inside a market holding `symbol`, else `None`."""
    ...


def mine(symbol: str, units: int) -> Any:
    """Return the next command to land on a safe body and mine `symbol` until holding `units`."""
    ...
