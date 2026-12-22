"""Recon Probe structured logging helpers (`pybot.fluent.v1.probe.log`)."""

from __future__ import annotations


def info(message: str) -> None:
    """Emit an informational log entry to the probe log and `Comms -> Log (Probe)`.

    Args:
        message: Human-readable message text.

    Example:
        from pybot.fluent.v1.probe import log

        def main():
            log.info("Scanning system")
            return None

    Returns:
        `None`.
    """
    ...


def warn(message: str) -> None:
    """Emit a warning log entry to the probe log and `Comms -> Log (Probe)`.

    Args:
        message: Human-readable warning text.

    Example:
        from pybot.fluent.v1.probe import log

        def main():
            log.warn("No outbound hyperlane")
            return None

    Returns:
        `None`.
    """
    ...


def error(message: str) -> None:
    """Emit an error log entry to the probe log and `Comms -> Log (Probe)`.

    Args:
        message: Human-readable error text.

    Example:
        from pybot.fluent.v1.probe import log

        def main():
            log.error("Unexpected probe state")
            return None

    Returns:
        `None`.
    """
    ...
