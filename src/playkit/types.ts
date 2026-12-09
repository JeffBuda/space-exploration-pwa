/** StarBot contracts shared by `src/playkit` and `src/starbot` (pure TypeScript). */

import type {
  ActiveContract,
  ActiveHop,
  ExpiredContractNotice,
  GameAction,
  GamePhase,
} from '@/engine/gameStateMachine.types';
import type { ActiveProbe, ProbeTierId, RetiredProbeNotice } from '@/engine/probe.types';

/** Risk class of an intent (INT-001): `read` runs at once; `spend` and `risky` confirm. */
export type RiskClass = 'read' | 'navigate' | 'spend' | 'risky';

/** Brand symbol for `SpokenText` (SPK-001, GRD-030): only the sanitizer forges values. */
export const spokenTextBrand = Symbol('SpokenText');

export interface SpokenText {
  readonly [spokenTextBrand]: true;
  readonly text: string;
}

export interface Intent {
  readonly name: string;
  readonly risk: RiskClass;
  /** Example phrases. Each must parse back to this intent (INT-002). */
  readonly examples: readonly string[];
  readonly speechTemplate: (args: Readonly<Record<string, string>>) => SpokenText;
  /** True when the intent is legal in the observed state. */
  legal(state: Observation): boolean;
  /** Engine actions the intent dispatches. Empty when blocked. */
  plan(state: Observation, args: Readonly<Record<string, unknown>>): readonly GameAction[];
}

/** A plain read model of the game state (playkit/observe in W6). Fog-safe. */
export interface Observation {
  readonly gamePhase: GamePhase;
  readonly credits: number;
  readonly currentEnergy: number;
  readonly maxEnergy: number;
  readonly currentLocationId: string;
  readonly lastSpaceportSystemId: string;
  readonly activeRoute: readonly string[];
  readonly activeHop: ActiveHop | null;
  readonly selectedBodyId: string | null;
  readonly scannedBodyIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly revealedNodeIds: readonly string[];
  readonly probes: Readonly<Record<ProbeTierId, number>>;
  readonly activeProbes: readonly ActiveProbe[];
  readonly cargo: Readonly<Record<string, number>>;
  readonly discoveredElementIds: readonly number[];
  readonly activeContracts: readonly ActiveContract[];
  readonly recentExpiredContracts: readonly ExpiredContractNotice[];
  readonly latestRetiredProbeNotice: RetiredProbeNotice | null;
  readonly elapsedSeconds: number;
  readonly miningElement: string | null;
  readonly descentRemainingSeconds: number;
  readonly scanRemainingSeconds: number;
}

export interface Choice {
  readonly id: string;
  readonly label: string;
  readonly intent: string;
  readonly args: Readonly<Record<string, unknown>>;
  /** State sequence the choice was built for; re-checked before it runs (DLG-010). */
  readonly stateSequence: number;
}

export type GlanceMode = 'off' | 'delta' | 'full';

export interface Glance {
  readonly mode: GlanceMode;
  readonly text: string;
}

export interface TurnFact {
  readonly kind: string;
  readonly text: string;
}

export interface Interrupt {
  readonly kind: string;
  readonly text: string;
}

export interface Turn {
  readonly narration: string;
  readonly glance: Glance;
  readonly choices: readonly Choice[];
  readonly interrupt: Interrupt | null;
  readonly facts: readonly TurnFact[];
}
