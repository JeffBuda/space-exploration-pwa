import type { CelestialBody, GameAction, GameState } from '@/engine/gameStateMachine.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { buildCopilotState } from '@/test/copilotFixture';
import { gameReducer } from '@/game/gameReducer';
import {
  EMPTY_COPILOT_SESSION,
  cancelPending,
  confirmPending,
  submitCopilotInput,
  type CopilotStep,
} from '@/lib/copilotSession';
import '@/test/plugDebugShell';

export const NOW_MS = new Date(2026, 11, 11, 15, 5).getTime();
const DRAW = (): number => 0.5;

function ghostBody(id: string, name: string, minable: readonly string[]): CelestialBody {
  return {
    id,
    systemId: 'ghost',
    parentBodyId: null,
    kind: 'planet',
    name,
    safety: 'Safe',
    resourceHints: minable,
    minableElements: minable,
  };
}

/** The mini sector, with bodies in `ghost`, a system the ship has never revealed. */
export function sector(overrides: Partial<GameState> = {}): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeBodies: {
      ...base.universeBodies,
      ghost: [
        ghostBody('ghost-1', 'Ghost Prime', ['Au', 'Fe']),
        ghostBody('ghost-2', 'Ghost Two', ['C']),
      ],
    },
    ...overrides,
  });
}

/** A full generated universe (54 systems, ports, contracts), standing at the hub of the home system. */
export function bigUniverse(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState('debug-shell'), gamePhase: 'STAR_SYSTEM_HUB', ...overrides };
}

export interface Turn {
  readonly reply: string;
  readonly actions: readonly GameAction[];
  readonly copyText: string | undefined;
  readonly pending: boolean;
}

/** One chat conversation against a fixed game state: each line sees the result the last one left open. */
export function talk(state: GameState): (line: string) => Turn {
  let session = EMPTY_COPILOT_SESSION;
  return (line) => {
    const before = session.messages.length;
    const step = submitCopilotInput(session, line, state, NOW_MS, DRAW);
    session = step.session;
    const reply = step.session.messages
      .slice(before)
      .filter((message) => message.role === 'copilot')
      .map((message) => message.text)
      .join('\n');
    return {
      reply,
      actions: step.actions,
      copyText: step.copyText,
      pending: step.session.pending !== null,
    };
  };
}

export const replyOf = (line: string, state: GameState = sector()): string =>
  talk(state)(line).reply;

export interface Play {
  /** Types one line. Whatever it dispatches is applied to the game before the next line. */
  readonly say: (line: string) => Turn;
  /** Says yes to the offer the last line made. */
  readonly confirm: () => Turn;
  /** Says no to it. */
  readonly cancel: () => Turn;
  /** A change that happens outside the chat, such as another screen removing a colony. */
  readonly dispatch: (action: GameAction) => void;
  readonly state: () => GameState;
}

/** Like `talk`, but the game moves on: dispatched actions are reduced, so a later line sees what an earlier one did. */
export function play(initial: GameState): Play {
  let state = initial;
  let session = EMPTY_COPILOT_SESSION;
  const take = (step: CopilotStep, before: number): Turn => {
    session = step.session;
    state = step.actions.reduce((current, action) => gameReducer(current, action), state);
    const reply = step.session.messages
      .slice(before)
      .filter((message) => message.role === 'copilot')
      .map((message) => message.text)
      .join('\n');
    return {
      reply,
      actions: step.actions,
      copyText: step.copyText,
      pending: step.session.pending !== null,
    };
  };
  return {
    say: (line) =>
      take(submitCopilotInput(session, line, state, NOW_MS, DRAW), session.messages.length),
    confirm: () => take(confirmPending(session, state, NOW_MS), session.messages.length),
    cancel: () => take(cancelPending(session, state, NOW_MS), session.messages.length),
    dispatch: (action) => {
      state = gameReducer(state, action);
    },
    state: () => state,
  };
}
