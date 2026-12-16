/**
 * What an AutoBot command does against the live state, for the Ship Co-Pilot: a status read, a
 * launch, a change to the standing orders, or a control (pause, hold, resume, stop). Every change
 * is the reducer's own action (`START_AUTOBOT_CHARTER`, `UPDATE_AUTOBOT_ORDERS`,
 * `SET_AUTOBOT_MODE`), so StarBot never writes the charter itself. A command the charter cannot
 * take now is a blocked plan that says why. Pure.
 */
import { AUTOBOT_PLAYER_CONTROLS, applyOrders } from '@/engine/autobotCharter';
import type {
  AutoBotCharter,
  AutoBotLaunch,
  AutoBotMode,
  AutoBotStandingOrders,
  GamePhase,
  GameState,
} from '@/engine/gameStateMachine.types';
import { findShortestPath } from '@/engine/routeEngine';
import { buildKnownMapView } from '@/lib/knownMap';
import {
  autobotModeLabel,
  autobotProgress,
  autobotStatusRows,
  progressText,
  targetNameOf,
} from './autobotView';
import { formatWholeNumber } from './formatNumber';
import {
  actionPlan,
  blockedPlan,
  phaseLabel,
  plural,
  readOnlyPlan,
  systemNameOf,
} from './copilotPlanSupport';
import type { AutobotCommand, AutobotControl } from './copilotAutobotTypes';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';

const START_HINT = 'Say “autobot survey 3 systems” to send it out.';

/** True on the screens where AutoBot would have to give the helm straight back, so no charter may start. */
function charterBlockedPhase(phase: GamePhase): boolean {
  switch (phase) {
    case 'INSTALL_GATE':
    case 'END_GAME':
    case 'LANDED_MINING':
    case 'PIRATE_LOSS':
      return true;
    case 'IN_TRANSIT':
    case 'MINIGAME':
    case 'ORBITING_BODY':
    case 'SPACEPORT_BANK':
    case 'SPACEPORT_JOB_BOARD':
    case 'SPACEPORT_MARKET':
    case 'SPACEPORT_WELCOME':
    case 'STAR_SYSTEM_HUB':
      return false;
  }
}

function enText(value: number): string {
  return `${formatWholeNumber(value)} EN`;
}

// ── Status ───────────────────────────────────────────────────────────────────

function statusHeadline(state: GameState): string {
  const { autobot } = state;
  if (autobot.mode === 'IDLE') return `AutoBot is idle. ${START_HINT}`;
  const progress = progressText(autobotProgress(state));
  return `AutoBot is ${autobotModeLabel(autobot.mode).toLowerCase()}: ${progress} — ${autobot.statusReason}.`;
}

function planStatus(state: GameState): CopilotPlan {
  return readOnlyPlan('AutoBot status', {
    text: statusHeadline(state),
    card: { title: 'AutoBot', rows: autobotStatusRows(state) },
  });
}

// ── Launch ───────────────────────────────────────────────────────────────────

function objectivePhrase(charter: AutoBotCharter, targetName: string | null): string {
  switch (charter.objective) {
    case 'SURVEY_SYSTEMS':
      return `survey ${plural(charter.targetSystemCount, 'system')}`;
    case 'SCAN_CURRENT_SYSTEM':
      return 'scan this system';
    case 'SCAN_LOCAL_BODIES':
      return charter.orders.bodyFilter === 'PLANETS_ONLY'
        ? 'scan the local planets'
        : 'scan the local bodies';
    case 'ROUTE_AND_SCAN':
      return `route to ${targetName ?? 'the target'} and scan`;
  }
}

function launchSummary(next: GameState): string {
  const { autobot } = next;
  const goal = objectivePhrase(autobot, targetNameOf(next));
  return `AutoBot: ${goal}, keeping ${enText(autobot.orders.minEnergyReserve)} in reserve`;
}

/** The reason a route charter has no way to its target on the chart, or null when a lane leads there. */
function unreachableReason(state: GameState, launch: AutoBotLaunch): string | null {
  const target = launch.targetSystemId;
  if (launch.objective !== 'ROUTE_AND_SCAN' || target === undefined) return null;
  const path = findShortestPath(buildKnownMapView(state).edges, state.currentLocationId, target);
  return path === null
    ? `No charted hyperlane path to ${systemNameOf(state, target)} yet. Scan the systems on the way to chart more lanes.`
    : null;
}

function planLaunch(
  command: Extract<AutobotCommand, { kind: 'autobot_launch' }>,
  state: GameState
): CopilotPlan {
  const intent = 'Start an AutoBot charter';
  if (charterBlockedPhase(state.gamePhase)) {
    return blockedPlan(
      intent,
      `AutoBot can't take the helm on the ${phaseLabel(state)} screen. Finish here first, then ask again.`
    );
  }
  const unreachable = unreachableReason(state, command.launch);
  if (unreachable !== null) return blockedPlan(intent, unreachable);
  return actionPlan(
    state,
    launchSummary,
    [{ type: 'START_AUTOBOT_CHARTER', payload: command.launch }],
    (next) => ({ text: `${launchSummary(next)}. I'll report each step in the Log.` })
  );
}

