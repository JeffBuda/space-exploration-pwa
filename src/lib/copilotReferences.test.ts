/**
 * Reference resolution on its own: each case builds the memory directly, so every branch
 * of the rules is reached without a whole conversation.
 */
import { describe, it, expect } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import {
  EMPTY_CONVERSATION_CONTEXT,
  liveEntities,
  liveOptions,
  rememberEntities,
  rememberOptions,
  rememberTurn,
  forgetOptions,
  optionsForMention,
  type ConversationContext,
  type ConversationEntity,
  type ConversationOption,
  type MentionChoice,
} from './copilotConversation';
import { resolveConversationReferences, type ReferenceOutcome } from './copilotReferences';

const state: GameState = buildCopilotState();
const scope = { gamePhase: state.gamePhase, locationId: state.currentLocationId };

const KEPLER: ConversationEntity = { id: 'kepler-186', type: 'system', label: 'Kepler-186' };
const TESLA: ConversationEntity = { id: 'tesla', type: 'system', label: 'Tesla' };
const EARTH: ConversationEntity = { id: 'sol-earth', type: 'body', label: 'Earth' };

function option(entity: ConversationEntity, rewrite: string): ConversationOption {
  return { ...entity, rewrite };
}

function contextWith(patch: Partial<ConversationContext>): ConversationContext {
  return { ...EMPTY_CONVERSATION_CONTEXT, scope, ...patch };
}

function resolve(
  input: string,
  context: ConversationContext = EMPTY_CONVERSATION_CONTEXT,
  pending: string | null = null,
  current: GameState = state
): ReferenceOutcome {
  return resolveConversationReferences(input, context, pending, current);
}

function expectClarify(outcome: ReferenceOutcome): string {
  if (outcome.kind !== 'clarify') throw new Error(`expected a clarification, got ${outcome.kind}`);
  return outcome.question;
}

function expectRewrite(outcome: ReferenceOutcome): string {
  if (outcome.kind !== 'rewritten') throw new Error(`expected a rewrite, got ${outcome.kind}`);
  return outcome.text;
}

describe('plain lines', () => {
  it('leaves a line with no reference alone', () => {
    expect(resolve('Take me to Kepler-186.')).toEqual({ kind: 'literal' });
  });

  it('does not treat "there" in a greeting as a place', () => {
    expect(resolve('hello there')).toEqual({ kind: 'literal' });
  });

  it('does not treat "there" as a place before a determiner', () => {
    expect(resolve('Is there a spaceport?')).toEqual({ kind: 'literal' });
    expect(resolve('Are there any probes?')).toEqual({ kind: 'literal' });
  });

  it('leaves a line that names its own target alone, so the new target wins', () => {
    const context = contextWith({ lastEntities: [TESLA] });
    expect(resolve('Add it to Kepler-186', context)).toEqual({ kind: 'literal' });
  });
});

describe('"it" and "there"', () => {
  it('rewrites "it" to the one live antecedent, and echoes it back', () => {
    const context = contextWith({ lastEntities: [KEPLER] });
    const outcome = resolve('How far away is it?', context);
    expect(outcome).toEqual({
      kind: 'rewritten',
      text: 'How far away is Kepler-186?',
      echo: 'I took “it” to mean Kepler-186.',
      keepsOptions: false,
    });
  });

  it('counts the same entity twice as one antecedent', () => {
    const context = contextWith({ lastEntities: [KEPLER, KEPLER] });
    expect(expectRewrite(resolve('Add it to my route', context))).toBe(
      'Add Kepler-186 to my route'
    );
  });

  it('rewrites every pronoun in the line', () => {
    const context = contextWith({ lastEntities: [KEPLER] });
    const outcome = resolve('Is it far from there?', context);
    expect(expectRewrite(outcome)).toBe('Is Kepler-186 far from Kepler-186?');
  });

  it('asks which one is meant when the last turn named two', () => {
    const context = contextWith({ lastEntities: [KEPLER, TESLA] });
    expect(expectClarify(resolve('How far away is it?', context))).toBe(
      'Do you mean Kepler-186 or Tesla?'
    );
  });

  it('asks what "it" refers to when nothing was named', () => {
    expect(expectClarify(resolve('How far away is it?'))).toBe(
      'What does “it” refer to? Name the system or body.'
    );
  });

  it('asks which place "there" means when nothing was named', () => {
    expect(expectClarify(resolve('How far is there?'))).toBe(
      'Which place do you mean by “there”? Name the system or body.'
    );
  });

  it('never resolves "there" to an element', () => {
    const element: ConversationEntity = { id: 'Fe', type: 'element', label: 'Iron' };
    const context = contextWith({ lastEntities: [element] });
    expect(expectClarify(resolve('How far is there?', context))).toContain('Which place');
  });

  it('resolves "it" to a body too', () => {
    const context = contextWith({ lastEntities: [EARTH] });
    expect(expectRewrite(resolve('How far away is it?', context))).toBe('How far away is Earth?');
  });

  it('refuses the memory once the state has changed', () => {
    const context = contextWith({ lastEntities: [KEPLER] });
    const moved = buildCopilotState({ gamePhase: 'IN_TRANSIT' });
    expect(expectClarify(resolve('How far away is it?', context, null, moved))).toContain(
      'What does “it” refer to?'
    );
  });

  it('never resolves to a system the player has not revealed', () => {
    const context = contextWith({
      lastEntities: [{ id: 'ghost', type: 'system', label: 'Ghost' }],
    });
    expect(expectClarify(resolve('How far away is it?', context))).toContain('What does “it”');
  });
});

