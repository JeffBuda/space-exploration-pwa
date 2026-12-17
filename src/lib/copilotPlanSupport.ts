/**
 * Small shared helpers for the Co-Pilot planners: building blocked / executable
 * plans and previewing the engine's result by folding the real reducer over the
 * plan's actions (the reducer is pure, so previewing never touches live state).
 */
import { lookup } from '@/lib/records';
import type {
  CelestialBody,
  GameAction,
  GamePhase,
  GameState,
} from '@/engine/gameStateMachine.types';
import { FEATURE_REGISTRY } from '@/lib/featureFlags';
import { formatDuration } from '@/lib/game';
import type { CopilotPlan, CopilotReply } from './copilotTypes';
import { gameReducer } from '@/game/gameReducer';

/** Screens docked at a spaceport (concourse, market, job board). */
export const SPACEPORT_PHASES: ReadonlySet<GamePhase> = new Set([
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'SPACEPORT_BANK',
]);

/** Screens the ship may warp from. */
export const WARP_PHASES: ReadonlySet<GamePhase> = new Set([
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
]);

/** Screens a system scan may start from. */
export const SYSTEM_SCAN_PHASES: ReadonlySet<GamePhase> = new Set([
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
]);

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function systemNameOf(state: GameState, systemId: string): string {
  return lookup(state.universeNodes, systemId)?.name ?? systemId;
}

/** Whole seconds, rounded up so a countdown never reads 0 before it has finished. */
export function countdownText(seconds: number): string {
  return formatDuration(Math.ceil(seconds));
}

/** The body the ship has selected, looked up among the bodies of its current system. */
export function selectedBodyOf(state: GameState): CelestialBody | undefined {
  const bodies = lookup(state.universeBodies, state.currentLocationId) ?? [];
  return bodies.find((body) => body.id === state.selectedBodyId);
}

/** The revealed systems that are neither visited nor scanned: the frontier on the chart. */
export function frontierCandidateIds(state: GameState): readonly string[] {
  return state.revealedNodeIds.filter(
    (id) =>
      id !== state.currentLocationId &&
      !state.scannedSystemIds.includes(id) &&
      !state.visitedSystemIds.includes(id)
  );
}

/** Player-facing name of the screen the engine is on. */
export function phaseLabel(state: GameState): string {
  return FEATURE_REGISTRY.screens[state.gamePhase].label;
}

/** A refusal naming the screen the ship is on instead of the one the command needs. */
export function wrongScreen(state: GameState, needs: string): string {
  return `${needs} You are on the ${phaseLabel(state)} screen.`;
}

/** A command that cannot run right now: `message` is the guidance shown instead. */
export function blockedPlan(summary: string, message: string): CopilotPlan {
  return { summary, blocked: message, actions: [], effect: null, reply: { text: message } };
}

/** A read-only command: nothing to dispatch, just a reply. */
export function readOnlyPlan(summary: string, reply: CopilotReply): CopilotPlan {
  return { summary, blocked: null, actions: [], effect: null, reply };
}

/** Run `actions` through the real reducer and return the resulting state. */
export function applyActions(state: GameState, actions: readonly GameAction[]): GameState {
  return actions.reduce<GameState>((current, action) => gameReducer(current, action), state);
}

/**
 * An executable plan. When the reducer ignores every action (it silently rejects
 * anything its own guards forbid) the plan is blocked instead of pretending to work.
 */
export function actionPlan(
  state: GameState,
  summary: string | ((next: GameState) => string),
  actions: readonly GameAction[],
  describe: (next: GameState) => CopilotReply
): CopilotPlan {
  const next = applyActions(state, actions);
  const text = typeof summary === 'function' ? summary(next) : summary;
  if (next === state) {
    return blockedPlan(text, 'The ship rejected that command. Nothing was changed.');
  }
  return { summary: text, blocked: null, actions, effect: null, reply: describe(next) };
}
