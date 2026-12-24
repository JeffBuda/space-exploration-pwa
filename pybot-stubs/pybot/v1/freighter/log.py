"""Freighter Bot structured logging helpers (`pybot.v1.freighter.log`)."""

from __future__ import annotations


def info(message: str) -> None:
    """Emit an info-level log message to the freighter log and `Comms -> Log`.

    Args:
        message: Text to log.

    Returns:
        `None`.

    Example:
        ```python
        from pybot.v1.freighter.log import info

        def main():
            info("loaded at Sol")
            return None
        ```
    """
    ...


def warn(message: str) -> None:
    """Emit a warning-level log message to the freighter log and `Comms -> Log`.

    Args:
        message: Text to log.

    Returns:
        `None`.

    Example:
        ```python
        from pybot.v1.freighter.log import warn

        def main():
            warn("hold is nearly full")
            return None
        ```
    """
    ...


def error(message: str) -> None:
    """Emit an error-level log message to the freighter log and `Comms -> Log`.

    Args:
        message: Text to log.

    Returns:
        `None`.

    Example:
        ```python
        from pybot.v1.freighter.log import error

        def main():
            error("no lane to the next stop")
            return None
        ```
    """
    ...
