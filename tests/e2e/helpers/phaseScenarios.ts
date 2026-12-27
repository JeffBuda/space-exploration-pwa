/**
 * Shared phase fixtures for the browser specs: a seeded run per game phase, so the
 * geometry contracts (browser-controls.spec.ts) and the layout audit
 * (layout-audit.spec.ts) walk exactly the same screens.
 */
import type { Page } from '@playwright/test';
import {
  MINIGAME_DEFS,
  isUndockGateTriggered,
  jammerConfigFor,
  landerContext,
} from '../../../src/game/minigameFixtures';
import { landerCourse } from '../../../src/minigames/mining-probe-lander/def';
import { FRAME_SOURCE_OVERRIDE } from '../../../src/lib/frameSource';
import { getBodyVisualSpec, getStarVisualSpec, type GameState } from '../../../src/lib/universe';
import {
  buildSeedState,
  getFirstNeighborId,
  getSafeSolBody,
  getSecondNeighborId,
  getFarBody,
  UAT_SEED,
} from './universe';

export const N1 = getFirstNeighborId();
export const N2 = getSecondNeighborId();
export const FAR_BODY = getFarBody();
export const SOL_BODY = getSafeSolBody();

const JAMMER_KEY = 'e2e::jammer::1';

/** The carrier the seeded Signal Jammer run asks the player to match. */
const carrierWave = jammerConfigFor(JAMMER_KEY).wave;
export const JAMMER_CARRIER = {
  frequencyHz: carrierWave.frequencyTenths / 10,
  amplitudePercent: carrierWave.amplitudePercent,
} as const;

/** An active Signal Jammer run; the sim plays in the browser, the key fixes its carrier and d100. */
export const JAMMER_RUN: GameState['minigames'] = {
  attempts: {},
  active: {
    kind: 'SIGNAL_JAMMER',
    key: JAMMER_KEY,
    attempt: 1,
    traits: MINIGAME_DEFS.SIGNAL_JAMMER.traits,
  },
  lastAssist: null,
};

/** The seeded key of the first landing attempt on the far body. */
const LANDER_CONTEXT = landerContext(FAR_BODY.body.id, FAR_BODY.body);
export const LANDER_KEY = `e2e::MINING_PROBE_LANDER::${LANDER_CONTEXT}::1`;

/** An active Mining Probe Lander run on the far body; the key fixes its course and d100. */
export const LANDER_RUN: GameState['minigames'] = {
  attempts: {},
  active: {
    kind: 'MINING_PROBE_LANDER',
    key: LANDER_KEY,
    attempt: 1,
    context: LANDER_CONTEXT,
    subject: FAR_BODY.body.id,
    course: landerCourse(FAR_BODY.body),
    traits: MINIGAME_DEFS.MINING_PROBE_LANDER.traits,
  },
  lastAssist: null,
};

/** What the d100 assist rolls for the seeded landing. */
export const LANDER_ASSIST = MINIGAME_DEFS.MINING_PROBE_LANDER.assistRoll(LANDER_KEY);

/**
 * Attempt counters that make the next landing on `body` a successful d100 roll, so a spec can
 * start the lander and take the accessible route down deterministically.
 */
export function landingAssistWins(body: Parameters<typeof landerContext>[1] & { id: string }) {
  const context = landerContext(body.id, body);
  const counter = `MINING_PROBE_LANDER::${context}`;
  for (let used = 0; used < 100; used += 1) {
    const key = `${UAT_SEED}::${counter}::${String(used + 1)}`;
    if (MINIGAME_DEFS.MINING_PROBE_LANDER.assistRoll(key).succeeded) {
      return { attempts: { [counter]: used }, active: null, lastAssist: null };
    }
  }
  throw new Error('no winning d100 landing in 100 attempts');
}

/**
 * The given state with attempt counters set so its next undock from the current port is
 * not password-gated, for journeys that undock expecting the plain hub transition.
 * (Gated journeys pick their attempt the same way in undock-password-gate.spec.ts.)
 */
export function withUngatedUndock(state: GameState): GameState {
  for (let used = 0; used < 500; used += 1) {
    const candidate: GameState = {
      ...state,
      minigames: {
        attempts: used > 0 ? { [`PASSWORD_HAXR::${state.currentLocationId}`]: used } : {},
        active: null,
        lastAssist: null,
      },
    };
    if (!isUndockGateTriggered(candidate, used + 1)) return candidate;
  }
  throw new Error('no ungated undock attempt in 500');
}

