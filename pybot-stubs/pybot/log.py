"""Phase 1 structured logging interface (`from pybot.log import emit`)."""

from __future__ import annotations


def emit(message: str, level: str = "info") -> None:
    """Emit a structured log line recorded on the entity and in Comms -> Log.

    Args:
        message: Plain text message (capped at 200 characters per line).
        level: Severity level (`"info"`, `"warn"`, `"error"`, or `"debug"`).

    Example:
        from pybot.log import emit

        def main():
            emit("Survey complete", "info")
            return None

    Returns:
        `None`.
    """
    ...
