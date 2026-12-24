/**
 * The AutoPylot row on the HUD: a read model of the `pybot` slice (badge, short charter progress,
 * current step) and of which of Pause or Resume it offers. Pure, and `null` when no run is active,
 * so the row is not rendered.
 */
import type { PyBotSlice } from '@/engine/gameStateMachine.types';
import {
  AUTOPYLOT_OBJECTIVE_SHORT_LABELS,
  readOrdersFromMemory,
  readScriptStatusFromMemory,
} from './pybotCharterConfig';
import {
  charterCountsLabel,
  pybotPillViewFromSlice,
  type PyBotPillTone,
  type PyBotPillView,
} from './pybotView';

export type AutopylotHudBadge = 'RUNNING' | 'HOLDING' | 'PAUSED' | 'DONE' | 'FAULT';

export interface AutopylotHudView {
  readonly badge: AutopylotHudBadge;
  readonly tone: PyBotPillTone;
  readonly scriptName: string;
  /** Short charter progress, e.g. "Survey 1/3 sys · 1/10 hops"; null without a charter. */
  readonly progress: string | null;
  /** The current step in a few words, e.g. "In warp transit"; a fault names its line. */
  readonly step: string | null;
  readonly canPause: boolean;
  readonly canResume: boolean;
}

/** The HUD row's buttons and the actions they dispatch. Built by the app shell, rendered by the HUD. */
export interface AutoPylotHudModel {
  readonly view: AutopylotHudView;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onQuit: () => void;
  /** Opens the PyBot drawer tab. Absent where the screen has no drawer (minigame stages). */
  readonly onOpenPyBotTab?: () => void;
}

const BADGE_BY_PILL: Readonly<Record<PyBotPillView['badge'], AutopylotHudBadge | null>> = {
  IDLE: null,
  RUNNING: 'RUNNING',
  HOLDING: 'HOLDING',
  PAUSED: 'PAUSED',
  COMPLETED: 'DONE',
  FAULT: 'FAULT',
};

const STEP_SEPARATOR = ' — ';

function shortProgress(pybot: PyBotSlice): string | null {
  const { charter } = readScriptStatusFromMemory(pybot.memory);
  if (charter === null) return null;
  const maxHops = readOrdersFromMemory(pybot.memory).maxHops;
  return `${AUTOPYLOT_OBJECTIVE_SHORT_LABELS[charter.objective]} ${charterCountsLabel(charter, maxHops)}`;
}

/** The engine's status sentence up to its first dash: "In warp transit — awaiting arrival" → "In warp transit". */
function currentStep(pybot: PyBotSlice): string | null {
  if (pybot.mode === 'FAULT' && pybot.fault) {
    return `${pybot.fault.kind} on line ${pybot.fault.line}`;
  }
  const reason = readScriptStatusFromMemory(pybot.memory).statusReason;
  const [firstClause = ''] = (reason ?? '').split(STEP_SEPARATOR);
  const step = firstClause.trim();
  return step === '' ? null : step;
}

/** The HUD row for the run, or null when AutoPylot is idle, ended or never activated. */
export function autopylotHudView(pybot: PyBotSlice): AutopylotHudView | null {
  const pill = pybotPillViewFromSlice(pybot);
  const badge = pill ? BADGE_BY_PILL[pill.badge] : null;
  if (pill === null || badge === null) return null;
  return {
    badge,
    tone: pill.tone,
    scriptName: pybot.scriptName || 'AutoPylot',
    progress: shortProgress(pybot),
    step: currentStep(pybot),
    canPause: pill.action?.control === 'pause',
    canResume: pill.action?.control === 'resume',
  };
}

/** Whether the Star Map camera follows the ship: AutoPylot is flying or holding a position. */
export function autopylotFollowsShip(view: AutopylotHudView | null): boolean {
  return view?.badge === 'RUNNING' || view?.badge === 'HOLDING';
}
