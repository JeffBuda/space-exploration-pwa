import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEFAULT_RECON_PROBE_SOURCE } from '../reference/defaultProbeScript';
import { seededRandom } from '../vm/random/mersenne';
import { runProbeScript, type ProbeHostContext } from './probeHost';

function baseContext(overrides: Partial<ProbeHostContext> = {}): ProbeHostContext {
  return {
    probeId: 'probe-1',
    tierId: 'recon_mk1',
    status: 'active',
    direction: 'N',
    resolvedDirection: 'NE',
    currentNodeId: 'alpha-centauri',
    currentSystemScanned: false,
    remainingRangeLY: 18.5,
    maxRangeLY: 25,
    visitedNodeIds: ['sol', 'alpha-centauri'],
    turnIndex: 1,
    currentSystemBodies: [
      {
        id: 'b-1',
        name: 'Alpha I',
        kind: 'rocky',
        scanned: false,
        safety: 'Dangerous',
        elements: ['Fe', 'Au'],
        elementsCataloged: false,
      },
      {
        id: 'b-2',
        name: 'Alpha II',
        kind: 'gas',
        scanned: true,
        safety: 'Safe',
        elements: ['He', 'Ne'],
        elementsCataloged: false,
      },
    ],
    outgoingEdges: [
      { edgeId: 'e-ne', toNodeId: 'sirius', bearing: 'NE', distanceLY: 6.2, revealed: true },
      { edgeId: 'e-s', toNodeId: 'hidden-sys', bearing: 'S', distanceLY: 9.0, revealed: false },
      { edgeId: 'e-w', toNodeId: 'far-sys', bearing: 'W', distanceLY: 40.0, revealed: false },
    ],
    ...overrides,
  };
}

describe('DEFAULT_RECON_PROBE_SOURCE end-to-end turn sequence', () => {
  it('scans unscanned system -> scans unscanned body -> catalogs elements -> hops toward resolved bearing', () => {
    const startState = { memory: {}, rng: seededRandom(7) };

    const turn1 = runProbeScript(
      baseContext({ currentSystemScanned: false }),
      DEFAULT_RECON_PROBE_SOURCE,
      startState
    );
    expect(turn1.ok).toBe(true);
    expect(turn1.command).toEqual({ kind: 'scan_system' });
    expect(turn1.logs.length).toBe(1);

    const turn2 = runProbeScript(
      baseContext({ currentSystemScanned: true }),
      DEFAULT_RECON_PROBE_SOURCE,
      startState
    );
    expect(turn2.ok).toBe(true);
    expect(turn2.command).toEqual({ kind: 'scan_body', bodyId: 'b-1' });

    const allScannedBodies = baseContext().currentSystemBodies.map((b) => ({
      ...b,
      scanned: true,
    }));
    const turn3 = runProbeScript(
      baseContext({ currentSystemScanned: true, currentSystemBodies: allScannedBodies }),
      DEFAULT_RECON_PROBE_SOURCE,
      startState
    );
    expect(turn3.ok).toBe(true);
    expect(turn3.command).toEqual({ kind: 'catalog_elements' });

    const allCatalogedBodies = allScannedBodies.map((b) => ({ ...b, elementsCataloged: true }));
    const turn4 = runProbeScript(
      baseContext({ currentSystemScanned: true, currentSystemBodies: allCatalogedBodies }),
      DEFAULT_RECON_PROBE_SOURCE,
      startState
    );
    expect(turn4.ok).toBe(true);
    expect(turn4.command).toEqual({ kind: 'next_hop_toward', bearing: 'NE' });

    const turn5 = runProbeScript(
      baseContext({
        currentSystemScanned: true,
        currentSystemBodies: allCatalogedBodies,
        remainingRangeLY: 0,
      }),
      DEFAULT_RECON_PROBE_SOURCE,
      startState
    );
    expect(turn5.ok).toBe(true);
    expect(turn5.command).toBeNull();
  });
});

