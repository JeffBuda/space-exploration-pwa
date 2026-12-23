"""Player verbs."""

from __future__ import annotations

from typing import Any


def acknowledge_result(ticks: int) -> Any:
    """Acknowledge a held minigame result so the script can carry on.

    Example:
        return acknowledge_result(3)

    Returns:
        A command value, or a rejection the host reports at this line.
    """
    ...
