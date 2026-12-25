import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { MAP_READOUT_MAX_ELEMENTS } from '@/lib/mapDetail';
import { ELEMENTS } from '@/lib/elements';
import { jobBoard } from '@/test/gameFixtures';
import { marketAt } from '@/engine/portMarkets';
import { buildStarMapDetail, contractEdgeIds, elementKnowledge } from './mapDetailView';

const known = (overrides: Partial<GameState> = {}): GameState => ({ ...jobBoard, ...overrides });
const atomicOf = (symbol: string) => ELEMENTS.find((e) => e.symbol === symbol)?.atomicNumber ?? -1;

describe('elementKnowledge', () => {
  it('ranks held above discovered above never seen', () => {
    const state = known({ cargo: { Fe: 3, Au: 0 }, discoveredElementIds: [atomicOf('Au')] });
    expect(elementKnowledge('Fe', state)).toBe('held');
    expect(elementKnowledge('Au', state)).toBe('discovered');
    expect(elementKnowledge('Xe', state)).toBe('undiscovered');
  });

  it('treats a held element as held even when undiscovered', () => {
    expect(elementKnowledge('Fe', known({ cargo: { Fe: 1 }, discoveredElementIds: [] }))).toBe(
      'held'
    );
  });
});

describe('buildStarMapDetail', () => {
  it('is deterministic from the seed and reuses its last result while inputs are unchanged', () => {
    const first = buildStarMapDetail(known());
    expect(buildStarMapDetail(known())).toBe(first);
    expect(buildStarMapDetail(known({ elapsedSeconds: 99 }))).toBe(first);
    expect(first.backdrop).toEqual(buildStarMapDetail(known({ cargo: { Fe: 1 } })).backdrop);
  });

  it('scatters specks only over revealed systems, so a fresh galaxy has none', () => {
    const none = buildStarMapDetail(known({ revealedNodeIds: [] }));
    expect(none.backdrop.specks).toEqual([]);
    const ids = Object.keys(jobBoard.universeNodes);
    expect(
      buildStarMapDetail(known({ revealedNodeIds: ids })).backdrop.specks.length
    ).toBeGreaterThan(0);
  });

  it('draws the backdrop over the revealed systems only, reaching the ring that holds the farthest', () => {
    const ids = Object.keys(jobBoard.universeNodes);
    const farthest = (revealed: readonly string[]) =>
      Math.max(
        ...revealed.map((id) =>
          Math.hypot(jobBoard.universeNodes[id].x, jobBoard.universeNodes[id].y)
        )
      );
    const detail = buildStarMapDetail(known({ revealedNodeIds: ids }));
    expect(detail.backdrop.reachLY).toBeGreaterThanOrEqual(farthest(ids));
    const none = buildStarMapDetail(known({ revealedNodeIds: [] }));
    expect(none.backdrop.reachLY).toBe(5);
  });

  it('marks bodies with an active colony or a build, and refreshes as they change', () => {
    const [active, building, bare] = jobBoard.universeBodies.sol;
    const ids = Object.keys(jobBoard.universeNodes);
    const base = known({ scannedSystemIds: ['sol'], revealedNodeIds: ids });
    const settled = known({
      ...base,
      colonies: [
        { bodyId: active.id, profitSharePct: 6, establishedAtElapsedSeconds: 0, totalProfitCr: 0 },
      ],
      colonyEstablishments: [
        {
          bodyId: building.id,
          progressSeconds: 1800,
          establishedAtElapsedSeconds: 0,
        },
      ],
    });
    const marks = Object.fromEntries(
      buildStarMapDetail(settled).systems.sol.bodies.map((b) => [b.id, b.colony])
    );
    expect(marks[active.id]).toEqual({ state: 'active', pct: 6 });
    expect(marks[building.id]).toEqual({ state: 'building', pct: 2 });
    expect(marks[bare.id]).toBeNull();
    const later = known({
      ...settled,
      colonyEstablishments: [
        {
          bodyId: building.id,
          progressSeconds: 4200,
          establishedAtElapsedSeconds: 0,
        },
      ],
    });
    const next = buildStarMapDetail(later).systems.sol.bodies.find((b) => b.id === building.id);
    expect(next?.colony).toEqual({ state: 'building', pct: 3 });
  });

  it('refreshes when a second build starts alongside the first', () => {
    const [first, second] = jobBoard.universeBodies.sol;
    const ids = Object.keys(jobBoard.universeNodes);
    const one = known({
      scannedSystemIds: ['sol'],
      revealedNodeIds: ids,
      colonyEstablishments: [
        { bodyId: first.id, progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    });
    const marksOf = (state: ReturnType<typeof known>) =>
      Object.fromEntries(
        buildStarMapDetail(state).systems.sol.bodies.map((b) => [b.id, b.colony?.state ?? null])
      );
    expect(marksOf(one)[second.id]).toBeNull();
    const two = known({
      ...one,
      colonyEstablishments: [
        ...one.colonyEstablishments,
        { bodyId: second.id, progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    });
    expect(marksOf(two)).toMatchObject({ [first.id]: 'building', [second.id]: 'building' });
  });

  it('expands only revealed systems that have been scanned', () => {
    const ids = Object.keys(jobBoard.universeNodes);
    const scanned = ids.slice(0, 2);
    const detail = buildStarMapDetail(known({ scannedSystemIds: scanned, revealedNodeIds: ids }));
    expect(Object.keys(detail.systems).sort()).toEqual([...scanned].sort());
    const hidden = buildStarMapDetail(known({ scannedSystemIds: scanned, revealedNodeIds: [] }));
    expect(Object.keys(hidden.systems)).toEqual([]);
  });

  it('reads body elements by cargo and codex state and flags unsafe only on scanned bodies', () => {
    const id = 'sol';
    const bodies = jobBoard.universeBodies[id];
    const target = bodies.find((b) => b.resourceHints.length > 0);
    if (!target) throw new Error('fixture Sol has nothing to mine');
    const symbol = target.resourceHints[0];
    const unscanned = buildStarMapDetail(known({ scannedBodyIds: [], cargo: { [symbol]: 2 } }));
    const body = unscanned.systems[id].bodies.find((b) => b.id === target.id);
    expect(body?.scanned).toBe(false);
    expect(body?.unsafe).toBe(false);
    expect(body?.elements.find((e) => e.symbol === symbol)?.knowledge).toBe('held');
    const scanned = buildStarMapDetail(known({ scannedBodyIds: [target.id] }));
    expect(scanned.systems[id].bodies.find((b) => b.id === target.id)?.scanned).toBe(true);
  });

  it('marks a system with nothing minable so the map can fade it', () => {
    const barren = Object.fromEntries(
      Object.entries(jobBoard.universeBodies).map(([id, bodies]) => [
        id,
        bodies.map((b) => ({ ...b, resourceHints: [], minableElements: [] })),
      ])
    );
    const detail = buildStarMapDetail(known({ universeBodies: barren }));
    expect(Object.values(detail.systems).every((s) => !s.hasMineable)).toBe(true);
    expect(Object.values(buildStarMapDetail(known()).systems).some((s) => s.hasMineable)).toBe(
      true
    );
  });

  it('lists a port only for spaceport systems, held first, capped with a hidden count', () => {
    const everything = ELEMENTS.map((e) => e.atomicNumber);
    const portId = Object.keys(jobBoard.portMarkets)[0];
    const listed = Object.keys(marketAt(jobBoard.portMarkets, portId).prices);
    expect(listed.length).toBeGreaterThan(MAP_READOUT_MAX_ELEMENTS);
    const heldSymbol = listed[listed.length - 1];
    const detail = buildStarMapDetail(
      known({ discoveredElementIds: everything, cargo: { [heldSymbol]: 5 } })
    );
    const ports = Object.values(detail.systems).filter((s) => s.port);
    expect(ports.length).toBeGreaterThan(0);
    for (const system of Object.values(detail.systems)) {
      expect(system.port !== null).toBe(jobBoard.universeNodes[system.systemId].hasSpaceport);
    }
    const port = Object.values(detail.systems).find((s) => s.systemId === portId)?.port;
    expect(port?.elements).toHaveLength(MAP_READOUT_MAX_ELEMENTS);
    expect(port?.elements[0]).toMatchObject({ symbol: heldSymbol, knowledge: 'held' });
    expect(port?.hiddenCount).toBe(listed.length - MAP_READOUT_MAX_ELEMENTS);
    expect(port?.elements.every((e) => e.bid > 0)).toBe(true);
  });

  it('never lists undiscovered elements at a port', () => {
    const detail = buildStarMapDetail(known({ discoveredElementIds: [], cargo: {} }));
    const port = Object.values(detail.systems).find((s) => s.port)?.port;
    expect(port).toEqual({ elements: [], hiddenCount: 0 });
  });
});

describe('contractEdgeIds', () => {
  const contract = (destinationSystemId: string) =>
    ({
      id: 'c1',
      destinationSystemId,
      originSystemId: 'sol',
    }) as GameState['activeContracts'][number];

  it('is empty with no active contract', () => {
    expect(contractEdgeIds(known({ activeContracts: [] }))).toEqual([]);
  });

  it('lists the lanes of the shortest known path to the destination', () => {
    const edge = jobBoard.universeEdges.find((e) => e.sourceId === 'sol');
    if (!edge) throw new Error('fixture Sol has no lane');
    const ids = contractEdgeIds(known({ activeContracts: [contract(edge.targetId)] }));
    expect(ids).toContain(edge.id);
  });

  it('adds nothing for a contract whose destination is where the ship already is', () => {
    expect(contractEdgeIds(known({ activeContracts: [contract('sol')] }))).toEqual([]);
  });

  it('dedupes lanes shared by several contracts', () => {
    const edge = jobBoard.universeEdges.find((e) => e.sourceId === 'sol');
    if (!edge) throw new Error('fixture Sol has no lane');
    const ids = contractEdgeIds(
      known({ activeContracts: [contract(edge.targetId), contract(edge.targetId)] })
    );
    expect(ids.filter((id) => id === edge.id)).toHaveLength(1);
  });
});
