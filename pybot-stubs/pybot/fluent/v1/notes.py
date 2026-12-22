"""Shared fluent persistent memory helpers (`pybot.fluent.v1.notes`) for Ship AutoPylot and Recon Probes."""

from __future__ import annotations

from typing import Any


def read(key: str, default: Any = None) -> Any:
    """Read a value stored under `key` in persistent JSON memory, or return `default` when absent.

    Args:
        key: String key in persistent memory.
        default: Fallback value returned when `key` is not stored.

    Example:
        from pybot.fluent.v1 import notes

        def main():
            best_bid = notes.read("best_bid", 0)
            return None

    Returns:
        The stored JSON-compatible value, or `default` when `key` is absent.
    """
    ...


def write(key: str, value: Any) -> None:
    """Store a JSON-compatible `value` under `key` within the 64 KB per-entity memory cap.

    Args:
        key: String key in persistent memory.
        value: JSON-compatible value (`None`, `bool`, `int`, finite `float`, `str`, `list`, `dict`).

    Example:
        from pybot.fluent.v1 import notes

        def main():
            notes.write("best_symbol", "Fe")
            return None

    Returns:
        `None`.
    """
    ...


def delete(key: str) -> bool:
    """Remove `key` from persistent memory if present.

    Args:
        key: String key to remove from persistent memory.

    Example:
        from pybot.fluent.v1 import notes

        def main():
            notes.delete("best_bid")
            return None

    Returns:
        `True` if `key` existed and was removed, otherwise `False`.
    """
    ...


def write_if_max(key: str, candidate: int | float) -> bool:
    """Store `candidate` under `key` if no numeric baseline exists or `candidate` is strictly greater.

    Non-numeric existing values (including `None`, `bool`, `str`, `list`, `dict`) are overwritten.
    `candidate` must be a finite `int` or `float` (not `bool`).

    Args:
        key: String key in persistent memory.
        candidate: Finite `int` or `float` value to compare against the stored baseline.

    Example:
        from pybot.fluent.v1 import notes

        def main():
            if notes.write_if_max("best_bid", 42):
                notes.write("best_symbol", "Fe")
            return None

    Returns:
        `True` if `candidate` was stored as the new maximum, otherwise `False`.
    """
    ...


def increment(key: str, amount: int | float = 1) -> int | float:
    """Add `amount` to the numeric value at `key` (starting at `0` if missing or `None`) and persist it.

    Args:
        key: String key in persistent memory.
        amount: Finite `int` or `float` delta (not `bool`), defaulting to `1`.

    Example:
        from pybot.fluent.v1 import notes

        def main():
            hops = notes.increment("hops")
            return None

    Returns:
        The updated numeric total stored at `key`.
    """
    ...
