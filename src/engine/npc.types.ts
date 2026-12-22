/**
 * Generalized turn-based NPC entity envelope (docs/pybot/PLAN.md §3.1).
 *
 * Leaf type module: imports only other engine type modules so `npcEngine.ts`,
 * `probe.types.ts`, and future Phase 2+ entities (pirates, missiles, neutral ships)
 * share one uniform, deterministic, copy-on-write contract.
 */
import type { PyBotRngState } from './pybot.types';

export type NpcKind = 'probe' | 'pirate' | 'missile' | 'neutral';

export type NpcOwner = 'player' | 'npc' | 'hostile';

export type NpcStatus = 'at_port' | 'active' | 'traveling' | 'faulted' | 'destroyed';

export type NpcAnchor =
  | { readonly kind: 'system'; readonly nodeId: string }
  | {
      readonly kind: 'edge';
      readonly edgeId: string;
      readonly fromNodeId: string;
      readonly toNodeId: string;
      readonly distanceLY: number;
      readonly remainingSeconds: number;
    };

export interface NpcBudget {
  readonly remainingRangeLY: number;
  readonly maxRangeLY: number;
  readonly secondsPerLY: number;
  readonly ttlSeconds: number | null;
}

export interface NpcEntity {
  readonly id: string;
  readonly seqId: number;
  readonly kind: NpcKind;
  readonly faction: string;
  readonly owner: NpcOwner;
  readonly status: NpcStatus;
  readonly anchor: NpcAnchor;
  readonly budget: NpcBudget;
  readonly cargo: Readonly<Record<string, number>>;
  readonly rngState: PyBotRngState;
  readonly turnIndex: number;
}
