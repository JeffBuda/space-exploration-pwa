"""Shared persistent JSON key-value store (`pybot.v1.notes`)."""

from __future__ import annotations

type Json = None | bool | int | float | str | list[Json] | dict[str, Json]


def read[D](key: str, default: D | None = None) -> Json | D:
    """Return the stored JSON value for `key`, or `default` when absent.

    Args:
        key: String key in persistent memory.
        default: Value returned when `key` is absent. A PyBot value of any type, not only JSON.

    Returns:
        The stored value, or `default`.
    """
    ...


def write(key: str, value: Json) -> None:
    """Persist a JSON-safe `value` under string `key` in entity memory (64 KB cap).

    Args:
        key: String key in persistent memory.
        value: JSON-safe value to store: `None`, a bool, an int, a finite float, a str, a list, or a dict with str keys.

    Returns:
        `None`.
    """
    ...


def delete(key: str) -> bool:
    """Remove `key` from memory and return `True` if it existed, else `False`.

    Args:
        key: String key to remove.

    Returns:
        `True` when the key existed.
    """
    ...


def write_if_max(key: str, candidate: int | float) -> bool:
    """Store `candidate` under `key` only when it exceeds the current value.

    Args:
        key: String key in persistent memory.
        candidate: Number to keep if it beats the stored value.

    Returns:
        `True` when the stored value was replaced.
    """
    ...


def increment(key: str, amount: int | float = 1) -> int | float:
    """Add `amount` to the number stored under `key`, starting from `0`.

    Args:
        key: String key in persistent memory.
        amount: Increment to add.

    Returns:
        The new stored value.
    """
    ...
