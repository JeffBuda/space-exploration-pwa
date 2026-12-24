"""Freighter Bot route helpers (`pybot.v1.freighter.route`)."""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass

from pybot.v1.commands import Command


@dataclass(frozen=True)
class Lane:
    """One hyperlane out of the freighter's current port, returned by `lanes()`.

    Invariants:
        `distance` and `seconds` are positive. Changing this snapshot changes nothing in the game.

    Attributes:
        to: Identifier of the port the lane leads to. Visibility: always.
        name: Display name of that port. Visibility: always.
        distance: Lane length in light-years. Visibility: always.
        seconds: Flight time along the lane, in game seconds. Visibility: always.
    """

    to: str
    name: str
    distance: float
    seconds: float


def here() -> str:
    """Return the identifier of the port the freighter is docked at.

    Returns:
        The current port identifier.

    Example:
        ```python
        from pybot.v1.freighter.route import here

        def main():
            return None if here() == "sol" else None
        ```
    """
    ...


def lanes() -> list[Lane]:
    """Return every lane out of the current port.

    Returns:
        A list of `Lane` records, one for each port the freighter may fly to from here.

    Example:
        ```python
        from pybot.v1.freighter.route import lanes

        def main():
            return None if len(lanes()) == 0 else None
        ```
    """
    ...


def seconds_to(node_id: str) -> float | None:
    """Return the flight time to a port one lane away.

    Args:
        node_id: Identifier of the port to fly to.

    Returns:
        Flight time in game seconds, or `None` when there is no lane from here to `node_id`.

    Example:
        ```python
        from pybot.v1.freighter.route import seconds_to

        def main():
            return None if seconds_to("barnard") is None else None
        ```
    """
    ...


def depart(node_id: str) -> Command:
    """Fly to a port one lane away. The freighter arrives after the lane's flight time and runs its script again there.

    Args:
        node_id: Identifier of the port to fly to.

    Returns:
        The depart action. The game refuses it, and the freighter faults, when there is no lane from here to `node_id`.

    Example:
        ```python
        from pybot.v1.freighter.route import depart

        def main():
            return depart("barnard")
        ```
    """
    ...


def first_action(steps: Iterable[Callable[[], Command | None]]) -> Command | None:
    """Call each zero-argument callable in `steps` in order and return the first non-`None` action.

    Args:
        steps: Zero-argument callables tried in order, each returning a command or `None`.

    Returns:
        The first non-`None` action, or `None` when every step returns `None`.

    Example:
        ```python
        from pybot.v1.freighter.route import depart, first_action

        def leave():
            return depart("barnard")

        def main():
            return first_action([leave])
        ```
    """
    ...
