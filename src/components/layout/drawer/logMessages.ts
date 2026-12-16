/**
 * Pure builders that turn one raw state-transition entry into a player-facing Log line
 * (message + type). Action-driven lines come first; time-driven entries (TICK /
 * TIME_SKIP_CLICK) are read from the state diff and the entry's context snapshot.
 */
import { lookup } from '@/lib/records';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatProbeLaunch, formatProbePurchase } from '@/lib/probeView';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import { describeFromDiff } from './logDiffMessages';
import { AUTOBOT_ACTION_BUILDERS } from './logAutobot';
import { describeGameAssist, describeGameResult } from './logMinigame';
import {
  bodyName,
  cargoDeltas,
  contractSubject,
  describeUnits,
  elementLabel,
  made,
  num,
  numberChange,
  place,
  str,
  type ContractLike,
  type DescribedEntry,
  firstNonEmpty,
} from './logMessageParts';
import type { LogNames, RawLogEntry } from './logTypes';

type Payload = Record<string, unknown>;

/** Actions that fire constantly (taps, toggles, route edits): only their milestones are logged. */
const NOISE_ACTIONS: ReadonlySet<string> = new Set([
  'TICK',
  'TIME_SKIP_CLICK',
  'TOGGLE_SYSTEM_MENU',
  'TOGGLE_DEBUG_CONSOLE',
  'PLOT_ROUTE_NODE',
  'TAP_ROUTE_NODE',
  'DISMISS_EXPIRED_CONTRACT_NOTICE',
  'DEBUG_SET_CREDITS',
  'DEBUG_SET_ENERGY',
]);

type ActionBuilder = (entry: RawLogEntry, payload: Payload, names: LogNames) => DescribedEntry;

function describeTrade(entry: RawLogEntry, p: Payload, names: LogNames): DescribedEntry {
  const total = Math.floor(num(p.price) * num(p.quantity));
  const verb = p.direction === 'BUY' ? 'Bought' : 'Sold';
  const where = entry.context ? ` at ${place(entry, names)}` : '';
  return made(
    'trade',
    `${verb} ${formatWholeNumber(num(p.quantity))} ${elementLabel(str(p.symbol))} for ${formatWholeNumber(total)} CR${where}`
  );
}

function describeWarp(entry: RawLogEntry, p: Payload, names: LogNames): DescribedEntry {
  const hop = entry.stateDiff?.activeHop?.next as
    (ContractLike & { fromNodeId?: string; toNodeId?: string }) | undefined;
  const route = hop?.fromNodeId
    ? `${names.system(hop.fromNodeId)} → ${names.system(str(hop.toNodeId))}`
    : 'route under way';
  const expense = Math.abs(numberChange(entry, 'credits'));
  const charge = expense > 0 ? `, -${formatWholeNumber(expense)} CR transit expense` : '';
  return made(
    'travel',
    `Engaged warp: ${route} (${formatWholeNumber(num(p.firstLegEnergyCost))} EN${charge})`
  );
}

function describeAcceptContract(_entry: RawLogEntry, p: Payload, names: LogNames): DescribedEntry {
  const contract = (p.contract ?? {}) as ContractLike;
  const route = `${names.system(str(contract.originSystemId))} → ${names.system(str(contract.destinationSystemId))}`;
  return made(
    'contracts',
    `Accepted ${contractSubject(contract)}, ${route} (${formatWholeNumber(num(contract.bidCredits))} CR)`
  );
}

function describeCompleteContract(entry: RawLogEntry, p: Payload, names: LogNames): DescribedEntry {
  const before = entry.stateDiff?.activeContracts?.prev;
  const contract = (Array.isArray(before) ? (before as ContractLike[]) : []).find(
    (c) => c.id === p.contractId
  );
  if (!contract) return made('contracts', 'Delivered a contract');
  const reward = numberChange(entry, 'credits');
  const paid = reward > 0 ? ` (+${formatWholeNumber(reward)} CR)` : '';
  return made(
    'contracts',
    `Delivered ${contractSubject(contract)} to ${names.system(str(contract.destinationSystemId))}${paid}`
  );
}

function describePirateLoss(entry: RawLogEntry): DescribedEntry {
  const stolen = describeUnits(cargoDeltas(entry.stateDiff), -1);
  if (stolen) return made('pirates', `Pirates stole ${stolen}`);
  const energy = Math.abs(numberChange(entry, 'currentEnergy'));
  return made('pirates', `Pirates damaged the thrusters (−${formatWholeNumber(energy)} EN)`);
}

