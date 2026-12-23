"""Read-only spaceport bank loan telemetry exposed as `loans`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Loan:
    """One active bank loan with its repayment terms.

    Invariants:
        Read-only snapshot derived from the engine's active loans list.

    Attributes:
        id: Active loan identifier. Visibility: always.
        offer_id: Originating offer identifier. Visibility: always.
        system_id: Issuing port system identifier. Visibility: revealed.
        principal: Original principal borrowed in credits.
        interest_rate: Simple interest ratio over the full loan term.
        term_hours: Full loan amortization duration count in hours.
        total_owed: Total principal plus interest owed in credits.
        remaining_principal: Principal still unpaid in credits.
        hours_billed: Whole hourly bills already settled count.
        pending_payment: Accrued unpaid loan charge in credits.
    """

    id: str
    offer_id: str
    system_id: str
    principal: int
    interest_rate: float
    term_hours: int
    total_owed: int
    remaining_principal: int
    hours_billed: int
    pending_payment: int


@dataclass(frozen=True)
class Loans:
    """Read-only loan telemetry (`loans`).

    Invariants:
        `active_count` always equals `len(active)`.

    Attributes:
        active_count: Number of active loans count.
        active: Active bank loan term records. Visibility: always.
    """

    active_count: int
    active: list[Loan]
