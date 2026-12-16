/**
 * What the player sees of the AutoBot charter: the mode and progress words, the status card of the
 * chat and the view of the map pill. One reader serves both, so the chat and the pill never
 * disagree. It reads only the charter and the state it counts; nothing here changes the game. Pure.
 */
import { lookup } from '@/lib/records';
import { AUTOBOT_OBJECTIVE_LABELS, type AutoBotPlayerControl } from '@/engine/autobotCharter';
import { eligibleBodies, pendingBodies, surveyedSoFar } from '@/engine/autobotDuties';
import type { AutoBotCharter, AutoBotMode, GameState } from '@/engine/gameStateMachine.types';
import { formatWholeNumber } from './formatNumber';
import type { CopilotCardRow } from './copilotTypes';

const MODE_LABELS: Readonly<Record<AutoBotMode, string>> = {
  IDLE: 'Idle',
  ACTIVE: 'Active',
  HOLDING: 'Holding',
  PAUSED: 'Paused',
  COMPLETED: 'Complete',
};

export function autobotModeLabel(mode: AutoBotMode): string {
  return MODE_LABELS[mode];
}

/** Systems or bodies done out of the number the charter asked for. */
export interface AutobotProgress {
  readonly done: number;
  readonly total: number;
  readonly unit: string;
}

/** How far the charter has come. The single-system objectives count the system or its bodies here. */
export function autobotProgress(state: Readonly<GameState>): AutobotProgress {
  const { autobot } = state;
  const here = state.currentLocationId;
  switch (autobot.objective) {
    case 'SURVEY_SYSTEMS':
      return { done: surveyedSoFar(state), total: autobot.targetSystemCount, unit: 'systems' };
    case 'ROUTE_AND_SCAN':
      return { done: Math.min(1, surveyedSoFar(state)), total: 1, unit: 'target' };
    case 'SCAN_CURRENT_SYSTEM':
      return { done: state.scannedSystemIds.includes(here) ? 1 : 0, total: 1, unit: 'system' };
    case 'SCAN_LOCAL_BODIES': {
      const total = eligibleBodies(state, here).length;
      return { done: total - pendingBodies(state, here).length, total, unit: 'bodies' };
    }
  }
}

export function progressText(progress: AutobotProgress): string {
  const { done, total, unit } = progress;
  return `${formatWholeNumber(done)}/${formatWholeNumber(total)} ${unit}`;
}

/** The charter's target system, named as the chart names it. */
export function targetNameOf(state: Readonly<GameState>): string | null {
  const id = state.autobot.targetSystemId;
  return id === undefined ? null : (lookup(state.universeNodes, id)?.name ?? id);
}

function objectiveText(state: Readonly<GameState>): string {
  const { objective } = state.autobot;
  const target = targetNameOf(state);
  const label = AUTOBOT_OBJECTIVE_LABELS[objective];
  return objective === 'ROUTE_AND_SCAN' && target !== null ? `${label}: ${target}` : label;
}

function reserveText(charter: AutoBotCharter): string {
  return `${formatWholeNumber(charter.orders.minEnergyReserve)} EN`;
}

function d100Text(charter: AutoBotCharter): string {
  return charter.orders.allowMinigameD100
    ? 'On: AutoBot rolls the d100 for its minigames'
    : 'Off: AutoBot waits for you to play its minigames';
}

/** The rows of the chat's status card: all of them for a charter, just the standing orders when idle. */
export function autobotStatusRows(state: Readonly<GameState>): readonly CopilotCardRow[] {
  const { autobot } = state;
  const mode = { label: 'Mode', value: autobotModeLabel(autobot.mode) };
  const reserve = { label: 'Reserve', value: reserveText(autobot) };
  const d100 = { label: 'Minigame d100', value: d100Text(autobot) };
  const reason = { label: 'Status', value: autobot.statusReason };
  if (autobot.mode === 'IDLE') return [mode, reserve, d100, reason];
  return [
    mode,
    { label: 'Objective', value: objectiveText(state) },
    { label: 'Progress', value: progressText(autobotProgress(state)) },
    {
      label: 'Hops',
      value: `${formatWholeNumber(autobot.hopsTakenCount)}/${formatWholeNumber(autobot.orders.maxHops)}`,
    },
    reserve,
    d100,
    { label: 'Last command', value: autobot.lastEmittedActionType ?? 'none yet' },
    reason,
  ];
}

/** What AutoBot is doing right now, in one word for the map pill. */
export function autobotActivityLabel(state: Readonly<GameState>): string {
  if (state.gamePhase === 'MINIGAME') return 'Minigame';
  if (state.gamePhase === 'IN_TRANSIT' || state.activeRoute.length > 0) return 'Routing';
  if (state.gamePhase === 'ORBITING_BODY') return 'Scanning';
  if (state.autobot.mode === 'HOLDING' || state.autobot.mode === 'PAUSED') return 'Holding';
  return 'Surveying';
}

export type AutobotPillTone = 'active' | 'hold' | 'paused';

/** What the shell hands the drawer: the pill view and the control its button dispatches. */
export interface AutobotControls {
  readonly view: AutobotPillView | null;
  readonly onAction: (control: AutobotPillView['action']['control']) => void;
}

/** The one button of the pill: it pauses a running AutoBot and resumes a held or paused one. */
export interface AutobotPillAction {
  readonly control: Extract<AutoBotPlayerControl, 'pause' | 'resume'>;
  readonly label: string;
}

/** What the map pill shows while a charter is on the books. */
export interface AutobotPillView {
  readonly title: string;
  readonly tone: AutobotPillTone;
  readonly detail: string;
  readonly reason: string;
  readonly action: AutobotPillAction;
}

type PillMode = Exclude<AutoBotMode, 'IDLE' | 'COMPLETED'>;

const PILL_MODES: Readonly<
  Record<
    PillMode,
    { readonly title: string; readonly tone: AutobotPillTone; readonly action: AutobotPillAction }
  >
> = {
  ACTIVE: {
    title: 'AUTOBOT ACTIVE',
    tone: 'active',
    action: { control: 'pause', label: 'Pause' },
  },
  HOLDING: {
    title: 'AUTOBOT HOLD',
    tone: 'hold',
    action: { control: 'resume', label: 'Resume' },
  },
  PAUSED: {
    title: 'AUTOBOT PAUSED',
    tone: 'paused',
    action: { control: 'resume', label: 'Resume' },
  },
};

/** The pill for the charter's mode, or null when AutoBot is idle or finished and has nothing to show. */
export function autobotPillView(state: Readonly<GameState>): AutobotPillView | null {
  const { mode, objective, statusReason } = state.autobot;
  if (mode === 'IDLE' || mode === 'COMPLETED') return null;
  const shown = PILL_MODES[mode];
  return {
    ...shown,
    detail: `${autobotActivityLabel(state)} · ${AUTOBOT_OBJECTIVE_LABELS[objective]} · ${progressText(autobotProgress(state))}`,
    reason: statusReason,
  };
}
