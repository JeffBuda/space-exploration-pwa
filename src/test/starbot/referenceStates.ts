import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { HackBotRecord } from '@/engine/hackBot.types';
import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import { STARTER_SCRIPTS } from '@/lib/pybotLibrary';
import { isUndockGateTriggered } from '@/engine/gameStateMachine.minigames';
import { launchProbe } from '@/engine/probeEngine';
import { probeFleetState } from '@/test/probeFleetFixture';
import { createSeededHackBot } from '@/engine/hackBotTemplates';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';
import type { ReferenceScenario } from '@/starbot/reference/referenceTypes';

/** A freighter drifting at the ship's node (`sol`), breached or not. */
function freighterAtSol(hijacked: boolean, overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-freighter',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      seqId: 1,
      route: ['sol', 'alpha-ring-port'],
      firstTurnAtSeconds: 0,
      homePortId: 'sol',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    }),
    hijacked,
    ...overrides,
  };
}

const FAULT_DUMP = {
  line: 7,
  trace: 'NameError: name x is not defined',
  memorySnapshot: {},
  capturedAtMs: 0,
};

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

const VICTORY = {
  outcome: 'CODEX_VICTORY',
  reason: 'CODEX_VICTORY',
  headline: 'Codex Complete',
  narrative: 'All elements logged.',
} as const;

/** A pirate ambush minigame in flight: a non-Sol hop whose ambush has fired. */
function ambushRun(): GameState {
  const hop = {
    fromNodeId: 'kepler-186',
    toNodeId: 'tesla',
    remainingSeconds: 60,
    totalSeconds: 60,
    energyCost: 10,
  };
  return gameReducer(
    buildCopilotState({ gamePhase: 'IN_TRANSIT', currentLocationId: 'kepler-186', activeHop: hop }),
    { type: 'TRIGGER_PIRATE_AMBUSH' }
  );
}

