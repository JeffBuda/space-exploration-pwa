import type { GameAction } from '@/engine/gameStateMachine';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import type { MinigameKind, MinigameLog, RunSetup } from '@/engine/minigames/minigame.types';
import type { StarNode } from '@/engine/mapTypes';
import type { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';

/** The exact winning log of a minigame attempt, handed to the bot by whoever runs it (D-041). */
export interface MinigameOracles {
  readonly solve: (kind: MinigameKind, key: string, setup?: RunSetup) => MinigameLog | undefined;
}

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
