import { describe, expect, it } from 'vitest';
import { queryNames } from '@/pybot/queries/spec';
import { DEFERRED_VERBS, VERB_SPECS } from '@/pybot/verbs/table';
import {
  COMMAND_REFERENCE,
  GLOBAL_REFERENCE,
  HELPER_REFERENCE,
  LIMIT_REFERENCE,
  QUERY_REFERENCE,
} from './referenceData';

describe('referenceData', () => {
  it('includes every active and deferred verb from VERB_SPECS and DEFERRED_VERBS', () => {
    const names = new Set(COMMAND_REFERENCE.map((entry) => entry.name));
    for (const spec of VERB_SPECS) {
      expect(names.has(spec.name)).toBe(true);
    }
    for (const deferred of DEFERRED_VERBS) {
      expect(names.has(deferred)).toBe(true);
      expect(COMMAND_REFERENCE.find((entry) => entry.name === deferred)?.deferred).toBe(true);
    }
  });

  it('includes every native query from QUERY_SPECS with its cost', () => {
    const names = new Set(QUERY_REFERENCE.map((entry) => entry.name));
    for (const name of queryNames()) {
      expect(names.has(name)).toBe(true);
    }
    expect(QUERY_REFERENCE.every((entry) => entry.cost > 0)).toBe(true);
  });

  it('lists all expected host globals and helper library functions', () => {
    const globalNames = GLOBAL_REFERENCE.map((entry) => entry.name);
    expect(globalNames).toEqual([
      'ship',
      'system',
      'universe',
      'market',
      'contracts',
      'loans',
      'probes',
      'codex',
      'minigame',
      'clock',
      'legal',
      'memory',
    ]);
    const helperNames = HELPER_REFERENCE.map((entry) => entry.name);
    expect(helperNames).toEqual([
      'sort_by',
      'max_by',
      'min_by',
      'minigame_step',
      'survey_step',
      'mine_step',
      'trade_step',
      'travel_step',
    ]);
  });

  it('exposes PyBot runtime limits derived from PYBOT_LIMITS', () => {
    expect(LIMIT_REFERENCE.length).toBeGreaterThanOrEqual(8);
    expect(LIMIT_REFERENCE.some((item) => item.label === 'Instructions per run')).toBe(true);
    expect(LIMIT_REFERENCE.some((item) => item.label === 'Memory limit')).toBe(true);
  });
});