// ── Standing orders ──────────────────────────────────────────────────────────

const onOff = (on: boolean): string => (on ? 'on' : 'off');

const ORDER_PHRASES: readonly (readonly [
  keyof AutoBotStandingOrders,
  (orders: AutoBotStandingOrders) => string,
])[] = [
  ['minEnergyReserve', (o) => `keep ${enText(o.minEnergyReserve)} in reserve`],
  ['scanSystems', (o) => `system scans ${onOff(o.scanSystems)}`],
  ['scanBodies', (o) => `body scans ${onOff(o.scanBodies)}`],
  ['bodyFilter', (o) => (o.bodyFilter === 'PLANETS_ONLY' ? 'planets only' : 'all bodies')],
  ['stopOnSafeBody', (o) => `stop on safe bodies ${onOff(o.stopOnSafeBody)}`],
  ['stopOnUnsafeBody', (o) => `stop on unsafe bodies ${onOff(o.stopOnUnsafeBody)}`],
  ['maxHops', (o) => `at most ${plural(o.maxHops, 'hop')}`],
  ['allowMinigameD100', (o) => `d100 assist on minigames ${onOff(o.allowMinigameD100)}`],
];

/** The changed orders in words, as the charter will hold them once the change is applied. */
function describeOrders(
  change: Partial<AutoBotStandingOrders>,
  orders: AutoBotStandingOrders
): string {
  return ORDER_PHRASES.filter(([key]) => key in change)
    .map(([, phrase]) => phrase(orders))
    .join(', ');
}

function planOrders(
  command: Extract<AutobotCommand, { kind: 'autobot_orders' }>,
  state: GameState
): CopilotPlan {
  const current = state.autobot.orders;
  const applied = applyOrders(current, command.orders, state.maxEnergy);
  const summary = `AutoBot standing orders: ${describeOrders(command.orders, applied)}`;
  if (applied === current) {
    return readOnlyPlan(summary, {
      text: `Already set: ${describeOrders(command.orders, current)}.`,
    });
  }
  return actionPlan(
    state,
    summary,
    [{ type: 'UPDATE_AUTOBOT_ORDERS', payload: command.orders }],
    () => ({
      text: `Standing orders updated: ${describeOrders(command.orders, applied)}.`,
    })
  );
}

// ── Controls ─────────────────────────────────────────────────────────────────

/** The modes each control can leave, and what to tell the player when the charter is elsewhere. */
const CONTROL_FROM: Readonly<Record<AutobotControl, readonly AutoBotMode[]>> = {
  pause: ['ACTIVE', 'HOLDING'],
  hold: ['ACTIVE'],
  resume: ['HOLDING', 'PAUSED'],
  stop: ['ACTIVE', 'HOLDING', 'PAUSED', 'COMPLETED'],
};

const CONTROL_DONE: Readonly<Record<AutobotControl, string>> = {
  pause: 'AutoBot is paused. Say “autobot resume” to continue.',
  hold: 'AutoBot is holding. Say “autobot resume” to continue.',
  resume: 'AutoBot is running again.',
  stop: 'AutoBot stopped. Its standing orders are kept.',
};

const MODE_STATES: Readonly<Record<AutoBotMode, string>> = {
  IDLE: `AutoBot isn't running. ${START_HINT}`,
  ACTIVE: 'AutoBot is already running.',
  HOLDING: 'AutoBot is already holding. Say “autobot resume” to continue.',
  PAUSED: 'AutoBot is already paused. Say “autobot resume” to continue.',
  COMPLETED: `That charter is complete. ${START_HINT}`,
};

function controlRefusal(control: AutobotControl, mode: AutoBotMode): string {
  if (control === 'stop' && mode === 'IDLE') return 'AutoBot is already idle.';
  if (control === 'hold' && mode === 'PAUSED')
    return 'AutoBot is paused. Say “autobot resume” first.';
  return MODE_STATES[mode];
}

function planControl(
  command: Extract<AutobotCommand, { kind: 'autobot_control' }>,
  state: GameState
): CopilotPlan {
  const { control } = command;
  const summary = `AutoBot: ${control}`;
  const { mode } = state.autobot;
  if (!CONTROL_FROM[control].includes(mode)) {
    return blockedPlan(summary, controlRefusal(control, mode));
  }
  const change = AUTOBOT_PLAYER_CONTROLS[control];
  return actionPlan(state, summary, [{ type: 'SET_AUTOBOT_MODE', payload: change }], () => ({
    text: CONTROL_DONE[control],
  }));
}

const AUTOBOT_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'autobot_launch',
  'autobot_orders',
  'autobot_control',
  'autobot_status',
]);

export function isAutobotCommand(command: CopilotCommand): command is AutobotCommand {
  return AUTOBOT_KINDS.has(command.kind);
}

/** The plan for one AutoBot command. */
export function planAutobotCommand(command: AutobotCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'autobot_status':
      return planStatus(state);
    case 'autobot_launch':
      return planLaunch(command, state);
    case 'autobot_orders':
      return planOrders(command, state);
    case 'autobot_control':
      return planControl(command, state);
  }
}
