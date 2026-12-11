/**
 * The interaction contract of the Co-Pilot session: questions are answered, greetings are
 * friendly, a valid mining order runs at once, and no unsafe speech act ever runs an action.
 */
import { describe, it, expect } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotStep } from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);
const LANDED = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });
/** A plotted route: "clear route" is a change that still asks "Proceed?" (select no longer does). */
const ROUTED = buildCopilotState({ activeRoute: ['kepler-186'] });
const MINE_IRON = { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Fe' } };

function send(text: string, state: GameState = buildCopilotState()): CopilotStep {
  return submitCopilotInput(EMPTY_COPILOT_SESSION, text, state, NOW, () => 0);
}

function replyTo(text: string, state?: GameState): string {
  const { session } = send(text, state);
  return session.messages[session.messages.length - 1].text;
}

describe('greetings and introductions', () => {
  it.each(['Hi', 'Hello', 'Hey StarBot', 'Good morning'])(
    '"%s" gets a friendly greeting, with no action and no proposal',
    (text) => {
      const step = send(text);
      expect(step.actions).toEqual([]);
      expect(step.session.pending).toBeNull();
      expect(replyTo(text)).toContain("I'm StarBot");
    }
  );

  it('answers "What can you do?" with an introduction', () => {
    expect(replyTo('What can you do?')).toContain('I answer questions about your ship');
  });

  it('answers a greeting that carries a command, and still runs the command', () => {
    const step = send("Hi, what's my cargo?");
    expect(step.session.pending).toBeNull();
    expect(replyTo("Hi, what's my cargo?")).toContain('Cargo');
    expect(replyTo("Hi, what's my cargo?")).not.toContain("I'm StarBot");
  });

  it('keeps a waiting proposal in view when a greeting arrives', () => {
    const offered = send('clear route', ROUTED).session;
    const step = submitCopilotInput(offered, 'hello', ROUTED, NOW, () => 0);
    expect(step.session.pending).not.toBeNull();
    expect(step.session.messages.at(-1)?.text).toContain('Still waiting on');
  });
});

describe('questions are answered, not rejected', () => {
  it('says whether a valid mining order is possible, and does not run it', () => {
    const step = send('Can I mine iron?', LANDED);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(replyTo('Can I mine iron?', LANDED)).toContain("That's possible now: Mine");
  });

  it('explains why mining is not possible here', () => {
    expect(replyTo('Can I mine iron?')).toContain('Not right now. Mining needs a landing');
  });

  it('never says "not a command" to a question', () => {
    expect(replyTo('Should I mine iron?', LANDED)).not.toContain('not a command');
  });
});

describe('mining runs without confirmation when it is valid', () => {
  it('executes a valid mining order once, with no pending proposal', () => {
    const step = send('Mine iron', LANDED);
    expect(step.actions).toEqual([MINE_IRON]);
    expect(step.session.pending).toBeNull();
    expect(step.session.messages.at(-1)?.text).toContain('Mining Iron (Fe)');
  });

  it('keeps the typo note on a mining order that runs at once', () => {
    expect(replyTo('mine ironn', LANDED)).toContain('I took “ironn” to mean Iron.');
  });

  it('replaces a waiting proposal with the mining order, and marks the old one replaced', () => {
    const offered = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'takeoff',
      LANDED,
      NOW,
      () => 0
    ).session;
    const step = submitCopilotInput(offered, 'Mine iron', LANDED, NOW, () => 0);
    expect(step.actions).toEqual([MINE_IRON]);
    expect(step.session.pending).toBeNull();
    expect(step.session.messages[1].confirmation).toBe('replaced');
  });

  it('refuses mining the planner blocks, and runs nothing', () => {
    const step = send('Mine iron');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(replyTo('Mine iron')).toContain('Mining needs a landing on a safe body');
  });
});

describe('unsafe speech acts never run an action', () => {
  it.each([
    "Don't mine iron",
    'If iron is available, mine it',
    'Maybe I should mine iron',
    'Should I mine iron?',
    'Can I mine iron?',
  ])('"%s" does not execute', (text) => {
    const step = send(text, LANDED);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });
});

describe('read-only queries never create a proposal', () => {
  it.each(['status', 'where am I', 'help', 'tell me about tesla'])(
    '"%s" is answered at once',
    (text) => {
      const step = send(text);
      expect(step.session.pending).toBeNull();
      expect(step.actions).toEqual([]);
    }
  );
});
