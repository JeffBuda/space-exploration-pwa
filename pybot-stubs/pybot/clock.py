"""Read-only game and runner clock telemetry exposed as `clock`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Clock:
    """Read-only clock telemetry (`clock`).

    Invariants:
        `elapsed_seconds` is monotonic across a run; `offline_seconds` is positive only on wake runs.

    Attributes:
        elapsed_seconds: Total game clock elapsed time in seconds.
        offline_seconds: Elapsed offline progression resolved before this wake run in seconds.
        run_count: Total completed PyBot runs count.
    """

    elapsed_seconds: float
    offline_seconds: float
    run_count: int
