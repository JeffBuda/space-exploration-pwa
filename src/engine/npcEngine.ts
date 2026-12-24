/**
 * Pure turn-based NPC engine backbone (docs/pybot/PLAN.md §3.1).
 *
 * Guarantees canonical turn order (`seqId` ascending, tie-break by `id`),
 * spawn/despawn-isolated per-entity deterministic RNG (`${seed}:${entityId}:turn:${turnIndex}`),
 * and isolated fault handling so a faulted entity never perturbs peers.
 *
 * Zero DOM, clock, or `Math.random()`; copy-on-write immutable (zero `let`,
 * zero mutation, zero classes, zero `this`).
 */
import { createScopedRng, type SeededRng } from './codexNaming';
import type { NpcEntity, NpcStatus } from './npc.types';

/** Entity statuses eligible to receive a scheduled turn on the queue. */
const TURN_ELIGIBLE_STATUSES: ReadonlySet<NpcStatus> = new Set(['active', 'traveling']);

/** Minimal entity projection required by canonical turn-queue scheduling. */
export type TurnQueueEntity = Pick<NpcEntity, 'id' | 'seqId' | 'status'>;

/** True when an entity should receive a turn on this tick (faulted/destroyed/at_port skip). */
export function isNpcTurnEligible(entity: Pick<NpcEntity, 'status'>): boolean {
  return TURN_ELIGIBLE_STATUSES.has(entity.status);
}

/** Pure comparator: ascending monotonic `seqId`, breaking exact ties lexicographically by `id`. */
export function compareNpcTurnOrder(
  a: Pick<NpcEntity, 'id' | 'seqId'>,
  b: Pick<NpcEntity, 'id' | 'seqId'>
): number {
  if (a.seqId !== b.seqId) return a.seqId - b.seqId;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Stable immutable ascending sort via insertion fold (no in-place `Array.prototype.sort`). */
function sortImmutable<T>(items: readonly T[], compare: (a: T, b: T) => number): readonly T[] {
  return items.reduce<readonly T[]>((sorted, item) => {
    const pos = sorted.findIndex((existing) => compare(item, existing) < 0);
    const index = pos === -1 ? sorted.length : pos;
    return [...sorted.slice(0, index), item, ...sorted.slice(index)];
  }, []);
}

/**
 * Build the deterministic turn queue for a tick: filters to eligible active/traveling
 * entities and sorts by `seqId` ascending (tie-break by `id`). Every eligible entity
 * receives one guaranteed turn with zero silent skipping.
 */
export function buildTurnQueue<T extends TurnQueueEntity>(entities: readonly T[]): readonly T[] {
  return sortImmutable(entities.filter(isNpcTurnEligible), compareNpcTurnOrder);
}

/**
 * Deterministic per-entity turn RNG scoped to `${seed}:${entityId}:turn:${turnIndex}`
 * so spawning or despawning other entities never perturbs this entity's stream.
 */
export function createEntityTurnRng(seed: string, entityId: string, turnIndex: number): SeededRng {
  return createScopedRng(entityTurnRngScope(seed, entityId, turnIndex));
}

/** The scope string behind an entity's per-turn random stream; a script runner seeds its own generator from it. */
export function entityTurnRngScope(seed: string, entityId: string, turnIndex: number): string {
  return `${seed}:${entityId}:turn:${turnIndex}`;
}

/** Immutably increment an entity's turn counter by 1. */
export function advanceEntityTurnIndex<T extends Pick<NpcEntity, 'turnIndex'>>(entity: T): T {
  return { ...entity, turnIndex: entity.turnIndex + 1 };
}

/** Transition only this entity to `'faulted'` (isolated from all peers). */
export function markNpcFaulted<T extends Pick<NpcEntity, 'status'>>(entity: T): T {
  return entity.status === 'faulted' ? entity : { ...entity, status: 'faulted' };
}

/**
 * Pure deterministic fold over `buildTurnQueue(queue)`, invoking `stepOne` once for
 * every eligible entity in canonical turn order.
 */
export function stepTurnQueue<T extends TurnQueueEntity, R = T>(
  queue: readonly T[],
  stepOne: (entity: T, queueIndex: number) => R
): readonly R[] {
  return buildTurnQueue(queue).reduce<readonly R[]>(
    (acc, entity, index) => [...acc, stepOne(entity, index)],
    []
  );
}

/**
 * Pure deterministic state fold over `buildTurnQueue(queue)`, threading an accumulator
 * (such as `GameState`) through each eligible entity in canonical turn order.
 */
export function foldTurnQueue<T extends TurnQueueEntity, Acc>(
  queue: readonly T[],
  initial: Acc,
  stepOne: (acc: Acc, entity: T, queueIndex: number) => Acc
): Acc {
  return buildTurnQueue(queue).reduce((acc, entity, index) => stepOne(acc, entity, index), initial);
}