function describeGameResultEntry(entry: RawLogEntry, _p: unknown, names: LogNames): DescribedEntry {
  return describeGameResult(entry, names) ?? made('system', 'A minigame ended');
}

function describeD100Roll(entry: RawLogEntry, _p: unknown, names: LogNames): DescribedEntry {
  return describeGameAssist(entry, names) ?? made('system', 'Rolled the d100');
}

const ACTION_BUILDERS: Readonly<Record<string, ActionBuilder>> = {
  ...AUTOBOT_ACTION_BUILDERS,
  EXECUTE_TRADE: describeTrade,
  ENGAGE_WARP: describeWarp,
  ACCEPT_CONTRACT: describeAcceptContract,
  COMPLETE_CONTRACT: describeCompleteContract,
  ACKNOWLEDGE_PIRATE_LOSS: describePirateLoss,
  PIRATE_BREACH: () => made('pirates', 'Pirates breached the hold'),
  MINIGAME_SUBMIT: describeGameResultEntry,
  MINIGAME_ASSIST: describeD100Roll,
  ENTER_SPACEPORT: (e, _p, n) => made('travel', `Docked at ${place(e, n)} spaceport`),
  UNDOCK_TO_ORBIT: (e, _p, n) => made('travel', `Undocked from ${place(e, n)} spaceport`),
  ENTER_MARKET: (e, _p, n) => made('trade', `Entered the ${place(e, n)} market`),
  LEAVE_MARKET: () => made('trade', 'Left the market'),
  ENTER_JOB_BOARD: (e, _p, n) => made('contracts', `Opened the ${place(e, n)} job board`),
  LEAVE_JOB_BOARD: () => made('contracts', 'Left the job board'),
  SELECT_BODY: (e, p, n) =>
    made(
      'exploration',
      `Entered orbit of ${n.body(firstNonEmpty(str(p.bodyId), e.context?.selectedBodyId))}`
    ),
  START_OR_ADVANCE_SCAN: (_e, p, n) => made('exploration', `Scanning ${n.body(str(p.bodyId))}`),
  APPROACH_LANDING: (e, _p, n) => made('exploration', `Began landing on ${bodyName(e, n)}`),
  ABORT_LANDING: (e, _p, n) => made('exploration', `Aborted landing on ${bodyName(e, n)}`),
  TAKE_OFF: (e, _p, n) => made('exploration', `Took off from ${bodyName(e, n)}`),
  SELECT_MINING_ELEMENT: (_e, p) =>
    made('mining', `Switched mining to ${elementLabel(str(p.elementSymbol))}`),
  ADVANCE_MINING: (_e, p) =>
    made(
      'mining',
      `Mined ${formatWholeNumber(num(p.units))} ${elementLabel(str(p.elementSymbol))}`
    ),
  SCAN_CURRENT_SYSTEM: (e, _p, n) => made('exploration', `Scanned System ${place(e, n)}`),
  CHART_FRONTIER_EDGE: (_e, p, n) =>
    made('exploration', `Charted the lane to ${n.system(str(p.frontierNodeId))}`),
  BUY_PROBE: (_e, p) => made('exploration', formatProbePurchase(p.tierId as ProbeTierId)),
  LAUNCH_PROBE: (_e, p) =>
    made('exploration', formatProbeLaunch(p.tierId as ProbeTierId, p.direction as ProbeDirection)),
  DISMISS_PROBE_NOTICE: () => made('exploration', 'Dismissed probe report'),
  ACK_DISCOVERY: () => made('exploration', 'Closed the discovery card'),
  RESET_NEW_RUN: () => made('system', 'New run started'),
  CONTINUE_ENDLESS_MODE: () => made('system', 'Continued in Endless Mode'),
};

/** "SAVE_ROUTE_SLOT" → "Save route slot". */
function humanizeAction(type: string): string {
  const words = type.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The Log line for `entry`, or null when it is steady-state noise (a tap or toggle that
 * changed nothing worth reporting).
 */
export function describeEntry(entry: RawLogEntry, names: LogNames): DescribedEntry | null {
  if (!entry.action) return made('system', 'Transition');
  const { type, payload = {} } = entry.action;
  const build = lookup(ACTION_BUILDERS, type);
  if (build) return build(entry, payload, names);
  const fromDiff = describeFromDiff(entry, names);
  if (fromDiff) return fromDiff;
  return NOISE_ACTIONS.has(type) ? null : made('system', humanizeAction(type));
}
