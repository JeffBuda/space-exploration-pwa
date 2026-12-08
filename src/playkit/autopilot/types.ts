import type { GameAction } from '@/engine/gameStateMachine';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import type { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';

export interface Decision {
  readonly action: GameAction;
  readonly reason: string;
}

export interface PathTable {
  readonly dist: ReadonlyMap<string, number>;
  readonly prev: ReadonlyMap<string, string>;
}

export interface KnownMap {
  readonly nodes: Readonly<Record<string, StarNode>>;
  readonly table: PathTable;
}

export interface TourStop {
  readonly id: string;
  readonly deadline: number;
}

export interface ContractPick {
  readonly listing: ContractListing;
  readonly energy: number;
}

export type LegMetrics = ReturnType<typeof getEdgeTravelMetrics>;
