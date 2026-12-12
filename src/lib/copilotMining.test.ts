/**
 * Mining as a complete natural-language interaction: a direct order runs once, a question never
 * runs, a missing element is asked for and the answer resolves, and an unavailable or ambiguous
 * element is explained instead of replaced.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotStep } from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);
const LANDED = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });
const HUB = buildCopilotState();

function mine(symbol: string) {
  return { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } };
}

/** Each line in turn, in one session, so a follow-up sees what came before it. */
function conversation(lines: readonly string[], state: GameState): CopilotStep[] {
  const steps: CopilotStep[] = [];
  let session = EMPTY_COPILOT_SESSION;
  for (const line of lines) {
    const step = submitCopilotInput(session, line, state, NOW, () => 0);
    steps.push(step);
    session = step.session;
  }
  return steps;
}

function lastReply(step: CopilotStep): string {
  return step.session.messages[step.session.messages.length - 1].text;
}

/** The step for the last line of a conversation, with the line before it run first. */
function after(lines: readonly string[], state: GameState = LANDED): CopilotStep {
  const steps = conversation(lines, state);
  return steps[steps.length - 1];
}

describe('a valid mining order runs once, with no confirmation', () => {
  it.each([
    'Mine iron',
    'Start mining iron',
    'I want to mine iron',
    'Mine some iron',
    'Mine the element iron',
  ])('"%s" dispatches the mining action and leaves no proposal', (line) => {
    const step = after([line]);
    expect(step.actions).toEqual([mine('Fe')]);
    expect(step.session.pending).toBeNull();
  });
});

describe('questions and unsafe speech acts never run mining', () => {
  it.each([
    'What can I mine here?',
    'Can you mine iron?',
    'Can I mine iron?',
    "Don't mine iron",
    'Maybe I should mine iron',
    'If iron is available, mine it',
  ])('"%s" dispatches nothing and leaves no proposal', (line) => {
    const step = after([line]);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });

  it('answers "What can I mine here?" with the minable elements and how to start', () => {
    const scanned = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol-earth'],
    });
    const reply = lastReply(after(['What can I mine here?'], scanned));
    expect(reply).toContain('On Earth: minables are');
    expect(reply).toContain('Say "mine Fe" to start.');
  });

  it('says a mining question is possible now, and that the order is still to come', () => {
    expect(lastReply(after(['Can you mine iron?']))).toBe(
      "That's possible now: Mine Iron (Fe). Give the order when you want it."
    );
  });

  it('explains why mining is not possible on another screen', () => {
    const step = after(['Can you mine iron?'], HUB);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain('Mining needs a landing on a safe body');
  });
});

describe('a missing element is asked for, and the answer resolves it', () => {
  it('asks which element, and lists the local minable elements', () => {
    expect(lastReply(after(['Mine']))).toBe(
      'Which element would you like to mine? You can mine here: Iron (Fe), Carbon (C).'
    );
  });

  it('runs nothing while the question is open', () => {
    expect(after(['Mine']).actions).toEqual([]);
  });

  it.each([
    ['Iron', 'Fe'],
    ['Fe', 'Fe'],
    ['Carbon', 'C'],
  ])('a one-word reply "%s" resolves to the element %s', (answer, symbol) => {
    const step = after(['Mine', answer]);
    expect(step.actions).toEqual([mine(symbol)]);
    expect(step.session.pending).toBeNull();
  });

  it('resolves a reply with a closing "please"', () => {
    expect(after(['Mine', 'Iron, please']).actions).toEqual([mine('Fe')]);
  });

  it('lets "the second one" pick from the offered list', () => {
    expect(after(['Mine', 'the second one']).actions).toEqual([mine('C')]);
  });

  it('keeps the typo note on an answer that runs at once', () => {
    expect(lastReply(after(['Mine', 'ironn']))).toContain('I took “ironn” to mean Iron.');
  });
});

describe('the open question ends when the player moves on or cancels', () => {
  it('drops the question when the player changes topic', () => {
    const step = after(['Mine', 'status', 'Iron']);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain("Sorry, I didn't catch a command");
  });

  it('drops the question when the player asks a question about mining', () => {
    expect(after(['Mine', 'What can I mine here?', 'Iron']).actions).toEqual([]);
  });

  it.each(['cancel', 'no', 'never mind'])('"%s" cancels the question', (cancel) => {
    const steps = conversation(['Mine', cancel, 'Iron'], LANDED);
    expect(lastReply(steps[1])).toBe('Cancelled.');
    expect(steps[2].actions).toEqual([]);
  });

  it('does not run a mining answer on a screen the player has left', () => {
    const steps = conversation(['Mine'], LANDED);
    const step = submitCopilotInput(steps[0].session, 'Iron', HUB, NOW, () => 0);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain("Sorry, I didn't catch a command");
  });
});

describe('an element is checked and never swapped for another', () => {
  it('rejects an element the body does not offer', () => {
    const step = after(['Mine', 'Gold']);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain('Gold (Au) is not minable here. Available: Fe, C.');
  });

  it('rejects an unavailable symbol given as the answer', () => {
    const step = after(['Mine', 'Ca']);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain('Calcium (Ca) is not minable here.');
  });

  it('asks which element when a one-word answer is ambiguous', () => {
    const step = after(['Mine', 'Cal']);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain('matches several elements: Calcium, Californium. Which one?');
  });

  it('checks the element the player picks from an ambiguous list against the body', () => {
    const step = after(['Mine', 'Cal', 'Calcium']);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain('Calcium (Ca) is not minable here.');
  });
});

describe('a mining order that is not on its own', () => {
  it('is not run inside a compound line', () => {
    const step = after(['Check status, then mine iron']);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastReply(step)).toContain('“mine iron” runs at once, so give it on its own.');
  });

  it('is refused when it depends on a condition the player cannot check', () => {
    const step = after(['If iron is available, mine it']);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toBe(
      "I can't check “iron is available” yet. I can only check “if I have enough” Energy."
    );
  });
});
