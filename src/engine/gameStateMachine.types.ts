/**
 * Shared type definitions for the pure finite state machine.
 *
 * Kept in a leaf module so the handler modules can import the types without
 * creating a circular dependency on the reducer module.
 */
import type { RouteEdge, StarNode } from './mapTypes';

// ── Game phases ──────────────────────────────────────────────────────────────
export type GamePhase =
  | 'INSTALL_GATE'
  | 'STAR_SYSTEM_HUB'
  | 'SPACEPORT_WELCOME'
  | 'SPACEPORT_MARKET'
  | 'IN_TRANSIT'
  | 'PIRATE_ENCOUNTER'
  | 'PIRATE_LOSS'
  | 'ORBITING_BODY'
  | 'LANDING_APPROACH'
  | 'UNSAFE_RECOVERY'
  | 'LANDED_MINING'
  | 'CODEX_VICTORY';

// ── Types ────────────────────────────────────────────────────────────────────

export interface ActiveHop {
  fromNodeId: string;
  toNodeId: string;
  remainingSeconds: number;
  energyCost: number;
}

/** A pre-generated planet or moon with its minable Periodic Table elements. */
export interface CelestialBody {
  readonly id: string;
  readonly systemId: string;
  /** null for planets, the parent planet's id for moons. */
  readonly parentBodyId: string | null;
  readonly kind: 'planet' | 'moon';
  readonly name: string;
  readonly safety: 'Safe' | 'Unsafe';
  /** Pre-scan spectral clues derived from `minableElements`. */
  readonly resourceHints: readonly string[];
  /** Empty [] on barren or Unsafe bodies. */
  readonly minableElements: readonly string[];
  /** Seconds required to land on this body. */
  readonly landingDuration: number;
}

export interface GameState {
  // ── Seed & pre-generated universe ─────────────────────────────────────────
  /** The run's foundational seed; preserved on CONTINUE_ENDLESS_MODE. */
  originalSeed: string;
  /** All pre-generated star systems in the sector graph. */
  universeNodes: Readonly<Record<string, StarNode>>;
  /** All pre-generated hyperlane edges (single connected component). */
  universeEdges: readonly RouteEdge[];
  /** Pre-generated celestial bodies keyed by system nodeId. */
  universeBodies: Readonly<Record<string, readonly CelestialBody[]>>;
  /** Fog of war: ['sol', ...directNeighborsOfSol] at new-game start. */
  revealedNodeIds: readonly string[];
  /** Systems whose outgoing hyperlanes have been revealed by a System Scan. */
  scannedSystemIds: readonly string[];

  // ── Existing run & navigation state ───────────────────────────────────────
  gamePhase: GamePhase;
  credits: number;
  currentEnergy: number;
  maxEnergy: number;
  cargo: Readonly<Record<string, number>>;
  discoveredElementIds: readonly number[];
  endlessMode: boolean;
  currentLocationId: string;
  lastSpaceportSystemId: string;
  activeRoute: readonly string[];
  activeHop: ActiveHop | null;
  selectedBodyId: string | null;
  scannedBodyIds: readonly string[];
  miningElement: string | null;
  ambushTriggeredThisLeg: boolean;
  routeSlots: Readonly<Record<string, readonly string[]>>;
  systemMenuOpen: boolean;
  debugConsoleOpen: boolean;

  // ── Timer state for centralized tick ──────────────────────────────────────
  /** Seconds remaining on landing descent (LANDING_APPROACH phase). */
  descentRemainingSeconds: number;
  /** Seconds remaining on orbiting scan (ORBITING_BODY phase). */
  scanRemainingSeconds: number;
  /** Seconds remaining on pirate ambush evasion (PIRATE_ENCOUNTER phase). */
  ambushRemainingSeconds: number;
  /** Seconds accrued toward the current extraction cycle (LANDED_MINING phase). */
  miningProgressSeconds: number;
}

// ── Actions ──────────────────────────────────────────────────────────────────

export type GameAction =
  | { type: 'COMPLETE_INSTALL'; payload: { isStandalone: boolean; existingRun: boolean } }
  | { type: 'SELECT_BODY'; payload: { bodyId: string } }
  | { type: 'ENTER_SPACEPORT'; payload: { hasSpaceport: boolean } }
  | { type: 'ENGAGE_WARP'; payload: { firstLegEnergyCost: number; firstLegSeconds: number } }
  | { type: 'ENTER_MARKET' }
  | { type: 'UNDOCK_TO_ORBIT' }
  | { type: 'LEAVE_MARKET' }
  | {
      type: 'EXECUTE_TRADE';
      payload: {
        direction: 'BUY' | 'SELL';
        symbol: string;
        quantity: number;
        price: number;
        atomicNumber: number;
      };
    }
  | {
      type: 'TICK';
      payload: { deltaMs: number; deltaSeconds: number; destinationHasSpaceport?: boolean };
    }
  | {
      type: 'TIME_SKIP_CLICK';
      payload: { comboTier: number; destinationHasSpaceport?: boolean };
    }
  | { type: 'CANCEL_HOP' }
  | { type: 'TRIGGER_PIRATE_AMBUSH' }
  | { type: 'EVADE_PULSE'; payload: { evaded: boolean } }
  | { type: 'PIRATE_BREACH' }
  | {
      type: 'ACKNOWLEDGE_PIRATE_LOSS';
      payload: {
        /** Omit to apply the engine's pirate toll (`computePirateToll`). */
        stolenCargo?: Readonly<Record<string, number>>;
        destinationHasSpaceport?: boolean;
      };
    }
  | { type: 'START_OR_ADVANCE_SCAN'; payload: { bodyId: string } }
  | { type: 'APPROACH_LANDING' }
  | { type: 'BACK_TO_SYSTEM' }
  | { type: 'ADVANCE_LANDING'; payload: { safety: 'Safe' | 'Unsafe' } }
  | { type: 'ABORT_LANDING' }
  | { type: 'ACCEPT_TOW_RECOVERY' }
  | { type: 'SELECT_MINING_ELEMENT'; payload: { elementSymbol: string } }
  | {
      type: 'ADVANCE_MINING';
      payload: { elementSymbol: string; units: number; atomicNumber: number };
    }
  | { type: 'TAKE_OFF' }
  | { type: 'CONTINUE_ENDLESS_MODE' }
  | { type: 'RESET_NEW_RUN' }
  | { type: 'TOGGLE_SYSTEM_MENU' }
  | { type: 'TOGGLE_DEBUG_CONSOLE' }
  | { type: 'PLOT_ROUTE_NODE'; payload: { nodeId: string } }
  | { type: 'TAP_ROUTE_NODE'; payload: { nodeId: string } }
  | { type: 'CLEAR_ROUTE' }
  | { type: 'SAVE_ROUTE_SLOT'; payload: { slotId: string } }
  | { type: 'LOAD_ROUTE_SLOT'; payload: { slotId: string } }
  | { type: 'SCAN_CURRENT_SYSTEM' }
  | { type: 'CHART_FRONTIER_EDGE'; payload: { frontierNodeId: string } };

/** Dispatch signature shared by the hooks layer and screen components. */
export type GameDispatch = (action: GameAction) => void;
