"""Phase 1 debugging hooks (`from pybot.v1.debug import breakpoint, watch, dump_memory`)."""

from __future__ import annotations

from typing import Any


def breakpoint() -> None:
    """Pause execution in PyBotIDE; safe no-op logged to PythonVM in the live game.

    Example:
        from pybot.v1.debug import breakpoint

        def main():
            breakpoint()
            return None

    Returns:
        `None`.
    """
    ...


def watch(expr: Any) -> None:
    """Record a watched expression value in the PythonVM / PyBotIDE debug trace.

    Args:
        expr: Any PyBot expression value to inspect.

    Example:
        from pybot.v1.debug import watch

        def main():
            watch(42)
            return None

    Returns:
        `None`.
    """
    ...


def dump_memory() -> None:
    """Record a persistent memory size snapshot in the PythonVM / PyBotIDE debug trace.

    Example:
        from pybot.v1.debug import dump_memory

        def main():
            dump_memory()
            return None

    Returns:
        `None`.
    """
    ...
