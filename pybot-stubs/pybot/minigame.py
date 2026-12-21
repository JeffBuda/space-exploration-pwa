"""Read-only minigame status telemetry exposed as `minigame`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Minigame:
    """Read-only active minigame state (`minigame`).

    Invariants:
        When `result_pending` is `True`, call `acknowledge_result()` before issuing another command.

    Attributes:
        active: Active minigame kind string, or `None` when none is open. Visibility: always.
        result_pending: Whether a settled result waits for `acknowledge_result()`. Visibility: always.
        attempt: Current 1-based minigame attempt count, or `None`.
    """

    active: str | None
    result_pending: bool
    attempt: int | None
