"""Native checks that ask the host about a command the script has built (`pybot.v1`)."""

from __future__ import annotations

from typing import Any


def is_legal_action(action: Any) -> bool:
    """Check whether the host would accept a command value if the script returned it now.

    Reads the game only: it spends nothing and runs no action. A legal verb does not make every argument legal,
    so pass the whole call, such as `plot_route("sirius")`, not just the verb.

    Args:
        action: A command value built by a verb call, such as `warp()` or `scan_system()`.

    Example:
        if is_legal_action(warp()):
            return warp()

    Returns:
        `True` if returning `action` would plan at least one engine action, else `False`.
    """
    ...
