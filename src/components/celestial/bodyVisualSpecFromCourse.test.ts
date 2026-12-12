import { describe, expect, it } from 'vitest';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { bodyVisualSpecFromCourse } from './bodyVisualSpecFromCourse';

describe('bodyVisualSpecFromCourse', () => {
  it('lets the run course facts win over any key', () => {
    const spec = bodyVisualSpecFromCourse(
      { seed: 'seed-a', bodyId: 'kepler-b', kind: 'moon' },
      'whatever::KIND::else::9'
    );
    expect(spec).toEqual(getBodyVisualSpec('seed-a', { id: 'kepler-b', kind: 'moon' }));
  });

  it('parses a scan run key (seed::KIND::bodyId::attempt)', () => {
    const spec = bodyVisualSpecFromCourse(undefined, 'seed-a::SOME_KIND::kepler-b::3');
    expect(spec).toEqual(getBodyVisualSpec('seed-a', { id: 'kepler-b', kind: 'planet' }));
  });

  it('parses a key whose seed itself contains ::', () => {
    const spec = bodyVisualSpecFromCourse(undefined, 'deep::seed::SOME_KIND::kepler-b::3');
    expect(spec).toEqual(getBodyVisualSpec('deep::seed', { id: 'kepler-b', kind: 'planet' }));
  });

  it('parses a lander run key (bodyRef carries its kind after a pipe)', () => {
    const spec = bodyVisualSpecFromCourse(
      { kind: 'planet', safety: 'Safe' },
      'seed-a::SOME_KIND::kepler-b1|Safe|moon::2'
    );
    expect(spec).toEqual(getBodyVisualSpec('seed-a', { id: 'kepler-b1', kind: 'moon' }));
  });

  it('falls back to deriving from the key for sandbox runs', () => {
    const spec = bodyVisualSpecFromCourse(undefined, 'story::sandbox-run-1');
    expect(spec).toEqual(
      getBodyVisualSpec('story::sandbox-run-1', { id: 'story::sandbox-run-1', kind: 'planet' })
    );
  });
});
