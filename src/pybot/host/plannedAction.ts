import type { GameAction } from '@/engine/gameStateMachine.types';

/**
 * A type with every property, array and nested object read-only. The engine's types are mutable, and PyBot's core may
 * not take or return a mutable value (QUALITY.md), so the planner passes engine actions around in this shape. A value of
 * the engine's type is assignable to it.
 */
export type ReadonlyDeep<T> = T extends readonly (infer Item)[]
  ? readonly ReadonlyDeep<Item>[]
  : T extends object
    ? { readonly [K in keyof T]: ReadonlyDeep<T[K]> }
    : T;

export type PlannedAction = ReadonlyDeep<GameAction>;
