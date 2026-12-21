"""Native fog-safe read-only queries implemented in TypeScript for low instruction cost."""

from __future__ import annotations


def route_cost(system_id: str) -> tuple[float, float] | None:
    """Compute energy and travel seconds for the cheapest known route to `system_id`.

    Args:
        system_id: Target star system identifier.

    Example:
        res = route_cost("sirius")

    Returns:
        Tuple of `(energy, seconds)` or `None` if unreachable or hidden.
    """
    ...


def route_seconds(system_id: str) -> float | None:
    """Compute travel seconds for the cheapest known route to `system_id`.

    Args:
        system_id: Target star system identifier.

    Example:
        eta = route_seconds("sirius")

    Returns:
        Duration in seconds, or `None` if unreachable or hidden.
    """
    ...


def reachable(system_id: str) -> bool:
    """Check whether a known hyperlane path exists to `system_id`.

    Args:
        system_id: Target star system identifier.

    Example:
        if reachable("sirius"):
            return travel_step("sirius")

    Returns:
        `True` if reachable over known lanes, else `False`.
    """
    ...


def nearest_port() -> str | None:
    """Find the closest known system with a spaceport by cheapest route energy.

    Example:
        port = nearest_port()

    Returns:
        System identifier of the nearest known port, or `None`.
    """
    ...


def best_sell(symbol: str) -> tuple[str, int] | None:
    """Find the best observed market quote for selling an element symbol.

    Args:
        symbol: Element symbol to quote.

    Example:
        quote = best_sell("Fe")

    Returns:
        Tuple of `(system_id, credits)` or `None` if no quote is visible.
    """
    ...


def cargo_value() -> int:
    """Calculate total credits the current cargo hold would sell for at the open market.

    Example:
        value = cargo_value()

    Returns:
        Whole credits value (0 outside a market).
    """
    ...


def energy_for(system_id: str) -> float | None:
    """Compute total energy required for the cheapest known route to `system_id`.

    Args:
        system_id: Target star system identifier.

    Example:
        needed = energy_for("sirius")

    Returns:
        Energy required, or `None` if unreachable or hidden.
    """
    ...


def next_hop(system_id: str) -> str | None:
    """Return the first hop system identifier on the cheapest known route to `system_id`.

    Args:
        system_id: Target star system identifier.

    Example:
        hop = next_hop("sirius")

    Returns:
        First hop system identifier, or `None` if already there or unreachable.
    """
    ...
