/**
 * Every phrase in `verifiedPhrases.ts` does what the catalog says: it parses to the expected
 * command (or to no command, for refusals and clarifications), carries the expected action
 * policy, and — for confirmation answers — drives the real chat session the expected way.
 * `docs/starbot/VERIFIED_PHRASES.md` is generated from the same data and must match it.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getCopilotActionPolicy } from '@/lib/copilotActionPolicy';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from '@/lib/copilotSession';
import { parseCopilotCommand } from '@/lib/shipCopilotParser';
import { REFERENCE_STATES } from './referenceStates';
import { renderVerifiedPhrases } from './renderVerifiedPhrases';
import { VERIFIED_CATEGORIES, VERIFIED_PHRASES, type VerifiedPhrase } from './verifiedPhrases';

const NOW_MS = new Date(2026, 11, 11, 15, 5).getTime();
const FIXED_DRAW = (): number => 0.5;
const DOC_PATH = fileURLToPath(
  new URL('../../../docs/starbot/VERIFIED_PHRASES.md', import.meta.url)
);

const stateOf = (entry: VerifiedPhrase): GameState => REFERENCE_STATES[entry.scenario ?? 'base']();

const label = (entry: VerifiedPhrase): string =>
  `${entry.category}: "${entry.phrase}"${entry.scenario ? ` (${entry.scenario})` : ''}`;

describe('every verified phrase parses as catalogued', () => {
  it.each(VERIFIED_PHRASES.map((entry) => ({ entry, label: label(entry) })))(
    '$label',
    ({ entry }) => {
      if (entry.after !== undefined) {
        runSessionCase(entry);
        return;
      }
      const proposal = parseCopilotCommand(entry.phrase, stateOf(entry));
      if (entry.command === null) {
        expect(proposal?.command ?? null, 'must produce no command').toBeNull();
        if (entry.rejectionIncludes !== undefined) {
          expect(proposal?.rejection, 'refusal text').toContain(entry.rejectionIncludes);
        }
        return;
      }
      expect(proposal?.command, 'parsed command').toMatchObject(entry.command);
      if (entry.policy !== undefined && proposal?.command) {
        expect(getCopilotActionPolicy({ ...proposal, rejection: null })).toBe(entry.policy);
      }
      if (entry.replyIncludes !== undefined) {
        expect(sessionReply(entry, entry.phrase)).toContain(entry.replyIncludes);
      }
    }
  );
});

/** Run a phrase that answers (or fails to answer) a pending proposal, through the session. */
function runSessionCase(entry: VerifiedPhrase): void {
  const state = stateOf(entry);
  const after = entry.after;
  if (after === undefined) throw new Error(`session entry "${entry.phrase}" has no setup line`);
  const offered = submitCopilotInput(EMPTY_COPILOT_SESSION, after, state, NOW_MS, FIXED_DRAW);
  expect(offered.session.pending, 'the setup line must leave a pending proposal').not.toBeNull();
  const step = submitCopilotInput(offered.session, entry.phrase, state, NOW_MS, FIXED_DRAW);
  if (entry.sessionOutcome === 'confirmed') {
    expect(step.session.pending).toBeNull();
    expect(step.actions.length, 'confirmed orders dispatch engine actions').toBeGreaterThan(0);
  } else if (entry.sessionOutcome === 'cancelled') {
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  } else {
    expect(step.session.pending, 'unrelated replies leave the proposal waiting').not.toBeNull();
    expect(step.actions).toEqual([]);
  }
  if (entry.replyIncludes !== undefined) {
    expect(sessionReply(entry, entry.phrase)).toContain(entry.replyIncludes);
  }
}

/** Everything StarBot says in answer to `input` in the entry's scenario (no setup line). */
function sessionReply(entry: VerifiedPhrase, input: string): string {
  const step = submitCopilotInput(EMPTY_COPILOT_SESSION, input, stateOf(entry), NOW_MS, FIXED_DRAW);
  return step.session.messages
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');
}

describe('the catalog itself', () => {
  it('covers every category, with a substantial list', () => {
    for (const category of VERIFIED_CATEGORIES) {
      const count = VERIFIED_PHRASES.filter((entry) => entry.category === category).length;
      expect(count, `${category} must not be empty`).toBeGreaterThan(0);
    }
    expect(VERIFIED_PHRASES.length).toBeGreaterThanOrEqual(80);
  });

  it('never lists one phrase with two meanings in the same situation', () => {
    const seen = new Map<string, string>();
    for (const entry of VERIFIED_PHRASES) {
      // Raw phrase, not exactKey: case and punctuation variants are distinct surfaces on purpose.
      const key = `${entry.scenario ?? 'base'}|${entry.after ?? ''}|${entry.phrase}`;
      expect(seen.get(key), `"${entry.phrase}" is listed twice`).toBeUndefined();
      seen.set(key, entry.category);
    }
  });

  it('every phrase parses to the command its category claims', () => {
    for (const entry of VERIFIED_PHRASES) {
      if (entry.category === 'Refusals and clarifications') {
        expect(entry.command, entry.phrase).toBeNull();
      } else if (entry.category === 'Confirmation answers') {
        expect(entry.after, entry.phrase).toBeDefined();
        expect(entry.sessionOutcome, entry.phrase).toBeDefined();
      } else {
        expect(entry.command, entry.phrase).not.toBeNull();
      }
    }
  });
});

describe('docs/starbot/VERIFIED_PHRASES.md', () => {
  const expected = renderVerifiedPhrases(VERIFIED_PHRASES);

  it('is generated from the catalog', () => {
    if (process.env.UPDATE_VERIFIED_PHRASES === '1') writeFileSync(DOC_PATH, expected);
    expect(existsSync(DOC_PATH), 'run with UPDATE_VERIFIED_PHRASES=1 to create it').toBe(true);
    expect(
      readFileSync(DOC_PATH, 'utf8').replace(/\r\n/g, '\n'),
      'docs/starbot/VERIFIED_PHRASES.md is stale: run UPDATE_VERIFIED_PHRASES=1 npx vitest run src/test/starbot/verifiedPhrases.test.ts'
    ).toBe(expected);
  });
});
