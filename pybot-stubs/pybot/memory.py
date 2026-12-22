"""Phase 1 bounded persistent JSON memory interface (`from pybot.memory import get, set`)."""

from __future__ import annotations

from typing import Any


def get(key: str, default: Any = None) -> Any:
    """Read a value stored under `key` in persistent JSON memory, or return `default`.

    Args:
        key: String key in persistent memory.
        default: Fallback value returned when `key` is absent.

    Example:
        from pybot.memory import get

        def main():
            hops = get("hops", 0)
            return None

    Returns:
        Stored JSON-compatible value, or `default` when not present.
    """
    ...


def set(key: str, value: Any) -> None:
    """Store a JSON-compatible `value` under `key` within the 64 KB per-entity memory cap.

    Args:
        key: String key in persistent memory.
        value: JSON-compatible value (`None`, `bool`, `int`, finite `float`, `str`, `list`, `dict`).

    Example:
        from pybot.memory import set

        def main():
            set("hops", 1)
            return None

    Returns:
        `None`.
    """
    ...
