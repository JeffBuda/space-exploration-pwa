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
import type { DebugHostData } from '@/lib/debugShell/hostTypes';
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
  readonly hostEffect: CopilotStep['hostEffect'];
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
      hostEffect: step.hostEffect,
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
      hostEffect: step.hostEffect,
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

/** What the app around the chat would hand the shell: a device, a few log lines and no snapshots, until a test says otherwise. */
export function fakeHost(overrides: Partial<DebugHostData> = {}): DebugHostData {
  return {
    appVersion: '9.9.9',
    device: {
      viewport: { width: 393, height: 659 },
      visualViewport: { width: 393, height: 659, offsetTop: 0, offsetLeft: 0, scale: 1 },
      screen: { width: 393, height: 852, pixelRatio: 3 },
      safeArea: { top: 59, right: 0, bottom: 34, left: 0 },
      keyboardOpen: true,
      displayMode: 'standalone (installed app)',
      storagePersisted: true,
      serviceWorker: 'controlled',
      online: true,
      language: 'en-US',
      timeZone: 'America/Chicago',
      userAgent: 'TestAgent/1.0',
    },
    log: [
      { id: 1, at: '15:00:00.001', label: 'voice-api', category: 'voice', text: 'start' },
      {
        id: 2,
        at: '15:00:01.002',
        label: 'StarBot',
        category: 'starbot',
        text: 'ls systems -> LIST',
      },
      { id: 3, at: '15:00:02.003', label: 'tap-guard', category: 'ui', text: 'settled' },
    ],
    actions: [
      {
        seq: 1,
        at: '15:00:00.500',
        type: 'MINE_START',
        detail: '{"bodyId":"earth"}',
        phases: 'STAR_SYSTEM_HUB',
      },
      {
        seq: 2,
        at: '15:00:03.500',
        type: 'DEPART',
        detail: '',
        phases: 'STAR_SYSTEM_HUB>IN_TRANSIT',
      },
    ],
    snapshots: [],
    lastChange: null,
    ...overrides,
  };
}
