/**
 * Shared phase fixtures for the browser specs: a seeded run per game phase, so the
 * geometry contracts (browser-controls.spec.ts) and the layout audit
 * (layout-audit.spec.ts) walk exactly the same screens.
 */
import type { Page } from '@playwright/test';
import { MINIGAMES, jammerConfigFor, type GameState } from '../../../src/lib/universe';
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

const JAMMER_KEY = 'e2e::jammer::1';

/** The carrier the seeded Signal Jammer run asks the player to match. */
const carrierWave = jammerConfigFor(JAMMER_KEY).wave;
export const JAMMER_CARRIER = {
  frequencyHz: carrierWave.frequencyTenths / 10,
  periodMs: carrierWave.periodMs,
} as const;

/** An active Signal Jammer run; the sim plays in the browser, the key fixes its carrier and d100. */
export const JAMMER_RUN: GameState['minigames'] = {
  attempts: {},
  active: { kind: 'SIGNAL_JAMMER', key: JAMMER_KEY, attempt: 1 },
  lastAssist: null,
};

/**
 * A minigame sim plays in animation-frame time, so a geometry spec that lingers on its screen
 * would watch the run end. Handing every frame callback the same timestamp holds the run at
 * step 0 while real timers, transitions and the drawer keep working.
 */
export async function holdMinigameClock(page: Page, phase: string): Promise<void> {
  if (phase !== 'PIRATE_ENCOUNTER') return;
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      original(() => {
        callback(0);
      });
  });
}

/** What the d100 assist rolls for the seeded run. */
export const JAMMER_ASSIST = MINIGAMES.SIGNAL_JAMMER.assistRoll(JAMMER_KEY);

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
      minigames: JAMMER_RUN,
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
