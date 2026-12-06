/**
 * Shared type definitions for the pure finite state machine.
 *
 * Kept in a leaf module so the handler modules can import the types without
 * creating a circular dependency on the reducer module.
 */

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

/**
 * Milestone counters for achievement progression tracking.
 * Kept in GameState so they persist across sessions via IndexedDB.
 */
export interface MilestoneCounters {
  readonly totalWarpSeconds: number;
  readonly piratesEvadedCount: number;
  readonly tradesCompletedCount: number;
  readonly safeLandingsCount: number;
  readonly frontierEdgesChartedCount: number;
  readonly multiHopCompleted: boolean;
  readonly minedExoticOrRare: boolean;
  readonly visitedNonSolSystem: boolean;
}

export const INITIAL_MILESTONE_COUNTERS: MilestoneCounters = Object.freeze({
  totalWarpSeconds: 0,
  piratesEvadedCount: 0,
  tradesCompletedCount: 0,
  safeLandingsCount: 0,
  frontierEdgesChartedCount: 0,
  multiHopCompleted: false,
  minedExoticOrRare: false,
  visitedNonSolSystem: false,
});

export interface GameState {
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
  /** Persistent milestone counters for achievement tracking. */
  milestones: MilestoneCounters;
  /** IDs of achievements that have been unlocked. */
  unlockedAchievementIds: readonly string[];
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
  | { type: 'TICK_TRANSIT'; payload: { seconds: number; destinationHasSpaceport?: boolean } }
  | { type: 'TIME_SKIP_CLICK'; payload: { comboTier: number } }
  | { type: 'CANCEL_HOP' }
  | { type: 'TRIGGER_PIRATE_AMBUSH' }
  | { type: 'EVADE_PULSE'; payload: { evaded: boolean } }
  | { type: 'PIRATE_BREACH' }
  | {
      type: 'ACKNOWLEDGE_PIRATE_LOSS';
      payload: { stolenCargo: Readonly<Record<string, number>>; destinationHasSpaceport?: boolean };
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
  | { type: 'CLEAR_ROUTE' }
  | { type: 'SAVE_ROUTE_SLOT'; payload: { slotId: string } }
  | { type: 'LOAD_ROUTE_SLOT'; payload: { slotId: string } }
  | { type: 'CHART_FRONTIER_EDGE'; payload: { frontierNodeId: string } };
