import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import type { CelestialBody } from '@/engine/gameStateMachine.types';
import type { ActiveProbe, LostProbe } from '@/engine/probe.types';
import type { StarNode } from '@/engine/mapTypes';
import { deepFreeze } from '@/test/deepFreeze';
import { buildProbeDetail, buildProbeRows } from './probeFleetView';
import { probeLabel } from './probeView';

const node = (id: string, name: string): StarNode => ({
  id,
  name,
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  bodyCount: 1,
});

const body = (id: string, name: string): CelestialBody => ({
  id,
  systemId: 'vega',
  parentBodyId: null,
  kind: 'planet',
  name,
  minableElements: [],
});

const flying = (overrides: Partial<ActiveProbe> = {}): ActiveProbe => ({
  id: 'probe-2-recon_mk1-E',
  name: 'Amundsen-1',
  launchedAtSeconds: 120,
  seqId: 2,
  tierId: 'recon_mk1',
  direction: 'E',
  resolvedDirection: 'NE',
  status: 'traveling',
  originNodeId: 'sol',
  currentNodeId: 'vega',
  legToNodeId: 'rigel',
  legEdgeId: 'vega~rigel',
  legDistanceLY: 10,
  legRemainingSeconds: 130,
  remainingRangeLY: 24,
  maxRangeLY: 40,
  visitedNodeIds: ['sol', 'vega'],
  discoveredCount: 1,
  bodiesScannedCount: 1,
  elementsCatalogedCount: 2,
  findings: { bodyIds: ['vega:p0'], elementIds: [26, 29] },
  turnIndex: 1,
  scriptName: 'Recon Default',
  source: '',
  lastVerifiedSnapshot: '',
  memory: {},
  rng: { words: [], index: 0 },
  fault: null,
  logs: [
    { atSeconds: 120, level: 'info', message: 'Launched.' },
    { atSeconds: 600, level: 'info', message: 'Arrived at Vega.' },
  ],
  ...overrides,
});

const lost: LostProbe = {
  id: 'probe-1-recon_mk1-N',
  seqId: 1,
  name: 'Aldrin-1',
  tierId: 'recon_mk1',
  direction: 'N',
  resolvedDirection: 'N',
  reason: 'out_of_range',
  originNodeId: 'sol',
  lastSystemId: 'rigel',
  visitedNodeIds: ['sol', 'vega', 'rigel'],
  discoveredCount: 2,
  bodiesScannedCount: 3,
  elementsCatalogedCount: 4,
  findings: { bodyIds: ['vega:p0', 'rigel:p0'], elementIds: [26] },
  maxRangeLY: 40,
  remainingRangeLY: 8,
  launchedAtSeconds: 0,
  lostAtSeconds: 3700,
  logs: [{ atSeconds: 3700, level: 'warn', message: 'Lost contact at Rigel: out of range.' }],
};

function world(overrides: Partial<GameState> = {}): GameState {
  return deepFreeze({
    ...createInitialGameState('probe-fleet-view'),
    universeNodes: {
      sol: node('sol', 'Sol'),
      vega: node('vega', 'Vega'),
      rigel: node('rigel', 'Rigel'),
    },
    universeBodies: {
      vega: [body('vega:p0', 'Vega b')],
      rigel: [body('rigel:p0', 'Rigel a')],
    },
    revealedNodeIds: ['sol', 'vega', 'rigel'],
    activeProbes: [flying()],
    lostProbes: [lost],
    ...overrides,
  });
}

describe('probeLabel', () => {
  it('uses the explorer name, or a plain number for a probe launched before names', () => {
    expect(probeLabel({ name: 'Cook-1', seqId: 3 })).toBe('Cook-1');
    expect(probeLabel({ seqId: 3 })).toBe('Probe 3');
  });
});

