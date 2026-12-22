"""Player verbs. Each returns a command value for the host to plan."""

from __future__ import annotations

from typing import Any


def acknowledge_result() -> Any:
    """Acknowledge a held minigame result so the script can carry on.

    Example:
        from pybot.commands import acknowledge_result

        def main():
            return acknowledge_result()

    Returns:
        A command value, or a rejection the host reports at this line.
    """
    ...
