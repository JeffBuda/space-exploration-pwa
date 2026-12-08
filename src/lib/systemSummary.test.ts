import { describe, expect, it } from 'vitest';
import type { CelestialBody } from '@/engine/gameStateMachine.types';
import { summarizeSystem } from './systemSummary';

const body = (id: string, kind: CelestialBody['kind']): CelestialBody => ({
  id,
  systemId: 's',
  parentBodyId: null,
  kind,
  name: id,
  safety: 'Safe',
  resourceHints: [],
  minableElements: ['Fe'],
  landingDuration: 10,
});

describe('summarizeSystem', () => {
  it('counts planets and moons and lists minerals of scanned bodies only', () => {
    const s = summarizeSystem(
      'Sol',
      [body('p1', 'planet'), body('p2', 'planet'), body('m1', 'moon')],
      ['m1']
    );
    expect(s).toMatchObject({ name: 'Sol', planets: 2, moons: 1 });
    expect(s.minerals).toEqual(['Iron']);
  });

  it('has no minerals when nothing is scanned', () => {
    expect(summarizeSystem('X', [body('p', 'planet')], []).minerals).toEqual([]);
  });
});