/** A landing run in flight: the probe lander started from the scanned orbiting state. */
function landingRun(): GameState {
  const orbiting = buildCopilotState({
    gamePhase: 'ORBITING_BODY',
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
      probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 },
      ...SCANNED_EARTH,
    }),
  landed: () => buildCopilotState({ gamePhase: 'LANDED_MINING', ...SCANNED_EARTH }),
  colony: () =>
    buildCopilotState({
      gamePhase: 'ORBITING_BODY',
      ...SCANNED_EARTH,
      colonyEstablishments: [
        {
          bodyId: 'sol-earth',
          progressSeconds: 900,
          establishedAtElapsedSeconds: 0,
        },
      ],
    }),
  hackBot: () => buildCopilotState({ hackBots: [freighterAtSol(false)] }),
  hackedBot: () => buildCopilotState({ hackBots: [freighterAtSol(true)] }),
  faultedBot: () =>
    buildCopilotState({
      hackBots: [freighterAtSol(true, { status: 'FAULT', lastFaultDump: FAULT_DUMP })],
    }),
  pausedBot: () => buildCopilotState({ hackBots: [freighterAtSol(true, { status: 'IDLE' })] }),
  market: () =>
    buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', credits: 100_000, cargo: { Fe: 10 } }),
  bank: () => buildCopilotState({ gamePhase: 'SPACEPORT_BANK', credits: 100_000 }),
  borrowed: () =>
    gameReducer(
      gameReducer(buildCopilotState({ gamePhase: 'SPACEPORT_BANK', credits: 100_000 }), {
        type: 'TAKE_LOAN',
        payload: { offerId: 'sol-loan-1' },
      }),
      { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-2' } }
    ),
  // Ungated next undock: the seeded gate opens the password run on about half of
  // attempts, and these phrases assert the plain "Undocked from Sol" reply.
  port: () => {
    for (let used = 0; used < 200; used += 1) {
      const state = buildCopilotState({
        gamePhase: 'SPACEPORT_WELCOME',
        minigames: {
          attempts: used > 0 ? { 'PASSWORD_HAXR::sol': used } : {},
          active: null,
          lastAssist: null,
        },
      });
      if (!isUndockGateTriggered(state, used + 1)) return state;
    }
    throw new Error('no ungated undock attempt in 200');
  },
  install: () => buildCopilotState({ gamePhase: 'INSTALL_GATE' }),
  pirate: () => buildCopilotState({ gamePhase: 'PIRATE_LOSS' }),
  drained: () => buildCopilotState({ currentEnergy: 10 }),
  unscanned: () => buildCopilotState({ scannedSystemIds: [] }),
  landing: () => landingRun(),
  // A landing run already finished and held for acknowledgement: aborting it parks the loss.
  held_result: () => gameReducer(landingRun(), { type: 'MINIGAME_ABORT' }),
  flying: () =>
    launchProbe(
      buildCopilotState({ probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 } }),
      'recon_mk1',
      'E'
    ),
  probe_fleet: probeFleetState,
  // Flown Sol → Kepler-186 → Tesla, with two ledger movements to list.
  travelled: () =>
    buildCopilotState({
      visitedSystemIds: ['sol', 'kepler-186', 'tesla'],
      financialLedger: [
        {
          id: 'travel-1',
          timestampElapsedSeconds: 3600,
          kind: 'TRANSIT_EXPENSE',
          deltaCredits: -30,
          balanceAfter: 970,
          systemId: 'sol',
          description: 'Transit expense to Kepler-186 (-30 CR)',
        },
        {
          id: 'travel-2',
          timestampElapsedSeconds: 7200,
          kind: 'MARKET_SELL',
          deltaCredits: 42,
          balanceAfter: 1012,
          systemId: 'kepler-186',
          description: 'Sold 2 × Fe (+42 CR)',
        },
      ],
    }),
  // Hawking revealed with a planet "Hawking c" and its moon "Hawking c-1", for dictated designators.
  hawking: () => {
    const base = buildCopilotState();
    const planet = { ...base.universeBodies.sol[0], id: 'hawking:p1', name: 'Hawking c' };
    const moon = { ...planet, id: 'hawking:p1:m0', name: 'Hawking c-1', kind: 'moon' as const };
    return buildCopilotState({
      universeNodes: {
        ...base.universeNodes,
        hawking: { ...base.universeNodes.tesla, id: 'hawking', name: 'Hawking' },
      },
      revealedNodeIds: [...base.revealedNodeIds, 'hawking'],
      universeBodies: { ...base.universeBodies, hawking: [planet, moon] },
    });
  },
  pybot_active: () =>
    buildCopilotState({
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'ACTIVE',
        scriptId: STARTER_SCRIPTS[0].id,
        scriptName: STARTER_SCRIPTS[0].name,
        source: STARTER_SCRIPTS[0].source,
        languageVersion: STARTER_SCRIPTS[0].languageVersion,
        memory: { step: 1 },
      },
    }),
  pybot_paused: () =>
    buildCopilotState({
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'PAUSED',
        scriptId: STARTER_SCRIPTS[0].id,
        scriptName: STARTER_SCRIPTS[0].name,
        source: STARTER_SCRIPTS[0].source,
        languageVersion: STARTER_SCRIPTS[0].languageVersion,
        memory: { step: 1 },
      },
    }),
  board: () => withPorts({ gamePhase: 'SPACEPORT_JOB_BOARD' }),
  delivery: () =>
    withPorts({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'kepler-186',
      activeContracts: [PASSENGER],
      credits: 1000,
    }),
  endgame_victory: () => buildCopilotState({ gamePhase: 'END_GAME', endGameOutcome: VICTORY }),
  saved_route: () =>
    buildCopilotState({
      activeRoute: ['kepler-186'],
      routeSlots: { 'saved-course': ['kepler-186'] },
    }),
  ambush_run: () => ambushRun(),
};
