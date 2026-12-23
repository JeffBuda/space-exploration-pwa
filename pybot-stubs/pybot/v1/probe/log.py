"""Recon Probe structured logging helpers (`pybot.v1.probe.log`)."""

from __future__ import annotations


def info(message: str) -> None:
    """Emit an info-level log message to the probe log and `Comms -> Log`."""
    ...


def warn(message: str) -> None:
    """Emit a warning-level log message to the probe log and `Comms -> Log`."""
    ...


def error(message: str) -> None:
    """Emit an error-level log message to the probe log and `Comms -> Log`."""
    ...
