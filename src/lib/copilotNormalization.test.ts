/**
 * Pure normalization and speech-act detection: polite framing, contractions,
 * questions, suggestions, negations and conditionals. Regression tests cover
 * every existing parser fixture phrase that still must parse.
 */
import { describe, it, expect } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { isReadOnlyCommand } from './copilotReadOnly';
import { parseCopilotCommand } from './shipCopilotParser';
import {
  firstScopedSubject,
  lastScopedSubject,
  normalizeCopilotInput,
  questionSubject,
  stripTrailingPunctuation,
  type NormalizedInput,
  type SpeechAct,
} from './copilotNormalization';

function normalize(input: string): NormalizedInput {
  return normalizeCopilotInput(input);
}

function parseOf(input: string, state: GameState = buildCopilotState()) {
  return parseCopilotCommand(normalizeCopilotInput(input).normalized, state);
}

describe('normalization', () => {
  it.each([
    ["I'd like to go to Mars", 'go to mars'],
    ['Could we travel to Mars?', 'travel to mars'],
    ['Can you take me to Mars?', 'take me to mars'],
    ['I want to mine iron', 'mine iron'],
    ["Let's scan the system", 'scan the system'],
    ['Would you mind scanning?', 'mind scanning'],
    ['Please go ahead and scan', 'scan'],
    ["I don't want to scan", 'i do not want to scan'],
    ['Hey! please select Kepler-186', 'hey! select kepler-186'],
  ])('%s normalizes to %s', (input, expected) => {
    expect(normalize(input).normalized).toBe(expected);
  });

  it('strips stacked polite wrappers from the front', () => {
    expect(normalize('Could you please scan the system').normalized).toBe('scan the system');
  });

  it('preserves the action, target and quantity of a command', () => {
    expect(normalize('buy 5 recon probes please').normalized).toBe('buy 5 recon probes');
    expect(normalize('sell 2 Fe at the market').normalized).toBe('sell 2 fe at the market');
    expect(normalize('plot route to tesla').normalized).toBe('plot route to tesla');
  });

  it('preserves the original utterance', () => {
    expect(normalize('Can I scan?').original).toBe('Can I scan?');
  });
});

describe('speech act detection', () => {
  it.each([
    ['scan', 'COMMAND'],
    ['select kepler-186', 'COMMAND'],
    ['status', 'COMMAND'],
    ['warp', 'COMMAND'],
    ["Let's scan", 'COMMAND'],
    ['let us mine iron', 'COMMAND'],
    ["don't scan", 'NEGATED_COMMAND'],
    ["Don't scan.", 'NEGATED_COMMAND'],
    ["I don't want to scan.", 'NEGATED_COMMAND'],
    ['Do not scan.', 'NEGATED_COMMAND'],
    ['never scan', 'NEGATED_COMMAND'],
    ['cant scan', 'NEGATED_COMMAND'],
    ['will not scan', 'NEGATED_COMMAND'],
    ['Can I scan?', 'QUESTION'],
    ['Should I scan?', 'QUESTION'],
    ['scan?', 'QUESTION'],
    ['What is my energy?', 'QUESTION'],
    ['If we scan, what happens?', 'CONDITIONAL'],
    ['scan if we have energy', 'CONDITIONAL'],
    ["Unless we're landed, scan", 'CONDITIONAL'],
    ['When I land, mine iron.', 'CONDITIONAL'],
    ['Once we orbit, scan.', 'CONDITIONAL'],
    ['After I scan, take off.', 'CONDITIONAL'],
    ['Take off when the mine is full.', 'CONDITIONAL'],
    ['Tell me when probe 2 arrives', 'CONDITIONAL'],
    ['Can I scan when I land?', 'CONDITIONAL'],
    ['What happens if I scan?', 'CONDITIONAL'],
    ['When was Magellan-1 launched?', 'QUESTION'],
    ['when did probe 2 get lost', 'QUESTION'],
    ['When will we arrive?', 'QUESTION'],
    ["When's the next pirate lane?", 'QUESTION'],
    ['Hey, when was Magellan-1 launched?', 'QUESTION'],
    ['Do you know when Magellan-1 was launched?', 'QUESTION'],
    ['Can you tell me when probe 2 will arrive?', 'QUESTION'],
    ['Tell me when probe 2 was launched', 'QUESTION'],
    ['What happened after the pirates hit us?', 'QUESTION'],
    ['What do I do once I am in orbit?', 'QUESTION'],
    ['Maybe we should scan', 'SUGGESTION'],
    ['Perhaps scan the system', 'SUGGESTION'],
    ['we could scan', 'SUGGESTION'],
    ['maybe', 'SUGGESTION'],
  ])('%s is a %s', (input, act) => {
    expect(normalize(input).speechAct).toBe(act as SpeechAct);
  });
});

