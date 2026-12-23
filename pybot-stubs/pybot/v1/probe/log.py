"""Recon Probe structured logging helpers (`pybot.v1.probe.log`)."""

from __future__ import annotations


def info(message: str) -> None:
    """Emit an info-level log message to the probe log and `Comms -> Log`.

    Args:
        message: Text to log.

    Returns:
        `None`.

    Example:
        ```python
        from pybot.v1.probe.log import info

        def main():
            info("scan complete")
            return None
        ```
    """
    ...


def warn(message: str) -> None:
    """Emit a warning-level log message to the probe log and `Comms -> Log`.

    Args:
        message: Text to log.

    Returns:
        `None`.

    Example:
        ```python
        from pybot.v1.probe.log import warn

        def main():
            warn("range nearly spent")
            return None
        ```
    """
    ...


def error(message: str) -> None:
    """Emit an error-level log message to the probe log and `Comms -> Log`.

    Args:
        message: Text to log.

    Returns:
        `None`.

    Example:
        ```python
        from pybot.v1.probe.log import error

        def main():
            error("no route found")
            return None
        ```
    """
    ...
