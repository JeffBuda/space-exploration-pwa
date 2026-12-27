/** StarBot contracts shared by `src/playkit` and `src/starbot` (pure TypeScript). */

import type {
  ActiveContract,
  ActiveHop,
  ContractListing,
  ExpiredContractNotice,
  GameAction,
  GamePhase,
} from '@/engine/gameStateMachine.types';
import type { ActiveProbe, ProbeTierId, RetiredProbeNotice } from '@/engine/probe.types';

/** Risk class of an intent (INT-001): `read` runs at once; `spend` and `risky` confirm. */
export type RiskClass = 'read' | 'navigate' | 'spend' | 'risky';

/** Speech-safe text (SPK-001). The private member makes it nominal: only `speak()` makes one. */
export abstract class SpokenText {
  declare private readonly brand: true;
  abstract readonly text: string;
}

export interface Intent {
  readonly name: string;
  readonly risk: RiskClass;
  /** Example phrases. Each must parse back to this intent (INT-002). */
  readonly examples: readonly string[];
  readonly speechTemplate: (args: Readonly<Record<string, unknown>>) => SpokenText;
  /** True when the intent is legal in the observed state. */
  legal(state: Observation): boolean;
  /** Engine actions the intent dispatches. Empty when blocked. */
  plan(state: Observation, args: Readonly<Record<string, unknown>>): readonly GameAction[];
}

/** Reserved global command (D-025): a read that plans no engine action. */
export interface MetaIntent extends Pick<Intent, 'name' | 'examples' | 'speechTemplate'> {
  readonly risk: 'read';
}

export type LedgerEntry = Intent | 'internal' | 'missing';

export interface FirstLeg {
  readonly toNodeId: string;
  readonly energyCost: number;
  readonly durationSeconds: number;
}

/** A body of the current system. Minables show after a scan; `resourceHints` and `safety` are PyBot stubs. */
export interface ObservedBody {
  readonly id: string;
  readonly name: string;
  readonly kind: 'planet' | 'moon';
  readonly scanned: boolean;
  readonly resourceHints: readonly string[];
  readonly safety: 'Safe' | 'Unsafe' | null;
  readonly minableElements: readonly string[];
}

export interface ObservedPrice {
  readonly symbol: string;
  readonly atomicNumber: number;
  readonly bid: number;
  readonly ask: number;
}

export interface ObservedFinances {
  readonly maintenanceDue: number;
  readonly loanPaymentDue: number;
  readonly bankruptcyLimit: number;
}

export interface ObservedSystemSummary {
  readonly id: string;
  readonly name: string;
  readonly hasSpaceport: boolean;
  readonly scanned: boolean;
  readonly bodyCount: number;
  readonly scannedBodyCount: number;
  readonly planetCount: number;
  readonly scannedPlanetCount: number;
  readonly resourceHints: readonly string[];
}

export interface ObservedLoan {
  readonly id: string;
  readonly offerId: string;
  readonly systemId: string;
  readonly principalCredits: number;
  readonly interestRate: number;
  readonly termHours: number;
  readonly totalOwedCredits: number;
  readonly remainingPrincipalCredits: number;
  readonly hoursBilled: number;
  readonly pendingLoanCredits: number;
}

/** A plain read model of the game state, built by `observe`. It holds no unrevealed data (fog of war). */
export interface Observation {
  readonly gamePhase: GamePhase;
  readonly credits: number;
  readonly currentEnergy: number;
  readonly maxEnergy: number;
  readonly currentLocationId: string;
  readonly lastSpaceportSystemId: string;
  readonly activeRoute: readonly string[];
  readonly savedCourse: readonly string[];
  readonly activeHop: ActiveHop | null;
  readonly selectedBodyId: string | null;
  readonly scannedBodyIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly revealedNodeIds: readonly string[];
  readonly knownPirateEdgeIds: readonly string[];
  readonly revealedSystems: readonly ObservedSystemSummary[];
  readonly probes: Readonly<Record<ProbeTierId, number>>;
  readonly activeProbes: readonly ActiveProbe[];
  readonly cargo: Readonly<Record<string, number>>;
  readonly discoveredElementIds: readonly number[];
  readonly activeContracts: readonly ActiveContract[];
  readonly recentExpiredContracts: readonly ExpiredContractNotice[];
  readonly latestRetiredProbeNotice: RetiredProbeNotice | null;
  readonly pendingDiscovery: boolean;
  readonly elapsedSeconds: number;
  readonly miningElement: string | null;
  readonly endlessMode: boolean;
  /** Kind of the minigame the reducer would accept input for now, else null. */
  readonly activeMinigame: string | null;
  /** True when a settled minigame result is waiting for acknowledgement. */
  readonly minigameResultPending: boolean;
  /** Current minigame attempt counter (1-based), or null when no minigame is active. */
  readonly minigameAttempt: number | null;
  readonly systemHasSpaceport: boolean;
  /** Spaceport flag of the hop target, or of this system when no hop is running. */
  readonly destinationHasSpaceport: boolean;
  readonly firstLeg: FirstLeg | null;
  readonly bodies: readonly ObservedBody[];
  /** Port quotes; empty unless the ship is in the market. */
  readonly market: readonly ObservedPrice[];
  /** Job board listings; empty unless the ship is at the job board. */
  readonly contractOffers: readonly ContractListing[];
  readonly deliverableContractIds: readonly string[];
  readonly activeLoanCount: number;
  readonly activeLoans: readonly ObservedLoan[];
  readonly finances: ObservedFinances;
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
