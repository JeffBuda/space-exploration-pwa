"""Read-only contract telemetry exposed as `contracts`."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Contract:
    """One contract listing on the spaceport job board.

    Invariants:
        Only populated while the ship is in `SPACEPORT_JOB_BOARD`.

    Attributes:
        id: Unique contract identifier. Visibility: job board only.
        kind: Contract type identifier. Visibility: job board only.
        origin: Origin system identifier. Visibility: revealed.
        destination: Destination system identifier. Visibility: revealed.
        hop_count: Route length count in hops.
        bid_credits: Payout reward in credits.
        element_symbol: Cargo element symbol, or `None` for passenger runs. Visibility: job board only.
        element_quantity: Required cargo count in units, or `None`.
    """

    id: str
    kind: str
    origin: str
    destination: str
    hop_count: int
    bid_credits: int
    element_symbol: str | None
    element_quantity: int | None


@dataclass(frozen=True)
class ActiveContractRecord:
    """One accepted contract currently on the ship's manifest.

    Invariants:
        At most 4 contracts may be active simultaneously.

    Attributes:
        id: Unique contract identifier. Visibility: always.
        kind: Contract type identifier. Visibility: always.
        origin: Origin system identifier. Visibility: revealed.
        destination: Destination system identifier. Visibility: revealed.
        hop_count: Route length count in hops.
        bid_credits: Payout reward in credits.
        element_symbol: Cargo element symbol, or `None`. Visibility: always.
        element_quantity: Required cargo count in units, or `None`.
        remaining_seconds: Remaining deadline in seconds, or `None` if untimed.
    """

    id: str
    kind: str
    origin: str
    destination: str
    hop_count: int
    bid_credits: int
    element_symbol: str | None
    element_quantity: int | None
    remaining_seconds: float | None


@dataclass(frozen=True)
class ExpiredContractRecord:
    """Notice for an expired active contract.

    Invariants:
        Remains present until dismissed via `dismiss_notice()`.

    Attributes:
        id: Expired contract identifier. Visibility: always.
        kind: Contract type identifier. Visibility: always.
        title: Human-readable notice title. Visibility: always.
        origin: Origin system identifier. Visibility: revealed.
        destination: Destination system identifier. Visibility: revealed.
        expired_at: Clock timestamp in seconds when the contract expired.
    """

    id: str
    kind: str
    title: str
    origin: str
    destination: str
    expired_at: int


@dataclass(frozen=True)
class Contracts:
    """Read-only contract telemetry (`contracts`).

    Invariants:
        `offers` is empty outside `SPACEPORT_JOB_BOARD`.

    Attributes:
        offers: Available listings on the open job board. Visibility: job board only.
        active: Accepted active contracts. Visibility: always.
        deliverable: Identifiers of active contracts deliverable at this port. Visibility: always.
        expired_notices: Unacknowledged expired-contract notices. Visibility: always.
    """

    offers: list[Contract]
    active: list[ActiveContractRecord]
    deliverable: list[str]
    expired_notices: list[ExpiredContractRecord]
