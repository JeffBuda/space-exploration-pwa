import { describe, expect, it } from 'vitest';
import type { StarNode } from '@/engine/mapTypes';
import { probeMarkerLabelLines } from './probeMarkerLabel';
import type { ProbeMarkerView } from './probeView';

const node = (id: string, name: string): StarNode => ({
  id,
  name,
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  bodyCount: 0,
});

const NODES = { vega: node('vega', 'Vega') };

const marker = (overrides: Partial<ProbeMarkerView> = {}): ProbeMarkerView => ({
  id: 'p1',
  name: 'Aldrin-1',
  tierId: 'recon_mk1',
  faulted: false,
  fromNodeId: 'sol',
  toNodeId: 'vega',
  progressRatio: 0.5,
  remainingLY: 7.5,
  etaSeconds: 130,
  systemsCount: 2,
  bodiesCount: 1,
  elementsCount: 0,
  ...overrides,
});

describe('probeMarkerLabelLines', () => {
  it('names only the probe in the sector overview', () => {
    expect(probeMarkerLabelLines(marker(), 'sector', NODES)).toEqual(['Aldrin-1']);
  });

  it('adds the range left at navigation zoom', () => {
    expect(probeMarkerLabelLines(marker(), 'nav', NODES)).toEqual(['Aldrin-1', '7.5 LY']);
  });

  it('adds the next stop, its ETA and the findings at system and deep zoom', () => {
    const expected = ['Aldrin-1', '7.5 LY', '→ Vega 2m 10s', '2 systems · 1 body · 0 elements'];
    expect(probeMarkerLabelLines(marker(), 'system', NODES)).toEqual(expected);
    expect(probeMarkerLabelLines(marker(), 'deep', NODES)).toEqual(expected);
  });

  it('says a faulted probe is faulted instead of giving an ETA', () => {
    expect(probeMarkerLabelLines(marker({ faulted: true }), 'system', NODES)[2]).toBe('Faulted');
  });

  it('does not name a next stop the map does not show', () => {
    expect(probeMarkerLabelLines(marker({ toNodeId: 'hidden' }), 'system', NODES)[2]).toBe(
      '→ uncharted space 2m 10s'
    );
  });
});
