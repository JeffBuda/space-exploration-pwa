/**
 * Shared phase fixtures for the browser specs: a seeded run per game phase, so the
 * geometry contracts (browser-controls.spec.ts) and the layout audit
 * (layout-audit.spec.ts) walk exactly the same screens.
 */
import type { GameState } from '../../../src/lib/universe';
import {
  buildSeedState,
  getFirstNeighborId,
  getSafeSolBody,
  getSecondNeighborId,
  getUnsafeBody,
} from './universe';

export const N1 = getFirstNeighborId();
export const N2 = getSecondNeighborId();
export const UNSAFE = getUnsafeBody();
export const SAFE = getSafeSolBody();

/** The carrier a seeded Signal Jammer round asks the player to match. */
export const JAMMER_CARRIER = { frequencyHz: 3, periodMs: 500 } as const;

/** A Signal Jammer round with a long window, so geometry checks outlast the 10s timer. */
export const LONG_AMBUSH_PIRATES: GameState['pirates'] = {
  ambushCount: 1,
  jammer: {
    wave: JAMMER_CARRIER,
    tuning: { frequencyHz: 1, periodMs: 200, engaged: false },
    remainingSeconds: 3600,
  },
  lastRoll: null,
};

export function baseSeed(overrides: Partial<GameState> = {}): GameState {
  return buildSeedState({
    credits: 100,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: {},
    discoveredElementIds: [],
    endlessMode: false,
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    selectedBodyId: null,
    scannedBodyIds: [],
    miningElement: null,
    ambushTriggeredThisLeg: false,
    routeSlots: {},
    systemMenuOpen: false,
    debugConsoleOpen: false,
    ...overrides,
  });
}

export const hubSeed = baseSeed({
  gamePhase: 'STAR_SYSTEM_HUB',
  activeRoute: [N1],
  routeSlots: { 'slot-1': [N2, N1] },
});

export interface PhaseScenario {
  readonly name: string;
  readonly state: GameState;
  /** Whether the phase renders an action dock. */
  readonly dock: boolean;
}

export const hopN1toN2 = { fromNodeId: N1, toNodeId: N2, remainingSeconds: 300, energyCost: 72 };
export const bodyFocus = { selectedBodyId: SAFE.id, scannedBodyIds: [SAFE.id] };

export const PHASE_SCENARIOS: readonly PhaseScenario[] = [
  { name: 'INSTALL_GATE', state: baseSeed({ gamePhase: 'INSTALL_GATE' }), dock: true },
  { name: 'STAR_SYSTEM_HUB', state: hubSeed, dock: true },
  { name: 'SPACEPORT_WELCOME', state: baseSeed({ gamePhase: 'SPACEPORT_WELCOME' }), dock: true },
  { name: 'SPACEPORT_MARKET', state: baseSeed({ gamePhase: 'SPACEPORT_MARKET' }), dock: true },
  {
    name: 'SPACEPORT_JOB_BOARD',
    state: baseSeed({ gamePhase: 'SPACEPORT_JOB_BOARD' }),
    dock: true,
  },
  {
    name: 'IN_TRANSIT',
    state: { ...hubSeed, gamePhase: 'IN_TRANSIT', activeHop: hopN1toN2, currentLocationId: N1 },
    dock: true,
  },
  {
    name: 'PIRATE_ENCOUNTER',
    state: {
      ...hubSeed,
      gamePhase: 'PIRATE_ENCOUNTER',
      pirates: LONG_AMBUSH_PIRATES,
      activeHop: hopN1toN2,
    },
    dock: true,
  },
  {
    name: 'PIRATE_LOSS',
    state: { ...hubSeed, gamePhase: 'PIRATE_LOSS', activeHop: hopN1toN2 },
    dock: true,
  },
  {
    name: 'ORBITING_BODY',
    state: baseSeed({ gamePhase: 'ORBITING_BODY', scanRemainingSeconds: 30, ...bodyFocus }),
    dock: true,
  },
  {
    name: 'LANDING_APPROACH',
    state: baseSeed({ gamePhase: 'LANDING_APPROACH', descentRemainingSeconds: 20, ...bodyFocus }),
    dock: true,
  },
  {
    name: 'UNSAFE_RECOVERY',
    state: {
      ...hubSeed,
      gamePhase: 'UNSAFE_RECOVERY',
      currentLocationId: UNSAFE.systemId,
      selectedBodyId: UNSAFE.body.id,
      scannedBodyIds: [UNSAFE.body.id],
    },
    dock: true,
  },
  {
    name: 'LANDED_MINING',
    state: baseSeed({
      gamePhase: 'LANDED_MINING',
      miningElement: SAFE.minableElements[0] ?? null,
      ...bodyFocus,
    }),
    dock: true,
  },
  {
    name: 'CODEX_VICTORY',
    state: baseSeed({
      gamePhase: 'CODEX_VICTORY',
      discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
    }),
    dock: true,
  },
];
