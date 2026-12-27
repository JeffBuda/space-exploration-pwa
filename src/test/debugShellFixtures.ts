import type { CelestialBody, GameAction, GameState } from '@/engine/gameStateMachine.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from '@/lib/copilotSession';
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