describe('buildProbeRows', () => {
  it('describes a flying probe by its next stop and ETA, with what it found', () => {
    const [row] = buildProbeRows(world()).active;
    expect(row).toEqual({
      id: 'probe-2-recon_mk1-E',
      name: 'Amundsen-1',
      status: 'flying',
      statusLabel: 'In flight',
      progress: '→ Rigel in 2m 10s',
      counts: '1 system · 1 body · 2 elements',
    });
  });

  it('marks a faulted probe, whichever way the engine records the fault', () => {
    const byStatus = buildProbeRows(world({ activeProbes: [flying({ status: 'faulted' })] }));
    expect(byStatus.active[0]).toMatchObject({
      status: 'faulted',
      statusLabel: 'Faulted',
      progress: 'Faulted at Vega',
    });
    const byFault = buildProbeRows(
      world({
        activeProbes: [
          flying({
            fault: { kind: 'RuntimeError', message: 'x', line: 4, traceback: [] } as never,
          }),
        ],
      })
    );
    expect(byFault.active[0]?.status).toBe('faulted');
  });

  it('lists the newest launch first, and the most recent loss first', () => {
    const rows = buildProbeRows(
      world({
        activeProbes: [flying(), flying({ id: 'probe-5', seqId: 5, name: 'Cook-1' })],
        lostProbes: [lost, { ...lost, id: 'probe-3', seqId: 3, name: 'Anders-1' }],
      })
    );
    expect(rows.active.map((r) => r.name)).toEqual(['Cook-1', 'Amundsen-1']);
    expect(rows.lost.map((r) => r.name)).toEqual(['Anders-1', 'Aldrin-1']);
    expect(rows.lost[0]).toMatchObject({
      status: 'lost',
      statusLabel: 'Lost contact',
      progress: 'Lost at Rigel · out of range',
    });
  });

  it('names a probe from before names exist by its number, and copes with no history', () => {
    const { lostProbes, ...saved } = world({ activeProbes: [flying({ name: undefined })] });
    expect(lostProbes).toHaveLength(1);
    const rows = buildProbeRows(saved);
    expect(rows.active[0]?.name).toBe('Probe 2');
    expect(rows.lost).toEqual([]);
  });

  it('calls a next stop the player has not revealed uncharted space, never by name', () => {
    const rows = buildProbeRows(world({ revealedNodeIds: ['sol', 'vega'] }));
    expect(rows.active[0]?.progress).toBe('→ uncharted space in 2m 10s');
  });
});

describe('buildProbeDetail', () => {
  it('describes a flying probe: facts, findings by name, route and a newest-first log', () => {
    const detail = buildProbeDetail(world(), 'probe-2-recon_mk1-E');
    expect(detail?.name).toBe('Amundsen-1');
    expect(detail?.facts).toEqual([
      { label: 'Class', value: 'Recon Probe Mk I' },
      { label: 'Launched from', value: 'Sol · T+2m' },
      { label: 'Heading', value: 'E (flew NE)' },
      { label: 'Range left', value: '20.5 of 40 LY' },
      { label: 'Next stop', value: '→ Rigel in 2m 10s' },
    ]);
    expect(detail?.findings).toEqual({
      systems: ['Vega'],
      bodies: ['Vega b'],
      elements: ['Iron (Fe)', 'Copper (Cu)'],
    });
    expect(detail?.route).toEqual(['Sol', 'Vega']);
    expect(detail?.logs.map((l) => l.message)).toEqual(['Arrived at Vega.', 'Launched.']);
    expect(detail?.logs[0]?.time).toBe('T+10m');
    expect(detail?.jumpLabel).toBe('Show on star map');
  });

  it('describes a lost probe with its reason and last system', () => {
    const detail = buildProbeDetail(world(), 'probe-1-recon_mk1-N');
    expect(detail).toMatchObject({
      name: 'Aldrin-1',
      status: 'lost',
      statusLabel: 'Lost contact',
      route: ['Sol', 'Vega', 'Rigel'],
      jumpLabel: 'Show last system on star map',
    });
    expect(detail?.facts.at(-1)).toEqual({
      label: 'Lost contact',
      value: 'Rigel · out of range · T+1h 1m',
    });
    expect(detail?.facts).toContainEqual({ label: 'Range left', value: '8 of 40 LY' });
    expect(detail?.findings?.bodies).toEqual(['Vega b', 'Rigel a']);
  });

  it('reports a fault instead of a next stop', () => {
    const detail = buildProbeDetail(
      world({
        activeProbes: [
          flying({ status: 'faulted', fault: { kind: 'RuntimeError', line: 4 } as never }),
        ],
      }),
      'probe-2-recon_mk1-E'
    );
    expect(detail?.facts.at(-1)).toEqual({ label: 'Fault', value: 'RuntimeError at line 4' });
  });

  it('gives no findings for a probe launched before they were recorded', () => {
    const detail = buildProbeDetail(
      world({ activeProbes: [flying({ findings: undefined, launchedAtSeconds: undefined })] }),
      'probe-2-recon_mk1-E'
    );
    expect(detail?.findings).toBeNull();
    expect(detail?.counts).toBe('1 system · 1 body · 2 elements');
    expect(detail?.facts[1]).toEqual({ label: 'Launched from', value: 'Sol' });
  });

  it('names an element or body it cannot resolve by its id', () => {
    const detail = buildProbeDetail(
      world({
        universeBodies: {},
        activeProbes: [flying({ findings: { bodyIds: ['gone:p9'], elementIds: [999] } })],
      }),
      'probe-2-recon_mk1-E'
    );
    expect(detail?.findings?.bodies).toEqual(['gone:p9']);
    expect(detail?.findings?.elements).toEqual(['Element 999']);
  });

  it('returns null for a probe that does not exist', () => {
    expect(buildProbeDetail(world(), 'nope')).toBeNull();
  });
});