describe('flags', () => {
  it('sets negated, conditional and interrogative independently of the act', () => {
    expect(normalize("don't scan?")).toMatchObject({
      speechAct: 'NEGATED_COMMAND',
      negated: true,
      conditional: false,
      interrogative: true,
    });
    expect(normalize('If we scan, what happens?')).toMatchObject({
      speechAct: 'CONDITIONAL',
      negated: false,
      conditional: true,
      interrogative: true,
    });
    expect(normalize('scan')).toMatchObject({
      speechAct: 'COMMAND',
      negated: false,
      conditional: false,
      interrogative: false,
    });
  });

  it('is case-insensitive', () => {
    expect(normalize("DON'T SCAN").speechAct).toBe('NEGATED_COMMAND');
    expect(normalize('Can I Scan?').speechAct).toBe('QUESTION');
    expect(normalize('SELECT Kepler-186').speechAct).toBe('COMMAND');
  });

  it('reads "no" after a mining/trade verb as the element Nobelium, not a negation', () => {
    expect(normalize('mine No')).toMatchObject({ speechAct: 'COMMAND', negated: false });
    expect(normalize('buy 2 No')).toMatchObject({ speechAct: 'COMMAND', negated: false });
    expect(normalize('no thanks')).toMatchObject({ negated: true });
    expect(normalize("don't mine No").speechAct).toBe('NEGATED_COMMAND');
  });

  it('handles extra whitespace and punctuation', () => {
    expect(normalize('  Do   NOT  scan  ').normalized).toBe('do not scan');
    expect(normalize('scan!!!').normalized).toBe('scan');
    expect(normalize('select kepler.').normalized).toBe('select kepler');
  });
});

describe('negation safety', () => {
  it('never turns a negated command into a positive command', () => {
    for (const input of [
      "don't scan",
      'do not scan',
      'never scan',
      "i don't want to scan",
      "don't, i mean, scan",
    ]) {
      const n = normalize(input);
      expect(n.speechAct).toBe('NEGATED_COMMAND');
      expect(n.negated).toBe(true);
      expect(n.normalized).toMatch(/\b(not|never)\b/);
    }
  });

  it('never strips a negation word as noise', () => {
    expect(normalize("i don't want to scan").normalized).toContain('not');
  });
});

describe('existing commands still parse after normalization', () => {
  const state = buildCopilotState();

  it.each([
    ['select kepler-186', { kind: 'select', systemId: 'kepler-186' }],
    ['mine iron', { kind: 'mine', symbol: 'Fe' }],
    ['status', { kind: 'status' }],
    ['warp', { kind: 'warp' }],
    ['plot route to tesla', { kind: 'select', systemId: 'tesla' }],
  ])('%s parses to the same command', (input, expected) => {
    expect(parseOf(input, state)?.command).toEqual(expected);
  });

  it('treats an unrecognized normalized utterance as no command', () => {
    expect(parseOf('hello there, nice weather')).toBeNull();
  });
});

describe('polite requests and embedded questions', () => {
  it.each([
    ['Can you take me to Mars?', 'COMMAND'],
    ['Could you please scan the system?', 'COMMAND'],
    ['Would you scan?', 'COMMAND'],
    ['Can I scan?', 'QUESTION'],
    ['I want to know whether I can afford to buy more probes.', 'QUESTION'],
  ])('%s is %s', (input, act) => {
    expect(normalize(input).speechAct).toBe(act as SpeechAct);
  });

  it('a polite request is not an interrogative', () => {
    expect(normalize('Could you scan?').interrogative).toBe(false);
  });
});

describe('dictation punctuation (US-CP-01)', () => {
  it.each([
    ['orbit, Hawking C – one', 'orbit hawking c-one'],
    ['scan hawking c—one', 'scan hawking c-one'],
    ['orbit, hawking c - 1', 'orbit hawking c-1'],
    ['mine, iron', 'mine iron'],
  ])('"%s" normalizes to "%s"', (input, expected) => {
    expect(normalize(input).normalized).toBe(expected);
  });

  it('keeps a dictated command a command', () => {
    expect(normalize('orbit, Hawking C – one')).toMatchObject({
      speechAct: 'COMMAND',
      negated: false,
    });
  });
});

describe('cessation and avoidance lead-ins (US-CP-02)', () => {
  it.each([
    'stop mining iron',
    'quit scanning',
    'cease mining iron',
    'halt the scan',
    'avoid landing',
    'skip orbiting Earth',
    'please stop mining iron',
    "don't bother mining iron",
    'never mind',
  ])('"%s" is a refusal, never a command', (input) => {
    const n = normalize(input);
    expect(n.speechAct).toBe('NEGATED_COMMAND');
    expect(n.negated).toBe(true);
  });

  it('keeps standalone "abort" an explicit command', () => {
    expect(normalize('abort')).toMatchObject({ speechAct: 'COMMAND', negated: false });
  });

  it.each(['banana hammock', 'iron', 'hello there nice weather'])(
    '"%s" has no known command verb, so it is UNKNOWN, not a silent COMMAND',
    (input) => {
      expect(normalize(input).speechAct).toBe('UNKNOWN');
    }
  );
});

