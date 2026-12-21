import type {
  ActiveContract,
  ContractListing,
  ExpiredContractNotice,
} from '@/engine/contract.types';
import type { ActiveProbe, RetiredProbeNotice } from '@/engine/probe.types';
import type { Observation, ObservedLoan, ObservedPrice } from '@/playkit/types';
import {
  count,
  countsOf,
  flag,
  listOf,
  optionalOf,
  real,
  recordOf,
  stringsOf,
  text,
  type Fields,
} from './fields';
import type { Value } from '../vm/values';

/** One port quote, as `market.prices` lists it (API.md section 2). */
function priceRecord(price: ObservedPrice): Value {
  return recordOf('price', {
    symbol: text(price.symbol),
    atomic_number: count(price.atomicNumber),
    bid: count(price.bid),
    ask: count(price.ask),
  });
}

/** `market` (API.md section 2): open only while the ship is in the market, and the prices are empty otherwise. */
export function marketRecord(observation: Observation): Value {
  return recordOf('market', {
    open: flag(observation.gamePhase === 'SPACEPORT_MARKET'),
    prices: listOf(observation.market, priceRecord),
  });
}

/** The fields a board listing and an active contract share. The sub-record fields are proposed in API.md. */
function contractFields(contract: ContractListing): Fields {
  return {
    id: text(contract.id),
    kind: text(contract.kind),
    origin: text(contract.originSystemId),
    destination: text(contract.destinationSystemId),
    hop_count: count(contract.hopCount),
    bid_credits: count(contract.bidCredits),
    element_symbol: optionalOf(contract.elementSymbol, text),
    element_quantity: optionalOf(contract.elementQuantity, count),
  };
}

function activeContractRecord(contract: ActiveContract): Value {
  return recordOf('active_contract', {
    ...contractFields(contract),
    remaining_seconds: optionalOf(contract.remainingSeconds, real),
  });
}

function expiredNoticeRecord(notice: ExpiredContractNotice): Value {
  return recordOf('expired_contract', {
    id: text(notice.id),
    kind: text(notice.kind),
    title: text(notice.title),
    origin: text(notice.originSystemId),
    destination: text(notice.destinationSystemId),
    expired_at: count(notice.expiredAtTick),
  });
}

/** `contracts` (API.md section 2). `offers` is empty unless the ship is at the job board. */
export function contractsRecord(observation: Observation): Value {
  return recordOf('contracts', {
    offers: listOf(observation.contractOffers, (offer) =>
      recordOf('contract', contractFields(offer))
    ),
    active: listOf(observation.activeContracts, activeContractRecord),
    deliverable: stringsOf(observation.deliverableContractIds),
    expired_notices: listOf(observation.recentExpiredContracts, expiredNoticeRecord),
  });
}

function activeLoanRecord(loan: ObservedLoan): Value {
  return recordOf('loan', {
    id: text(loan.id),
    offer_id: text(loan.offerId),
    system_id: text(loan.systemId),
    principal: count(loan.principalCredits),
    interest_rate: real(loan.interestRate),
    term_hours: count(loan.termHours),
    total_owed: count(loan.totalOwedCredits),
    remaining_principal: count(loan.remainingPrincipalCredits),
    hours_billed: count(loan.hoursBilled),
    pending_payment: count(loan.pendingLoanCredits),
  });
}

/** `loans` (API.md section 2): active count and loan term records. */
export function loansRecord(observation: Observation): Value {
  return recordOf('loans', {
    active_count: count(observation.activeLoanCount),
    active: listOf(observation.activeLoans, activeLoanRecord),
  });
}

/** `finances` (API.md section 2): maintenance due, loan payment due, and bankruptcy limit. */
export function financesRecord(observation: Observation): Value {
  return recordOf('finances', {
    maintenance_due: count(observation.finances.maintenanceDue),
    loan_payment_due: count(observation.finances.loanPaymentDue),
    bankruptcy_limit: count(observation.finances.bankruptcyLimit),
  });
}

function activeProbeRecord(probe: ActiveProbe): Value {
  return recordOf('probe', {
    id: text(probe.id),
    tier: text(probe.tierId),
    direction: text(probe.direction),
    current_system: text(probe.currentNodeId),
    destination: text(probe.legToNodeId),
  });
}

function retiredNoticeRecord(notice: RetiredProbeNotice): Value {
  return recordOf('retired_probe', {
    id: text(notice.id),
    tier: text(notice.tierId),
    direction: text(notice.direction),
    systems_revealed: count(notice.systemsRevealedCount),
    last_system: text(notice.lastSystemId),
    reason: text(notice.reason),
  });
}

/** `probes` (API.md section 2): the stock of each tier, the probes in flight and the last retired notice. */
export function probesRecord(observation: Observation): Value {
  return recordOf('probes', {
    stock: countsOf(observation.probes),
    active: listOf(observation.activeProbes, activeProbeRecord),
    retired_notice: optionalOf(observation.latestRetiredProbeNotice, retiredNoticeRecord),
  });
}
