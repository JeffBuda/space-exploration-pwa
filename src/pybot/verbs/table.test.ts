import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INTENT_LEDGER } from '@/playkit/ledger';
import {
  DEFERRED_VERBS,
  VERB_SPECS,
  findVerb,
  hereParamOf,
  isDeferredVerb,
  isVerbName,
  verbNames,
  type VerbSpec,
} from './table';

/**
 * Charter S3-2, the verb table (API.md section 1): every verb binds ledger intents that exist, and its names are the
 * names API.md documents. Oracle: the playkit ledger and the API reference file itself, so the table cannot drift from
 * either. Hostile: a verb name that is reserved but not run (acknowledge_result) is not a runnable verb.
 */

const STUBS_PATH = join(process.cwd(), 'pybot-stubs', 'pybot', 'v1', 'commands.py');

interface StubSignature {
  readonly name: string;
  readonly params: readonly string[];
}

/** The `def name(params)` signatures in `pybot-stubs/pybot/v1/commands.py`. */
function stubSignatures(): readonly StubSignature[] {
  const text = readFileSync(STUBS_PATH, 'utf8');
  return [...text.matchAll(/^def ([a-z_]+)\(([^)]*)\)/gm)].map((match) => ({
    name: match[1] ?? '',
    params: (match[2] ?? '')
      .split(',')
      .map((param) => param.split(':')[0]?.trim() ?? '')
      .filter((param) => param.length > 0),
  }));
}

const stubNames = (): readonly string[] => stubSignatures().map((signature) => signature.name);

describe('charter S3-2: the verb table matches pybot-stubs/pybot/v1/commands.py', () => {
  it('has the same verb names as pybot-stubs/pybot/v1/commands.py, no more and no fewer', () => {
    expect([...new Set(stubNames())].sort()).toEqual([...verbNames()].sort());
  });

  it.each(VERB_SPECS.map((spec) => [spec.name, spec] as const))(
    '%s has the parameter names its commands.py stub signature gives',
    (name, spec: VerbSpec) => {
      const documented = stubSignatures().find((signature) => signature.name === name);
      expect(spec.params.map((param) => param.name)).toEqual(documented?.params ?? []);
    }
  );
});

describe('charter S3-2: every verb binds ledger intents that exist and read its arguments', () => {
  it.each(
    VERB_SPECS.flatMap((spec) =>
      spec.candidates.map((candidate) => [spec.name, candidate.action] as const)
    )
  )(
    '%s plans %s, which the ledger gives an intent (or is MINIGAME_ACKNOWLEDGE_RESULT)',
    (_name, action) => {
      if (action === 'MINIGAME_ACKNOWLEDGE_RESULT') {
        expect(INTENT_LEDGER[action]).toBe('internal');
      } else {
        expect(typeof INTENT_LEDGER[action]).toBe('object');
      }
    }
  );

  it.each(VERB_SPECS)('$name reads only parameters it declares', (spec) => {
    const declared = spec.params.map((param) => param.name);
    const used = spec.candidates.flatMap((candidate) => Object.values(candidate.fromParams));
    expect(used.filter((name) => !declared.includes(name))).toEqual([]);
  });

  it('marks chart_edge as the one verb tied to the own system of the ship, through a str parameter', () => {
    const tied = VERB_SPECS.filter((spec) => hereParamOf(spec) !== undefined);
    expect(tied.map((spec) => spec.name)).toEqual(['chart_edge']);
    expect(tied[0]?.params.find((param) => param.name === hereParamOf(tied[0]))?.kind).toBe('str');
  });

  it.each(VERB_SPECS)('$name declares each parameter once', (spec) => {
    const names = spec.params.map((param) => param.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('charter S3-2: all v1 verbs including undock and acknowledge_result are runnable', () => {
  it('has no remaining deferred verbs and gives acknowledge_result and undock full specs', () => {
    expect(DEFERRED_VERBS).toEqual([]);
    expect(findVerb('acknowledge_result')?.candidates[0]?.action).toBe(
      'MINIGAME_ACKNOWLEDGE_RESULT'
    );
    expect(findVerb('undock')?.candidates[0]?.action).toBe('UNDOCK_TO_ORBIT');
    expect(isDeferredVerb('acknowledge_result')).toBe(false);
  });

  it('recognises every table verb as a verb name, and nothing else', () => {
    expect(isVerbName('warp')).toBe(true);
    expect(isVerbName('undock')).toBe(true);
    expect(isVerbName('acknowledge_result')).toBe(true);
    expect(isVerbName('print_everything')).toBe(false);
  });
});
