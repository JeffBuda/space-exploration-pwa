/**
 * Every phrase in `commandReference.ts` is run through the real parser and chat session, and the
 * reference must cover every verb phrase, catalog intent and whole-line command StarBot has.
 * `docs/starbot/COMMANDS.md` is generated from the same data and must match it.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from '@/lib/copilotPlanner';
import { getCopilotActionPolicy } from '@/lib/copilotActionPolicy';
import { EXACT_COMMANDS, EXACT_REWRITES, exactKey } from '@/lib/copilotExactCommands';
import { INTENTS, intentOfId } from '@/lib/copilotIntentCatalog';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from '@/lib/copilotSession';
import { CANCEL_WORDS, CONFIRM_WORDS, VERB_PHRASES } from '@/lib/copilotVocabulary';
import { parseCopilotCommand } from '@/lib/shipCopilotParser';
import { REFERENCE_ENTRIES, UNSUPPORTED_PHRASES } from '@/starbot/reference/commandReference';
import type { ReferenceEntry } from '@/starbot/reference/referenceTypes';
import '@/test/plugDebugShell';
import { plugInDebugHost } from '@/lib/debugHostSlot';
import { fakeHost } from '@/test/debugShellFixtures';
import { REFERENCE_STATES } from './referenceStates';
import { renderCommandReference } from './renderCommandReference';

const NOW_MS = new Date(2026, 11, 11, 15, 5).getTime();

plugInDebugHost(() =>
  fakeHost({
    snapshots: [
      {
        name: 'before',
        savedAtMs: NOW_MS,
        seed: 'abc',
        elapsedSeconds: 60,
        credits: 5,
        bytes: 2048,
      },
    ],
  })
);
const FIXED_DRAW = (): number => 0.5;
const DOC_PATH = fileURLToPath(new URL('../../../docs/starbot/COMMANDS.md', import.meta.url));

const stateOf = (entry: ReferenceEntry): GameState => REFERENCE_STATES[entry.scenario ?? 'base']();

/** The words of a phrase the way the parser tokenizes them: no quotes or apostrophes. */
function words(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[“”"'’`,:()]/g, ' ')
    .split(/\s+/)
    .filter((word) => word !== '')
    .join(' ')} `;
}

/** Everything StarBot says in answer to `input`, after the optional earlier line. */
function replyTo(entry: ReferenceEntry, input: string): { text: string; pending: boolean } {
  const state = stateOf(entry);
  const before =
    entry.after === undefined
      ? EMPTY_COPILOT_SESSION
      : submitCopilotInput(EMPTY_COPILOT_SESSION, entry.after, state, NOW_MS, FIXED_DRAW).session;
  const step = submitCopilotInput(before, input, state, NOW_MS, FIXED_DRAW);
  const text = step.session.messages
    .slice(before.messages.length)
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');
  return { text, pending: step.session.pending !== null };
}

const CASES = REFERENCE_ENTRIES.flatMap((entry) =>
  entry.inputs.map((input) => ({ entry, input, label: `${entry.name}: "${input}"` }))
);

describe('every listed phrase does what the reference says', () => {
  it.each(CASES)('$label', ({ entry, input }) => {
    const { expects } = entry;
    if (expects !== null) {
      const proposal = parseCopilotCommand(input, stateOf(entry));
      expect(proposal?.command, 'parsed command').toMatchObject(expects);
      if (proposal?.command) {
        expect(getCopilotActionPolicy({ ...proposal, rejection: null })).toBe(entry.policy);
        const plan = planCopilotCommand(proposal.command, stateOf(entry), NOW_MS);
        expect(
          plan.actions.map((action) => action.type),
          'engine actions'
        ).toEqual(entry.engine ?? []);
      }
    }
    const { text, pending } = replyTo(entry, input);
    expect(text).toContain(entry.replyIncludes);
    if (entry.policy === 'read-only') expect(pending).toBe(false);
  });
});

describe('the reference is exhaustive', () => {
  const allInputs = REFERENCE_ENTRIES.flatMap((entry) => entry.inputs);
  const allWords = allInputs.map(words);
  const allKeys = new Set(allInputs.map(exactKey));

  it('names every verb phrase in some phrase', () => {
    const missing = VERB_PHRASES.map(([phrase]) => phrase).filter(
      (phrase) => !allWords.some((text) => text.includes(` ${phrase} `))
    );
    expect(missing, 'verb phrases with no entry in commandReference.ts').toEqual([]);
  });

  it('gives every catalog intent an entry', () => {
    const listed = new Set(REFERENCE_ENTRIES.map((entry) => entry.intentId));
    const missing = INTENTS.map((intent) => intent.id).filter((id) => !listed.has(id));
    expect(missing, 'catalog intents with no entry in commandReference.ts').toEqual([]);
  });

  it('keeps each entry on a command its catalog intent really maps to', () => {
    for (const entry of REFERENCE_ENTRIES) {
      if (entry.intentId === undefined || entry.expects === null) continue;
      expect(intentOfId(entry.intentId)?.commandKind, entry.name).toBe(entry.expects.kind);
    }
  });

  it('lists every whole-line command phrase', () => {
    const phrases = [...EXACT_COMMANDS, ...EXACT_REWRITES].flatMap((entry) => entry.inputs);
    const missing = phrases.filter((phrase) => !allKeys.has(exactKey(phrase)));
    expect(missing, 'whole-line phrases with no entry in commandReference.ts').toEqual([]);
  });

  it('lists every confirm and cancel word', () => {
    const missing = [...CONFIRM_WORDS, ...CANCEL_WORDS].filter((word) => !allKeys.has(word));
    expect(missing).toEqual([]);
  });

  it('never gives one phrase two meanings in the same situation', () => {
    const seen = new Map<string, string>();
    for (const entry of REFERENCE_ENTRIES) {
      for (const input of entry.inputs) {
        const key = `${entry.after ?? ''}|${exactKey(input)}`;
        expect(seen.get(key), `"${input}" is listed twice`).toBeUndefined();
        seen.set(key, entry.name);
      }
    }
  });
});

describe('phrases StarBot does not understand yet', () => {
  it.each(UNSUPPORTED_PHRASES)('$input', ({ input, scenario }) => {
    const command = parseCopilotCommand(input, REFERENCE_STATES[scenario]())?.command ?? null;
    expect(command, 'it works now: move it into an entry of the reference').toBeNull();
  });
});

describe('docs/starbot/COMMANDS.md', () => {
  const expected = renderCommandReference(REFERENCE_ENTRIES, UNSUPPORTED_PHRASES);

  it('is generated from the reference', () => {
    if (process.env.UPDATE_STARBOT_COMMANDS === '1') writeFileSync(DOC_PATH, expected);
    expect(existsSync(DOC_PATH), 'run with UPDATE_STARBOT_COMMANDS=1 to create it').toBe(true);
    expect(
      readFileSync(DOC_PATH, 'utf8').replace(/\r\n/g, '\n'),
      'docs/starbot/COMMANDS.md is stale: run UPDATE_STARBOT_COMMANDS=1 npx vitest run src/test/starbot/commandReference.test.ts'
    ).toBe(expected);
  });
});