describe('"that"', () => {
  it('names the pending proposal and asks for a yes or a no', () => {
    expect(expectClarify(resolve('Do that.', EMPTY_CONVERSATION_CONTEXT, 'Plot route'))).toBe(
      'To run **Plot route**, say yes. To drop it, say no.'
    );
  });

  it('asks for a command when no proposal is pending', () => {
    expect(expectClarify(resolve('that one please'))).toContain('no pending proposal');
  });
});

describe('"again"', () => {
  it('says there is nothing to repeat at the start', () => {
    expect(expectClarify(resolve('Again'))).toBe('There is nothing to repeat yet.');
  });

  it('asks before it would repeat a change', () => {
    const context = rememberTurn(EMPTY_CONVERSATION_CONTEXT, { kind: 'change' });
    expect(expectClarify(resolve('do it again', context))).toContain("won't repeat a change");
  });

  it('repeats the last read-only text', () => {
    const context = rememberTurn(EMPTY_CONVERSATION_CONTEXT, {
      kind: 'read',
      text: 'What is my energy?',
    });
    expect(resolve('Say again', context)).toEqual({
      kind: 'rewritten',
      text: 'What is my energy?',
      echo: 'I took “again” to mean “What is my energy?”.',
      keepsOptions: false,
    });
  });
});

describe('"the second one" and "the first one"', () => {
  const pair = contextWith({
    lastCandidateList: [option(KEPLER, 'Take me to Kepler-186'), option(TESLA, 'Take me to Tesla')],
    scope,
  });

  it('asks for a list when there is none', () => {
    expect(expectClarify(resolve('The second one.'))).toBe(
      "I don't have a list to pick from. Name the one you want."
    );
  });

  it('picks the option by its position and keeps the list for the next turn', () => {
    expect(resolve('The second one.', pair)).toEqual({
      kind: 'rewritten',
      text: 'Take me to Tesla',
      echo: 'I took “the second one” to mean Tesla.',
      keepsOptions: true,
    });
    expect(expectRewrite(resolve('the first one', pair))).toBe('Take me to Kepler-186');
  });

  it('asks again when the list is shorter than the ordinal', () => {
    const single = contextWith({ lastCandidateList: [option(KEPLER, 'Take me to Kepler-186')] });
    expect(expectClarify(resolve('The second one.', single))).toBe(
      'My last list has only 1, so there is no second one.'
    );
  });

  it('ignores an option list from another state', () => {
    const moved = buildCopilotState({ gamePhase: 'IN_TRANSIT' });
    expect(expectClarify(resolve('The second one.', pair, null, moved))).toContain(
      "I don't have a list"
    );
  });
});

describe('"the other one"', () => {
  const anchored = (labelled: ConversationEntity, options: ConversationOption[]) =>
    contextWith({ lastCandidateList: options, lastEntities: [labelled] });
  const two = [option(KEPLER, 'Take me to Kepler-186'), option(TESLA, 'Take me to Tesla')];

  it('with no list, asks for one', () => {
    expect(expectClarify(resolve('The other one'))).toBe(
      "I don't have a list of options right now."
    );
  });

  it('with one option, says there is no other', () => {
    const context = contextWith({ lastCandidateList: [option(KEPLER, 'Take me to Kepler-186')] });
    expect(expectClarify(resolve('The other one', context))).toBe(
      'My last list has no other option.'
    );
  });

  it('with two options and one already named, takes the other', () => {
    expect(expectRewrite(resolve('The other one', anchored(KEPLER, two)))).toBe('Take me to Tesla');
  });

  it('with two options and none named, asks which is meant', () => {
    expect(expectClarify(resolve('The other one', contextWith({ lastCandidateList: two })))).toBe(
      'Which one? Kepler-186 or Tesla?'
    );
  });

  it('with several options, asks which is meant', () => {
    const three = [...two, option({ id: 'sol', type: 'system', label: 'Sol' }, 'Take me to Sol')];
    expect(expectClarify(resolve('The other one', anchored(KEPLER, three)))).toBe(
      'Which one? I can choose from Kepler-186, Tesla or Sol.'
    );
  });

  it('ignores an option that has fallen out of reach', () => {
    const hidden = { id: 'ghost', type: 'system' as const, label: 'Ghost' };
    const context = anchored(KEPLER, [
      option(KEPLER, 'Take me to Kepler-186'),
      option(hidden, 'Take me to Ghost'),
    ]);
    expect(expectClarify(resolve('The other one', context))).toBe(
      'My last list has no other option.'
    );
  });
});

