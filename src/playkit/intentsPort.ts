/** Intents for the spaceport: market, job board, contracts, and probes for sale. */

import { MAX_ACTIVE_CONTRACTS, MAX_ACTIVE_LOANS } from '@/engine/constants';
import type { GameAction } from '@/engine/gameStateMachine.types';
import { isBuySell, isProbeTierId, labelArg, numArg, strArg, type Args } from './intentArgs';
import { inPhase } from './legalRules';
import { speak } from './sanitizer';
import type { LedgerEntry, Observation } from './types';

type PortKey =
  | 'ENTER_MARKET'
  | 'UNDOCK_TO_ORBIT'
  | 'LEAVE_MARKET'
  | 'ENTER_JOB_BOARD'
  | 'LEAVE_JOB_BOARD'
  | 'ENTER_BANK'
  | 'LEAVE_BANK'
  | 'TAKE_LOAN'
  | 'PAYOFF_LOAN'
  | 'ACCEPT_CONTRACT'
  | 'COMPLETE_CONTRACT'
  | 'DISMISS_EXPIRED_CONTRACT_NOTICE'
  | 'EXECUTE_TRADE'
  | 'BUY_PROBE';

function tradePlan(obs: Observation, args: Args): readonly GameAction[] {
  const symbol = strArg(args, 'symbol');
  const quantity = numArg(args, 'quantity');
  const direction = strArg(args, 'direction');
  const quote = obs.market.find((price) => price.symbol === symbol);
  if (!quote || !isBuySell(direction)) return [];
  if (quantity === undefined || !Number.isInteger(quantity) || quantity <= 0) return [];
  const price = direction === 'BUY' ? quote.ask : quote.bid;
  const affordable = direction === 'BUY' ? obs.credits >= price * quantity : true;
  const held = direction === 'SELL' ? (obs.cargo[quote.symbol] ?? 0) >= quantity : true;
  if (!affordable || !held) return [];
  const payload = {
    direction,
    symbol: quote.symbol,
    quantity,
    price,
    atomicNumber: quote.atomicNumber,
  };
  return [{ type: 'EXECUTE_TRADE', payload }];
}

function acceptPlan(obs: Observation, args: Args): readonly GameAction[] {
  const listing = obs.contractOffers.find((offer) => offer.id === strArg(args, 'contractId'));
  if (!listing || obs.activeContracts.length >= MAX_ACTIVE_CONTRACTS) return [];
  if (obs.credits < listing.depositCredits) return [];
  return [{ type: 'ACCEPT_CONTRACT', payload: { contract: listing } }];
}

function completePlan(obs: Observation, args: Args): readonly GameAction[] {
  const contractId = strArg(args, 'contractId');
  return contractId !== undefined && obs.deliverableContractIds.includes(contractId)
    ? [{ type: 'COMPLETE_CONTRACT', payload: { contractId } }]
    : [];
}

/** Loans originate on the spaceport concourse or inside its bank. */
const atBank = (obs: Observation): boolean =>
  inPhase(obs, 'SPACEPORT_BANK') || inPhase(obs, 'SPACEPORT_WELCOME');

