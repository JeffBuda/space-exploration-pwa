import { DEFAULT_BANKRUPTCY_CREDIT_LIMIT, GAME_CONSTANTS } from '@/engine/constants';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';

function emptyMilestones(): GameState['milestones'] {
  return {
    totalWarpSeconds: 0,
    piratesEvadedCount: 0,
    tradesCompletedCount: 0,
    safeLandingsCount: 0,
    frontierEdgesChartedCount: 0,
    multiHopCompleted: false,
    minedExoticOrRare: false,
    visitedNonSolSystem: false,
  };
}

function emptyEconomyAndWorld(seed: string) {
  return {
    originalSeed: seed,
    universeNodes: {},
    universeEdges: [],
    universeBodies: {},
    portMarkets: {},
    revealedNodeIds: [],
    scannedSystemIds: [],
    probeChartedEdgeIds: [],
    probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 },
    activeProbes: [],
    nextNpcSeqId: 1,
    latestRetiredProbeNotice: null,
    knownPirateEdgeIds: [],
    knownClearEdgeIds: [],
    activeContracts: [],
    recentExpiredContracts: [],
    elapsedSeconds: 0,
    hourlyRemainderSeconds: 0,
    pendingMaintenanceCredits: 0,
    financialLedger: [],
    triggeredFinancialAlertIds: [],
    financialAlerts: [],
    bankruptcyCreditLimit: DEFAULT_BANKRUPTCY_CREDIT_LIMIT,
    totalCreditsEarned: 0,
    totalElapsedSeconds: 0,
    activeLoans: [],
    totalLoanBorrowedCredits: 0,
    colonies: [],
    colonyEstablishment: null,
    hackBots: [],
    notesDocs: [],
  };
}

function emptyPybot(): GameState['pybot'] {
  return {
    mode: 'IDLE',
    scriptId: '',
    scriptName: '',
    source: '',
    lastVerifiedSnapshot: '',
    languageVersion: 1,
    memory: {},
    rng: { words: [], index: 0 },
    lastFingerprint: '',
    lastRunAtSeconds: null,
    nextHeartbeatAtSeconds: 0,
    offlineSeconds: 0,
    wakeAtSeconds: null,
    fault: null,
    counters: { runs: 0, commandsSent: 0 },
  };
}

function templateForSeed(seed: string): GameState {
  return {
    ...emptyEconomyAndWorld(seed),
    gamePhase: 'SPACEPORT_WELCOME',
    credits: GAME_CONSTANTS.INITIAL_CREDITS,
    currentEnergy: GAME_CONSTANTS.INITIAL_ENERGY,
    maxEnergy: GAME_CONSTANTS.MAX_ENERGY,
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
    milestones: emptyMilestones(),
    unlockedAchievementIds: [],
    visitedSystemIds: ['sol'],
    landedBodyIds: [],
    contractsCompletedCount: 0,
    endGameOutcome: null,
    minigames: { attempts: {}, active: null, lastAssist: null },
    debug: { minigameTuning: {}, tuned: false },
    miningProgressSeconds: 0,
    pybot: emptyPybot(),
    tutorial: { enabled: true, dismissedScreenIds: [] },
  };
}

export function createSeedGameState(seed: string): GameState {
  return gameReducer(templateForSeed(seed), { type: 'RESET_NEW_RUN' });
}
