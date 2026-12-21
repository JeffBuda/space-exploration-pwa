import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INTENT_LEDGER } from '@/playkit/ledger';
import {
  DEFERRED_VERBS,
  VERB_SPECS,
  findVerb,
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

const API_PATH = join(process.cwd(), 'docs', 'pybot', 'API.md');

/** Verbs API.md lists but the table leaves out on purpose: continue_endless is not exposed in v1 (PB-131). */
const NOT_EXPOSED = ['continue_endless'];

interface ApiSignature {
  readonly name: string;
  readonly params: readonly string[];
}

/** The `name(params)` signatures in API.md section 1, from the code spans in its first column. */
function apiSignatures(): readonly ApiSignature[] {
  const section = readFileSync(API_PATH, 'utf8').split('## 2. Telemetry')[0] ?? '';
  const rows = section.split('\n').filter((line) => line.startsWith('| `'));
  return rows.flatMap((row) =>
    [...(row.split('|')[1] ?? '').matchAll(/`([a-z_]+)\(([^)]*)\)`/g)].map((match) => ({
      name: match[1] ?? '',
      params: (match[2] ?? '')
        .split(',')
        .map((param) => param.trim())
        .filter((param) => param.length > 0),
    }))
  );
}

const apiNames = (): readonly string[] =>
  apiSignatures()
    .map((signature) => signature.name)
    .filter((name) => !NOT_EXPOSED.includes(name));

describe('charter S3-2: the verb table names the verbs API.md documents', () => {
  it('has the same verb names as API.md section 1, no more and no fewer', () => {
    expect([...new Set(apiNames())].sort()).toEqual([...verbNames()].sort());
  });

  it.each(VERB_SPECS.map((spec) => [spec.name, spec] as const))(
    '%s has the parameter names its API.md signature gives',
    (name, spec: VerbSpec) => {
      const documented = apiSignatures().find((signature) => signature.name === name);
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
