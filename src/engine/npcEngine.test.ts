/**
 * Turn-based NPC backbone unit & property (fast-check) tests.
 * Verifies canonical `seqId` ordering, lexicographic `id` tie-breaking,
 * spawn/despawn RNG isolation, fault isolation, and copy-on-write immutability.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import type { NpcEntity, NpcStatus } from './npc.types';
import {
  advanceEntityTurnIndex,
  buildTurnQueue,
  compareNpcTurnOrder,
  createEntityTurnRng,
  foldTurnQueue,
  isNpcTurnEligible,
  markNpcFaulted,
  stepTurnQueue,
} from './npcEngine';

function entity(overrides: Partial<NpcEntity> = {}): NpcEntity {
  return deepFreeze({
    id: 'npc-1',
    seqId: 1,
    kind: 'probe',
    faction: 'player',
    owner: 'player',
    status: 'active',
    anchor: { kind: 'system', nodeId: 'sol' },
    budget: { remainingRangeLY: 40, maxRangeLY: 40, secondsPerLY: 20, ttlSeconds: null },
    cargo: {},
    rngState: { words: [], index: 0 },
    turnIndex: 0,
    ...overrides,
  });
}

describe('buildTurnQueue & canonical turn order', () => {
  it('filters to active/traveling entities and sorts by seqId ascending then id', () => {
    const list: readonly NpcEntity[] = deepFreeze([
      entity({ id: 'b', seqId: 2, status: 'traveling' }),
      entity({ id: 'dead', seqId: 0, status: 'destroyed' }),
      entity({ id: 'fault', seqId: 1, status: 'faulted' }),
      entity({ id: 'docked', seqId: 1, status: 'at_port' }),
      entity({ id: 'a2', seqId: 2, status: 'active' }),
      entity({ id: 'first', seqId: 1, status: 'active' }),
    ]);

    const queue = buildTurnQueue(list);
    expect(queue.map((e) => e.id)).toEqual(['first', 'a2', 'b']);
  });

  it('guarantees every eligible entity gets one turn independent of input permutation (property)', () => {
    const statusArb = fc.constantFrom<NpcStatus>(
      'active',
      'traveling',
      'faulted',
      'destroyed',
      'at_port'
    );
    const entityArb = fc.record({
      id: fc.string({ minLength: 1, maxLength: 8 }),
      seqId: fc.integer({ min: 1, max: 50 }),
      status: statusArb,
    });

    fc.assert(
      fc.property(fc.array(entityArb, { maxLength: 20 }), (items) => {
        const reversed = [...items].reverse();
        const q1 = buildTurnQueue(items);
        const q2 = buildTurnQueue(reversed);

        // Exact same canonical order regardless of input array order
        expect(q1.map((e) => `${e.seqId}:${e.id}`)).toEqual(q2.map((e) => `${e.seqId}:${e.id}`));

        // Zero silent skipping: count equals exact eligible count
        const eligibleCount = items.filter(isNpcTurnEligible).length;
        expect(q1).toHaveLength(eligibleCount);

        // Strictly monotonic non-decreasing under compareNpcTurnOrder
        for (let i = 1; i < q1.length; i += 1) {
          expect(compareNpcTurnOrder(q1[i - 1], q1[i])).toBeLessThanOrEqual(0);
        }
      })
    );
  });
});

describe('createEntityTurnRng (spawn/despawn isolation)', () => {
  it('produces identical draws for (seed, entityId, turnIndex) regardless of peers', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 12 }),
        fc.string({ minLength: 1, maxLength: 10 }),
        fc.nat(500),
        (seed, entityId, turnIndex) => {
          const draw = (rng: () => number) => [rng(), rng(), rng()];
          // Simulate drawing in isolation vs alongside arbitrary spawned/despawned peers
          const alone = draw(createEntityTurnRng(seed, entityId, turnIndex));
          void createEntityTurnRng(seed, 'spawned-peer-x', turnIndex)();
          void createEntityTurnRng(seed, 'despawned-peer-y', turnIndex + 1)();
          const withPeers = draw(createEntityTurnRng(seed, entityId, turnIndex));
          expect(withPeers).toEqual(alone);
        }
      )
    );
  });

  it('produces distinct streams across turn indices and entity ids', () => {
    const a0 = createEntityTurnRng('seed-1', 'probe-1', 0)();
    const a1 = createEntityTurnRng('seed-1', 'probe-1', 1)();
    const b0 = createEntityTurnRng('seed-1', 'probe-2', 0)();
    expect(a0).not.toBe(a1);
    expect(a0).not.toBe(b0);
  });
});

describe('advanceEntityTurnIndex, markNpcFaulted & queue folds', () => {
  it('immutably advances turnIndex without mutating frozen input', () => {
    const orig = entity({ turnIndex: 4 });
    const next = advanceEntityTurnIndex(orig);
    expect(next.turnIndex).toBe(5);
    expect(orig.turnIndex).toBe(4);
  });

  it('faults only the targeted entity and excludes it from subsequent turn queues', () => {
    const p1 = entity({ id: 'p1', seqId: 1, status: 'active' });
    const p2 = entity({ id: 'p2', seqId: 2, status: 'traveling' });
    const faultedP1 = markNpcFaulted(p1);
    expect(faultedP1.status).toBe('faulted');
    expect(p1.status).toBe('active');
    expect(markNpcFaulted(faultedP1)).toBe(faultedP1);

    const queue = buildTurnQueue([faultedP1, p2]);
    expect(queue.map((e) => e.id)).toEqual(['p2']);
  });

  it('stepTurnQueue and foldTurnQueue visit every eligible entity in canonical order', () => {
    const entities = deepFreeze([
      entity({ id: 'p3', seqId: 3, status: 'active', turnIndex: 0 }),
      entity({ id: 'p2', seqId: 2, status: 'faulted', turnIndex: 0 }),
      entity({ id: 'p1', seqId: 1, status: 'traveling', turnIndex: 2 }),
    ]);

    const stepped = stepTurnQueue(entities, (e) => advanceEntityTurnIndex(e));
    expect(stepped.map((e) => [e.id, e.turnIndex])).toEqual([
      ['p1', 3],
      ['p3', 1],
    ]);

    const order = foldTurnQueue(entities, [] as readonly string[], (acc, e) => [...acc, e.id]);
    expect(order).toEqual(['p1', 'p3']);
  });
});