/**
 * A minigame sim plays in animation-frame time, so a geometry spec that lingers on its screen
 * would watch the run end. Injecting a frame source that never delivers a frame holds the run at
 * step 0 while real timers, transitions and the drawer keep working.
 */
export async function holdMinigameClock(page: Page, phase: string): Promise<void> {
  if (!phase.startsWith('MINIGAME')) return;
  await page.addInitScript((key) => {
    Reflect.set(window, key, { subscribe: () => () => undefined });
  }, FRAME_SOURCE_OVERRIDE);
}

/** What the d100 assist rolls for the seeded run. */
export const JAMMER_ASSIST = MINIGAME_DEFS.SIGNAL_JAMMER.assistRoll(JAMMER_KEY);

/** The canonical appearance of the Safe Sol body every parity spec checks against. */
export const SOL_BODY_SPEC = getBodyVisualSpec(UAT_SEED, { id: SOL_BODY.id, kind: SOL_BODY.kind });
/** The canonical appearance of Sol, the host star of the seeded hub. */
export const SOL_STAR_SPEC = getStarVisualSpec(UAT_SEED, 'sol');

/** The seeded key of the first scan attempt on the Sol body. */
export const SCAN_KEY = `${UAT_SEED}::ORBITAL_PLANET_SCANR::${SOL_BODY.id}::1`;

/** An active scan run on the Sol body, with the course facts that fix its appearance. */
export const SCAN_RUN: GameState['minigames'] = {
  attempts: {},
  active: {
    kind: 'ORBITAL_PLANET_SCANR',
    key: SCAN_KEY,
    attempt: 1,
    context: SOL_BODY.id,
    subject: SOL_BODY.id,
    course: { seed: UAT_SEED, bodyId: SOL_BODY.id, kind: SOL_BODY.kind },
    traits: MINIGAME_DEFS.ORBITAL_PLANET_SCANR.traits,
  },
  lastAssist: null,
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
  routeSlots: { 'saved-course': [N2, N1] },
});

export interface PhaseScenario {
  readonly name: string;
  readonly state: GameState;
  /** Whether the phase renders an action dock. */
  readonly dock: boolean;
  /** Chromeless fullscreen (every minigame stage): no HUD, drawer, shell dock or deck. */
  readonly chrome?: 'none';
  /** No bottom drawer/deck by design (end game): HUD and dock stay, tab controls do not. */
  readonly hideDrawer?: boolean;
}

export const hopN1toN2 = { fromNodeId: N1, toNodeId: N2, remainingSeconds: 300, energyCost: 72 };
export const bodyFocus = { selectedBodyId: SOL_BODY.id, scannedBodyIds: [SOL_BODY.id] };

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
    name: 'MINIGAME',
    state: {
      ...hubSeed,
      gamePhase: 'MINIGAME',
      minigames: JAMMER_RUN,
      activeHop: hopN1toN2,
    },
    // Every minigame stage is fullscreen and chromeless; Instructions carry the stage's own CTA dock.
    dock: false,
    chrome: 'none',
  },
  {
    name: 'PIRATE_LOSS',
    state: { ...hubSeed, gamePhase: 'PIRATE_LOSS', activeHop: hopN1toN2 },
    dock: true,
  },
  {
    name: 'ORBITING_BODY',
    state: baseSeed({ gamePhase: 'ORBITING_BODY', ...bodyFocus }),
    dock: true,
  },
  {
    name: 'MINIGAME (landing)',
    state: {
      ...hubSeed,
      gamePhase: 'MINIGAME',
      currentLocationId: FAR_BODY.systemId,
      selectedBodyId: FAR_BODY.body.id,
      scannedBodyIds: [FAR_BODY.body.id],
      minigames: LANDER_RUN,
    },
    dock: false,
    chrome: 'none',
  },
  {
    name: 'LANDED_MINING',
    state: baseSeed({
      gamePhase: 'LANDED_MINING',
      miningElement: SOL_BODY.minableElements[0] ?? null,
      ...bodyFocus,
    }),
    dock: true,
  },
  {
    name: 'END_GAME',
    state: baseSeed({
      gamePhase: 'END_GAME',
      discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
    }),
    dock: true,
    hideDrawer: true,
  },
];