export const PORT_INTENTS: Readonly<Record<PortKey, LedgerEntry>> = {
  ENTER_MARKET: {
    name: 'Market',
    risk: 'navigate',
    examples: ['market', 'open the market'],
    speechTemplate: () => speak('Open the spaceport market.'),
    legal: (obs) => inPhase(obs, 'SPACEPORT_WELCOME'),
    plan: () => [{ type: 'ENTER_MARKET' }],
  },
  UNDOCK_TO_ORBIT: {
    name: 'Undock',
    risk: 'navigate',
    examples: ['undock', 'leave spaceport'],
    speechTemplate: () => speak('Return to orbit from the spaceport.'),
    legal: (obs) => inPhase(obs, 'SPACEPORT_WELCOME'),
    plan: () => [{ type: 'UNDOCK_TO_ORBIT' }],
  },
  LEAVE_MARKET: {
    name: 'Leave market',
    risk: 'navigate',
    examples: ['leave market'],
    speechTemplate: () => speak('Leave the market.'),
    legal: (obs) => inPhase(obs, 'SPACEPORT_MARKET'),
    plan: () => [{ type: 'LEAVE_MARKET' }],
  },
  ENTER_JOB_BOARD: {
    name: 'Job board',
    risk: 'navigate',
    examples: ['job board', 'open the job board'],
    speechTemplate: () => speak('Open the job board.'),
    legal: (obs) => inPhase(obs, 'SPACEPORT_WELCOME'),
    plan: () => [{ type: 'ENTER_JOB_BOARD' }],
  },
  LEAVE_JOB_BOARD: {
    name: 'Leave job board',
    risk: 'navigate',
    examples: ['leave job board'],
    speechTemplate: () => speak('Leave the job board.'),
    legal: (obs) => inPhase(obs, 'SPACEPORT_JOB_BOARD'),
    plan: () => [{ type: 'LEAVE_JOB_BOARD' }],
  },
  ENTER_BANK: {
    name: 'Bank',
    risk: 'navigate',
    examples: ['open bank', 'go to bank'],
    speechTemplate: () => speak('Open the spaceport bank.'),
    legal: (obs) => inPhase(obs, 'SPACEPORT_WELCOME'),
    plan: () => [{ type: 'ENTER_BANK' }],
  },
  LEAVE_BANK: {
    name: 'Leave bank',
    risk: 'navigate',
    examples: ['leave bank', 'exit bank'],
    speechTemplate: () => speak('Leave the bank.'),
    legal: (obs) => inPhase(obs, 'SPACEPORT_BANK'),
    plan: () => [{ type: 'LEAVE_BANK' }],
  },
  TAKE_LOAN: {
    name: 'Take loan',
    risk: 'spend',
    examples: ['take loan <offerId>'],
    speechTemplate: (args) => speak(`Take loan ${labelArg(args, 'offerId')}.`),
    legal: (obs) => atBank(obs) && obs.activeLoanCount < MAX_ACTIVE_LOANS,
    plan: (obs, args) => {
      const offerId = strArg(args, 'offerId');
      return offerId !== undefined && atBank(obs)
        ? [{ type: 'TAKE_LOAN', payload: { offerId } }]
        : [];
    },
  },
  PAYOFF_LOAN: {
    name: 'Pay off loan',
    risk: 'spend',
    examples: ['payoff loan <loanId>'],
    speechTemplate: (args) => speak(`Pay off loan ${labelArg(args, 'loanId')} in full.`),
    legal: (obs) => obs.gamePhase !== 'END_GAME' && obs.activeLoanCount > 0,
    plan: (_obs, args) => {
      const loanId = strArg(args, 'loanId');
      return loanId !== undefined ? [{ type: 'PAYOFF_LOAN', payload: { loanId } }] : [];
    },
  },
  ACCEPT_CONTRACT: {
    name: 'Accept contract',
    risk: 'spend',
    examples: ['accept <contract>'],
    speechTemplate: (args) =>
      speak(`Accept ${labelArg(args, 'that contract')} and pay the deposit.`),
    legal: (obs) =>
      inPhase(obs, 'SPACEPORT_JOB_BOARD') &&
      obs.activeContracts.length < MAX_ACTIVE_CONTRACTS &&
      obs.contractOffers.some((offer) => offer.depositCredits <= obs.credits),
    plan: acceptPlan,
  },
  COMPLETE_CONTRACT: {
    name: 'Complete contract',
    risk: 'navigate',
    examples: ['complete <contract>'],
    speechTemplate: () => speak('Complete the accepted contract.'),
    legal: (obs) => obs.deliverableContractIds.length > 0,
    plan: completePlan,
  },
  DISMISS_EXPIRED_CONTRACT_NOTICE: {
    name: 'Dismiss notice',
    risk: 'navigate',
    examples: ['dismiss notice'],
    speechTemplate: () => speak('Dismiss the expired contract notice.'),
    legal: (obs) => obs.recentExpiredContracts.length > 0,
    plan: () => [{ type: 'DISMISS_EXPIRED_CONTRACT_NOTICE' }],
  },
  EXECUTE_TRADE: {
    name: 'Trade',
    risk: 'spend',
    examples: ['buy <quantity> <symbol>', 'sell <quantity> <symbol>'],
    speechTemplate: (args) => {
      const verb = strArg(args, 'direction') === 'SELL' ? 'Sell' : 'Buy';
      return speak(
        `${verb} ${numArg(args, 'quantity') ?? 1} ${strArg(args, 'symbol') ?? 'units'}.`
      );
    },
    legal: (obs) => inPhase(obs, 'SPACEPORT_MARKET') && obs.market.length > 0,
    plan: tradePlan,
  },
  BUY_PROBE: {
    name: 'Buy probe',
    risk: 'spend',
    examples: ['buy probe'],
    speechTemplate: () => speak('Buy a probe.'),
    legal: (obs) => inPhase(obs, 'SPACEPORT_MARKET'),
    plan: (_obs, args) => {
      const tierId = strArg(args, 'tierId');
      return isProbeTierId(tierId) ? [{ type: 'BUY_PROBE', payload: { tierId } }] : [];
    },
  },
};
