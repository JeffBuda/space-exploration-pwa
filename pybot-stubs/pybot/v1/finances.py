"""Read-only ship financial risk telemetry exposed as `finances`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Finances:
    """Read-only ship maintenance, loan due, and bankruptcy limit (`finances`).

    Invariants:
        Values are whole integer credits derived from engine state.

    Attributes:
        maintenance_due: Accrued unpaid ship maintenance in credits.
        loan_payment_due: Accrued unpaid hourly loan payments in credits.
        bankruptcy_limit: Negative balance threshold in credits that ends the run.
    """

    maintenance_due: int
    loan_payment_due: int
    bankruptcy_limit: int