describe('probeHost strict fog-of-war non-leakage', () => {
  const inspectScript = [
    'from pybot.telemetry import ping_status, remaining_range, visited_systems, current_node',
    'from pybot.sensors import known_bodies',
    'from pybot.nav import available_bearings, can_afford_hop',
    'from pybot.memory import set',
    '',
    'def main():',
    '    s = ping_status()',
    '    set("node", current_node())',
    '    set("range", remaining_range())',
    '    set("visited", visited_systems())',
    '    set("bearings", available_bearings())',
    '    set("can_ne", can_afford_hop("e-ne"))',
    '    set("can_hidden", can_afford_hop("e-s"))',
    '    set("can_far", can_afford_hop("e-w"))',
    '    bodies = []',
    '    for b in known_bodies():',
    '        bodies.append({"id": b.id, "scanned": b.scanned, "safety": b.safety, "elements": b.elements})',
    '    set("bodies", bodies)',
    '    set("tier", s.tier)',
    '    return None',
    '',
  ].join('\n');

  it('hides bodies and unrevealed edges when current system is unscanned', () => {
    const res = runProbeScript(baseContext({ currentSystemScanned: false }), inspectScript, {
      memory: {},
      rng: seededRandom(0),
    });
    expect(res.ok).toBe(true);
    expect(res.memory).toMatchObject({
      node: 'alpha-centauri',
      range: 18.5,
      visited: ['sol', 'alpha-centauri'],
      bearings: ['NE'],
      can_ne: true,
      can_hidden: false,
      can_far: false,
      bodies: [],
      tier: 'recon_mk1',
    });
  });

  it('strips safety and elements from unscanned bodies even when caller supplies them', () => {
    const res = runProbeScript(baseContext({ currentSystemScanned: true }), inspectScript, {
      memory: {},
      rng: seededRandom(0),
    });
    expect(res.ok).toBe(true);
    expect(res.memory).toMatchObject({
      bearings: ['NE', 'S', 'W'],
      can_ne: true,
      can_hidden: true,
      can_far: false,
      bodies: [
        { id: 'b-1', scanned: false, safety: null, elements: [] },
        { id: 'b-2', scanned: true, safety: 'Safe', elements: ['He', 'Ne'] },
      ],
    });
  });

  it('never leaks hidden edge distances or unscanned body safety/elements under arbitrary scrambling (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('Safe', 'Hazardous', 'Lethal'),
        fc.array(fc.constantFrom('Fe', 'Au', 'U', 'Og'), { minLength: 0, maxLength: 4 }),
        fc.double({ min: 0.1, max: 50, noNaN: true }),
        (secretSafety, secretElements, hiddenDist) => {
          const baseline = runProbeScript(
            baseContext({ currentSystemScanned: false }),
            inspectScript,
            { memory: {}, rng: seededRandom(3) }
          );
          const scrambled = runProbeScript(
            baseContext({
              currentSystemScanned: false,
              currentSystemBodies: [
                {
                  id: 'b-1',
                  name: 'Alpha I',
                  kind: 'rocky',
                  scanned: false,
                  safety: secretSafety,
                  elements: secretElements,
                  elementsCataloged: true,
                },
              ],
              outgoingEdges: [
                {
                  edgeId: 'e-ne',
                  toNodeId: 'sirius',
                  bearing: 'NE',
                  distanceLY: 6.2,
                  revealed: true,
                },
                {
                  edgeId: 'e-s',
                  toNodeId: 'secret',
                  bearing: 'S',
                  distanceLY: hiddenDist,
                  revealed: false,
                },
              ],
            }),
            inspectScript,
            { memory: {}, rng: seededRandom(3) }
          );
          expect(scrambled.memory).toEqual(baseline.memory);
        }
      ),
      { numRuns: 30 }
    );
  });
});

describe('probeHost safety boundaries', () => {
  it('rejects ship commands like warp() at compile time and leaves memory/rng untouched', () => {
    const source = [
      'from pybot.commands import warp',
      'from pybot.memory import set',
      'import random',
      'def main():',
      '    set("dirty", random.randint(1, 100))',
      '    return warp()',
      '',
    ].join('\n');
    const start = { memory: { keep: 1 }, rng: seededRandom(9) };
    const res = runProbeScript(baseContext(), source, start);
    expect(res.ok).toBe(false);
    expect(res.command).toBeNull();
    expect(res.fault?.kind).toBe('SyntaxError');
    expect(res.fault?.message).toContain('Ship AutoPylot');
    expect(res.memory).toEqual(start.memory);
    expect(res.rng).toEqual(start.rng);
  });

  it('enforces PROBE_VM_LIMITS (2,000 instructions) and reports clean SyntaxError on failed Check', () => {
    const badImport = 'from pybot import *\ndef main():\n    return None\n';
    const checkFail = runProbeScript(baseContext(), badImport, {
      memory: {},
      rng: seededRandom(0),
    });
    expect(checkFail.ok).toBe(false);
    expect(checkFail.fault?.kind).toBe('SyntaxError');

    const overBudget = [
      'def main():',
      '    n = 0',
      '    for i in range(1500):',
      '        n = n + i',
      '    return None',
      '',
    ].join('\n');
    const budgetFail = runProbeScript(baseContext(), overBudget, {
      memory: {},
      rng: seededRandom(0),
    });
    expect(budgetFail.ok).toBe(false);
    expect(budgetFail.fault?.kind).toBe('BudgetExceeded');
  });
});
