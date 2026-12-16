/**
 * Log lines for AutoBot: what it started, which standing orders changed, why its mode moved, and
 * each step it took, with the exact game action and its target. Every line ends with the ship's
 * place, energy and credits at that moment (the entry's telemetry). Pure.
 */
import { formatWholeNumber } from '@/lib/formatNumber';
import { lookup } from '@/lib/records';
import { made, num, str, type DescribedEntry } from './logMessageParts';
import type { LogNames, RawLogEntry } from './logTypes';

type Payload = Record<string, unknown>;

/** Which kind of id a game action's target is, so the Log can print its name. */
const TARGET_KIND: Readonly<Record<string, 'system' | 'body'>> = {
  SELECT_BODY: 'body',
  START_OR_ADVANCE_SCAN: 'body',
  BACK_TO_SYSTEM: 'body',
  PLOT_ROUTE_NODE: 'system',
  ENGAGE_WARP: 'system',
  SCAN_CURRENT_SYSTEM: 'system',
  UNDOCK_TO_ORBIT: 'system',
};

const OBJECTIVE_TEXT: Readonly<Record<string, string>> = {
  SURVEY_SYSTEMS: 'survey systems',
  SCAN_CURRENT_SYSTEM: 'scan the current system',
  SCAN_LOCAL_BODIES: 'scan local bodies',
  ROUTE_AND_SCAN: 'route and scan',
};

/** The ship's place and tanks when the entry was logged: "Sol · 87 EN · 95 CR". */
function telemetry(entry: RawLogEntry, names: LogNames): string {
  const { context } = entry;
  if (!context) return '';
  const parts = [
    names.system(context.locationId),
    context.energy === undefined ? '' : `${formatWholeNumber(context.energy)} EN`,
    context.credits === undefined ? '' : `${formatWholeNumber(context.credits)} CR`,
  ].filter((part) => part !== '');
  return ` (${parts.join(' · ')})`;
}

function targetName(actionType: string, target: string, names: LogNames): string {
  return lookup(TARGET_KIND, actionType) === 'body' ? names.body(target) : names.system(target);
}

function describeStep(entry: RawLogEntry, p: Payload, names: LogNames): DescribedEntry {
  const reason = str(p.reason);
  const telemetryText = telemetry(entry, names);
  const actionType = typeof p.actionType === 'string' ? p.actionType : null;
  if (actionType === null) return made('autobot', `Holding: ${reason}${telemetryText}`);
  const target =
    typeof p.target === 'string' ? ` → ${targetName(actionType, p.target, names)}` : '';
  return made('autobot', `Sent ${actionType}${target}: ${reason}${telemetryText}`);
}

function describeStart(entry: RawLogEntry, p: Payload, names: LogNames): DescribedEntry {
  const charter = entry.stateDiff?.autobot?.next as
    { targetSystemCount?: number; orders?: { minEnergyReserve?: number } } | undefined;
  if (!charter) return made('autobot', `Could not start a charter${telemetry(entry, names)}`);
  const goal = lookup(OBJECTIVE_TEXT, str(p.objective)) ?? 'survey';
  const target = typeof p.targetSystemId === 'string' ? ` ${names.system(p.targetSystemId)}` : '';
  const count =
    p.objective === 'SURVEY_SYSTEMS' ? `, ${num(charter.targetSystemCount)} systems` : '';
  const reserve = `, keeping ${formatWholeNumber(num(charter.orders?.minEnergyReserve))} EN in reserve`;
  return made(
    'autobot',
    `Charter started: ${goal}${target}${count}${reserve}${telemetry(entry, names)}`
  );
}

const ORDER_TEXT: readonly (readonly [string, (value: unknown) => string])[] = [
  ['minEnergyReserve', (v) => `keep ${formatWholeNumber(num(v))} EN in reserve`],
  ['scanSystems', (v) => `system scans ${v === true ? 'on' : 'off'}`],
  ['scanBodies', (v) => `body scans ${v === true ? 'on' : 'off'}`],
  ['bodyFilter', (v) => (v === 'PLANETS_ONLY' ? 'planets only' : 'all bodies')],
  ['stopOnSafeBody', (v) => `stop on safe bodies ${v === true ? 'on' : 'off'}`],
  ['stopOnUnsafeBody', (v) => `stop on unsafe bodies ${v === true ? 'on' : 'off'}`],
  ['maxHops', (v) => `at most ${formatWholeNumber(num(v))} hops`],
  ['allowMinigameD100', (v) => `d100 assist on minigames ${v === true ? 'on' : 'off'}`],
];

function describeOrders(entry: RawLogEntry, p: Payload, names: LogNames): DescribedEntry {
  if (!entry.stateDiff?.autobot) {
    return made('autobot', `Standing orders unchanged${telemetry(entry, names)}`);
  }
  const changes = ORDER_TEXT.filter(([key]) => key in p).map(([key, text]) => text(p[key]));
  return made('autobot', `Standing orders: ${changes.join(', ')}${telemetry(entry, names)}`);
}

function describeMode(entry: RawLogEntry, p: Payload, names: LogNames): DescribedEntry {
  const mode = str(p.mode);
  const text = entry.stateDiff?.autobot
    ? `Mode → ${mode}: ${str(p.reason)}`
    : `Mode change to ${mode} ignored: ${str(p.reason)}`;
  return made('autobot', `${text}${telemetry(entry, names)}`);
}

export const AUTOBOT_ACTION_BUILDERS = {
  RECORD_AUTOBOT_STEP: describeStep,
  START_AUTOBOT_CHARTER: describeStart,
  UPDATE_AUTOBOT_ORDERS: describeOrders,
  SET_AUTOBOT_MODE: describeMode,
} as const;

const holdReasonOf = (entry: RawLogEntry): string | null => {
  const payload = entry.action?.payload;
  return entry.action?.type === 'RECORD_AUTOBOT_STEP' && payload?.actionType === null
    ? str(payload.reason)
    : null;
};

const isAutoBotEntry = (entry: RawLogEntry): boolean =>
  entry.action?.type.includes('AUTOBOT') === true;

/** Drops an AutoBot hold that repeats the AutoBot entry right before it, so a long wait is one line. */
export function dropRepeatedAutoBotHolds<T extends RawLogEntry>(entries: readonly T[]): T[] {
  let lastHold: string | null = null;
  return entries.filter((entry) => {
    if (!isAutoBotEntry(entry)) return true;
    const hold = holdReasonOf(entry);
    const repeated = hold !== null && hold === lastHold;
    lastHold = hold;
    return !repeated;
  });
}
