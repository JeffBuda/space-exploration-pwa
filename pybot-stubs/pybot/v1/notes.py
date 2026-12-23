"""Shared persistent JSON key-value store (`pybot.v1.notes`)."""

from __future__ import annotations

from typing import Any


def read(key: str, default: Any = None) -> Any:
    """Return the stored JSON value for `key`, or `default` when absent."""
    ...


def write(key: str, value: Any) -> None:
    """Persist a JSON-safe `value` under string `key` in entity memory (64 KB cap)."""
    ...


def delete(key: str) -> bool:
    """Remove `key` from memory and return `True` if it existed, else `False`."""
    ...


def write_if_max(key: str, candidate: int | float) -> bool:
    """Store `candidate` under `key` only if it exceeds the stored number; return whether updated."""
    ...


def increment(key: str, amount: int | float = 1) -> int | float:
    """Add `amount` to the numeric value at `key` (defaulting from `0`) and return the new total."""
    ...