describe('conversation memory', () => {
  it('keeps the earlier entities when a later turn names none', () => {
    const named = rememberEntities(EMPTY_CONVERSATION_CONTEXT, [], state);
    expect(named).toBe(EMPTY_CONVERSATION_CONTEXT);
  });

  it('stores the referable entities of a turn, with labels from the live state', () => {
    const extracted = [
      {
        type: 'system',
        rawText: 'kepler',
        normalizedText: 'kepler',
        value: 'kepler-186',
        canonicalId: 'kepler-186',
        start: 0,
        end: 6,
        matchedBy: 'prefix',
      },
      {
        type: 'quantity',
        rawText: '2',
        normalizedText: '2',
        value: 2,
        start: 7,
        end: 8,
        matchedBy: 'number',
      },
      {
        type: 'element',
        rawText: 'iron',
        normalizedText: 'iron',
        value: 'Fe',
        canonicalId: 'Fe',
        start: 9,
        end: 13,
        matchedBy: 'exact',
      },
      {
        type: 'body',
        rawText: 'earth',
        normalizedText: 'earth',
        value: 'sol-earth',
        canonicalId: 'sol-earth',
        start: 14,
        end: 19,
        matchedBy: 'exact',
      },
    ] as const;
    const context = rememberEntities(EMPTY_CONVERSATION_CONTEXT, extracted, state);
    expect(context.lastEntities).toEqual([
      { id: 'kepler-186', type: 'system', label: 'Kepler-186' },
      { id: 'Fe', type: 'element', label: 'Iron' },
      { id: 'sol-earth', type: 'body', label: 'Earth' },
    ]);
    expect(context.scope).toEqual(scope);
  });

  it('drops memory recorded in another state before it stores anything new', () => {
    const before = rememberEntities(
      EMPTY_CONVERSATION_CONTEXT,
      [
        {
          type: 'system',
          rawText: 'tesla',
          normalizedText: 'tesla',
          value: 'tesla',
          canonicalId: 'tesla',
          start: 0,
          end: 5,
          matchedBy: 'exact',
        },
      ],
      state
    );
    const moved = buildCopilotState({ gamePhase: 'IN_TRANSIT' });
    const after = rememberOptions(before, [option(KEPLER, 'Take me to Kepler-186')], moved);
    expect(after.lastEntities).toEqual([]);
    expect(after.lastCandidateList).toHaveLength(1);
  });

  it('reads nothing from a missing scope', () => {
    expect(liveEntities(EMPTY_CONVERSATION_CONTEXT, state)).toEqual([]);
    expect(liveOptions(EMPTY_CONVERSATION_CONTEXT, state)).toEqual([]);
  });

  it('forgets the option list without touching the entities', () => {
    const context = contextWith({
      lastEntities: [KEPLER],
      lastCandidateList: [option(TESLA, 'x')],
    });
    expect(forgetOptions(context)).toEqual({ ...context, lastCandidateList: [] });
  });

  it('keeps no options from an empty list', () => {
    expect(rememberOptions(EMPTY_CONVERSATION_CONTEXT, [], state)).toBe(EMPTY_CONVERSATION_CONTEXT);
  });
});

describe('optionsForMention', () => {
  const mercury: MentionChoice = { id: 'mercury', label: 'Mercury', type: 'system' };

  it('re-runs the clause with each choice, replacing the last occurrence of the mention', () => {
    expect(optionsForMention('Take me to Me', 'me', [mercury])).toEqual([
      { ...mercury, rewrite: 'Take me to Mercury' },
    ]);
  });

  it('gives no option when the mention is not in the clause', () => {
    expect(optionsForMention('Take me to Mars', 'venus', [mercury])).toEqual([]);
  });

  it('gives no option for an empty mention', () => {
    expect(optionsForMention('Take me', '', [mercury])).toEqual([]);
  });
});
