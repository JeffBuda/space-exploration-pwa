"""Player verbs."""

from __future__ import annotations

from typing import Any


def acknowledge_result() -> Any:
    """Acknowledge a held minigame result so the script can carry on.

    Example:
        return acknowledge_result()

    Returns:
        A command value, or a rejection the host reports at this line.
    """
    ...


def warp() -> Any:
    """Warp to the next system on the plotted route.

    Example:
        return warp()

    Returns:
        A command value, or a rejection the host reports at this line.
    """
    ...
