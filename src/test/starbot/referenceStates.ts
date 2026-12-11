import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import { launchProbe } from '@/engine/probeEngine';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';

/** The game situations a reference phrase is tried in, so each order can really run. */
export type ReferenceScenario =
  | 'base'
  | 'routed'
  | 'orbiting'
  | 'landed'
  | 'market'
  | 'port'
  | 'install'
  | 'pirate'
  | 'board'
  | 'delivery'
  | 'drained'
  | 'unscanned'
  | 'landing'
  | 'flying';

const SCANNED_EARTH = { selectedBodyId: 'sol-earth', scannedBodyIds: ['sol-earth'] } as const;

function withPorts(overrides: Partial<GameState>): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      'kepler-186': { ...base.universeNodes['kepler-186'], hasSpaceport: true },
      tesla: { ...base.universeNodes.tesla, hasSpaceport: true },
    },
    credits: 100_000,
    ...overrides,
  });
}

const PASSENGER: ActiveContract = {
  id: 'test-contract-1',
  kind: 'passenger',
  passengerName: 'Dr. Aris Thorne',
  distanceTier: 'local',
  deadlineBucket: 'session',
  originSystemId: 'sol',
  destinationSystemId: 'kepler-186',
  hopCount: 1,
  timeLimitSeconds: 7200,
  bidCredits: 500,
  depositCredits: 100,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: 7200,
};

/** A landing run in flight: the probe lander started from the scanned orbiting state. */
function landingRun(): GameState {
  const orbiting = buildCopilotState({
    gamePhase: 'ORBITING_BODY',
    scanRemainingSeconds: 0,
    ...SCANNED_EARTH,
  });
  return gameReducer(orbiting, { type: 'APPROACH_LANDING' });
}

export const REFERENCE_STATES: Readonly<Record<ReferenceScenario, () => GameState>> = {
  base: () => buildCopilotState(),
  routed: () => buildCopilotState({ activeRoute: ['kepler-186'] }),
  orbiting: () =>
    buildCopilotState({
      gamePhase: 'ORBITING_BODY',
      probes: { recon: 2, survey: 0 },
      scanRemainingSeconds: 0,
      ...SCANNED_EARTH,
    }),
  landed: () => buildCopilotState({ gamePhase: 'LANDED_MINING', ...SCANNED_EARTH }),
  market: () =>
    buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', credits: 100_000, cargo: { Fe: 10 } }),
  port: () => buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' }),
  install: () => buildCopilotState({ gamePhase: 'INSTALL_GATE' }),
  pirate: () => buildCopilotState({ gamePhase: 'PIRATE_LOSS' }),
  drained: () => buildCopilotState({ currentEnergy: 10 }),
  unscanned: () => buildCopilotState({ scannedSystemIds: [] }),
  landing: () => landingRun(),
  flying: () => launchProbe(buildCopilotState({ probes: { recon: 1, survey: 0 } }), 'recon', 'E'),
  board: () => withPorts({ gamePhase: 'SPACEPORT_JOB_BOARD' }),
  delivery: () =>
    withPorts({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'kepler-186',
      activeContracts: [PASSENGER],
      credits: 1000,
    }),
};