describe('questionSubject', () => {
  it.each([
    ['can i mine iron', 'mine iron'],
    ['should i scan', 'scan'],
    ['could i buy 2 iron', 'buy 2 iron'],
  ])('reads "%s" as the command "%s"', (question, command) => {
    expect(questionSubject(question)).toBe(command);
  });

  it('leaves a line without a question lead as it is', () => {
    expect(questionSubject('mine iron')).toBe('mine iron');
  });

  it('keeps a question about a warp as the warp, so the answer names the same target', () => {
    expect(questionSubject('is it possible to warp')).toBe('is it possible to warp');
  });
});

describe('stripTrailingPunctuation', () => {
  it.each([
    ['hello!?', 'hello'],
    ['hello', 'hello'],
    ['!?', ''],
    ['hello? ', 'hello? '],
  ])('strips %j to %j', (input, expected) => {
    expect(stripTrailingPunctuation(input, '.!?')).toBe(expected);
  });
});

describe('scoped subject splits', () => {
  it.each([
    ['luna in sol', { head: 'luna', tail: 'sol' }],
    ['luna at sol in kepler', { head: 'luna', tail: 'sol in kepler' }],
    ['luna in  ', { head: 'luna', tail: ' ' }],
    ['luna in ', null],
    ['luna in', null],
    ['luna inorm', null],
    ['in sol', null],
  ])('first split of %j is %j', (input, expected) => {
    expect(firstScopedSubject(input)).toEqual(expected);
  });

  it.each([
    ['iron at sol', { head: 'iron', tail: 'sol' }],
    ['iron at sol in kepler', { head: 'iron at sol', tail: 'kepler' }],
    ['iron  at  sol', { head: 'iron ', tail: 'sol' }],
    ['iron at  ', { head: 'iron', tail: ' ' }],
    ['iron at ', null],
    ['iron at', null],
    [' at sol', { head: '', tail: 'sol' }],
    ['at sol', null],
  ])('last split of %j is %j', (input, expected) => {
    expect(lastScopedSubject(input)).toEqual(expected);
  });
});

describe('timing questions', () => {
  it('flags a question about timing and lets its "when" through the condition check', () => {
    expect(normalize('When was Magellan-1 launched?')).toMatchObject({
      speechAct: 'QUESTION',
      conditional: false,
      conditionWord: null,
      interrogative: true,
      timeQuestion: true,
    });
  });

  it('keeps a "when" that opens a condition a condition, and names it', () => {
    expect(normalize('When I land, mine iron.')).toMatchObject({
      speechAct: 'CONDITIONAL',
      conditional: true,
      conditionWord: 'when',
      timeQuestion: false,
    });
  });

  it('still refuses a timing question that also holds an "if"', () => {
    expect(normalize('When was probe 2 launched, and if so scan').speechAct).toBe('CONDITIONAL');
    expect(normalize('What happens if I scan when I land?').speechAct).toBe('CONDITIONAL');
  });

  it.each([
    ['If we scan, what happens?', 'if'],
    ['scan if we have energy', 'if'],
    ['Once we orbit, scan.', 'once'],
    ['After I scan, take off.', 'after'],
    ['Take off when the mine is full.', 'when'],
    ['After I scan, if it is safe, land.', 'after'],
    ['scan', null],
  ])('%s names the condition word %s', (input, word) => {
    expect(normalize(input).conditionWord).toBe(word);
  });

  it('keeps the frame right after "when", which is the question itself', () => {
    expect(normalize('When will we arrive?').normalized).toBe('when will we arrive');
    expect(normalize('When can we scan?').normalized).toBe('when can we scan');
  });

  it('still drops the same frames anywhere else in the line', () => {
    expect(normalize('select kepler, please').normalized).toBe('select kepler');
    expect(normalize('could you please scan, thanks').normalized).toBe('scan');
  });

  it.each([
    'When was Magellan-1 launched?',
    'When is it safe, warp to Tesla.',
    'When can I afford a probe, buy one.',
    'Do you know when probe 2 will arrive?',
    'What do I do once I am in orbit?',
  ])('%s never parses into a change', (input) => {
    const command = parseCopilotCommand(input, buildCopilotState())?.command ?? null;
    expect(command === null || isReadOnlyCommand(command)).toBe(true);
  });
});
