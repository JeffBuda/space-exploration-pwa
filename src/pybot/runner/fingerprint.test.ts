import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { make } from '@/test/phaseStates';
import { fingerprint, HEARTBEAT_SECONDS, isRunDue } from './fingerprint';
import { activatePyBot, createIdlePyBot } from './state';

const baseState = (): GameState =>
  make({
    gamePhase: 'STAR_SYSTEM_HUB',
    currentLocationId: 'sol',
    credits: 1000,
    currentEnergy: 50.4,
    cargo: { Fe: 3, He: 1 },
    elapsedSeconds: 20,
  });

const makeProbe = (id: string) => ({
  id,
  seqId: 1,
  tierId: 'recon_mk1' as const,
  direction: 'N' as const,
  resolvedDirection: 'N' as const,
  status: 'traveling' as const,
  originNodeId: 'sol',
  currentNodeId: 'sol',
  legToNodeId: 'alpha',
  legEdgeId: 'e1',
  legDistanceLY: 5,
  legRemainingSeconds: 30,
  remainingRangeLY: 10,
  maxRangeLY: 15,
  visitedNodeIds: ['sol'],
  discoveredCount: 0,
  bodiesScannedCount: 0,
  elementsCatalogedCount: 0,
  turnIndex: 0,
  scriptName: 'default',
  source: '',
  lastVerifiedSnapshot: '',
  memory: {},
  rng: { words: [], index: 0 },
  fault: null,
  logs: [],
});

const makeContract = (id: string, remainingSeconds: number | null) => ({
  id,
  kind: 'element_supply' as const,
  distanceTier: 'local' as const,
  deadlineBucket: 'sprint' as const,
  elementSymbol: 'Fe',
  elementQuantity: 2,
  originSystemId: 'sol',
  destinationSystemId: 'alpha',
  hopCount: 1,
  timeLimitSeconds: 600,
  bidCredits: 200,
  depositCredits: 20,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds,
});

const makeLoan = (id: string) => ({
  id,
  offerId: 'o1',
  systemId: 'sol',
  principalCredits: 500,
  interestRate: 0.1,
  termHours: 24,
  totalInterestCredits: 50,
  totalOwedCredits: 550,
  remainingPrincipalCredits: 500,
  interestPaidCredits: 0,
  hoursBilled: 0,
  secondsSinceLastBill: 0,
  accruedSeconds: 0,
  pendingLoanCredits: 0,
  takenAtElapsedSeconds: 0,
});

const makeActiveMinigame = (kind: 'SIGNAL_JAMMER' | 'MINING_PROBE_LANDER', attempt: number) => ({
  kind,
  key: 'k1',
  attempt,
});

describe('fingerprint — included fields (SPEC.md §3)', () => {
  it.each<[string, (s: GameState) => GameState]>([
    ['gamePhase', (s) => ({ ...s, gamePhase: 'SPACEPORT_WELCOME' })],
    ['currentLocationId', (s) => ({ ...s, currentLocationId: 'alpha-centauri' })],
    [
      'activeHop presence and toNodeId',
      (s) => ({
        ...s,
        activeHop: { fromNodeId: 'sol', toNodeId: 'b', remainingSeconds: 10, energyCost: 5 },
      }),
    ],
    ['selectedBodyId', (s) => ({ ...s, selectedBodyId: 'body-1' })],
    ['miningElement', (s) => ({ ...s, miningElement: 'Au' })],
    ['floor(currentEnergy)', (s) => ({ ...s, currentEnergy: s.currentEnergy + 1 })],
    ['floor(credits)', (s) => ({ ...s, credits: s.credits + 1 })],
    ['cargo quantities', (s) => ({ ...s, cargo: { ...s.cargo, Fe: 4 } })],
    ['activeRoute', (s) => ({ ...s, activeRoute: ['alpha'] })],
    ['savedCourse', (s) => ({ ...s, routeSlots: { [SAVED_COURSE_SLOT_ID]: ['alpha'] } })],
    ['scannedBodyIds', (s) => ({ ...s, scannedBodyIds: [...s.scannedBodyIds, 'body-x'] })],
    ['scannedSystemIds', (s) => ({ ...s, scannedSystemIds: [...s.scannedSystemIds, 'sys-x'] })],
    ['revealedNodeIds.length', (s) => ({ ...s, revealedNodeIds: [...s.revealedNodeIds, 'new-n'] })],
    [
      'probeChartedEdgeIds.length',
      (s) => ({ ...s, probeChartedEdgeIds: [...s.probeChartedEdgeIds, 'edge-1'] }),
    ],
    [
      'probes.recon_mk1',
      (s) => ({ ...s, probes: { ...s.probes, recon_mk1: s.probes.recon_mk1 + 1 } }),
    ],
    [
      'probes.recon_mk2',
      (s) => ({ ...s, probes: { ...s.probes, recon_mk2: s.probes.recon_mk2 + 1 } }),
    ],
    [
      'probes.recon_mk3',
      (s) => ({ ...s, probes: { ...s.probes, recon_mk3: s.probes.recon_mk3 + 1 } }),
    ],
    ['activeProbes ids', (s) => ({ ...s, activeProbes: [makeProbe('p1')] })],
    [
      'latestRetiredProbeNotice id',
      (s) => ({
        ...s,
        latestRetiredProbeNotice: {
          id: 'ret-1',
          tierId: 'recon_mk1',
          direction: 'N',
          systemsRevealedCount: 1,
          lastSystemId: 'sol',
          lastSystemName: 'Sol',
          reason: 'out_of_range',
        },
      }),
    ],
    ['activeContracts ids', (s) => ({ ...s, activeContracts: [makeContract('c1', 100)] })],
    [
      'recentExpiredContracts.length',
      (s) => ({
        ...s,
        recentExpiredContracts: [
          {
            id: 'exp-1',
            kind: 'passenger',
            title: 'Alice',
            originSystemId: 'sol',
            destinationSystemId: 'alpha',
            depositCredits: 10,
            bidCredits: 50,
            expiredAtTick: 10,
          },
        ],
      }),
    ],
    ['activeLoans ids', (s) => ({ ...s, activeLoans: [makeLoan('l1')] })],
    [
      'financialAlerts.length',
      (s) => ({
        ...s,
        financialAlerts: [
          {
            id: 'a1',
            kind: 'LOW_BALANCE',
            message: 'Low',
            triggeredAtElapsedSeconds: 5,
          },
        ],
      }),
    ],
    [
      'minigames.active.kind',
      (s) => ({
        ...s,
        minigames: { ...s.minigames, active: makeActiveMinigame('SIGNAL_JAMMER', 1) },
      }),
    ],
    [
      'minigames.active.attempt',
      (s) => ({
        ...s,
        minigames: { ...s.minigames, active: makeActiveMinigame('SIGNAL_JAMMER', 2) },
      }),
    ],
    [
      'minigames.pendingResult present',
      (s) => ({
        ...s,
        minigames: {
          ...s.minigames,
          pendingResult: {
            result: { kind: 'SIGNAL_JAMMER', context: 'c', won: true, finalMode: 'WON' },
            outcome: {},
          },
        },
      }),
    ],
    [
      'lastDiscovery present',
      (s) => ({
        ...s,
        lastDiscovery: { symbol: 'Fe', atomicNumber: 26, source: 'MINING' },
      }),
    ],
    [
      'endGameOutcome.outcome',
      (s) => ({
        ...s,
        endGameOutcome: {
          outcome: 'BANKRUPTCY',
          reason: 'BANKRUPTCY',
          headline: 'Bankrupt',
          narrative: 'Out of funds',
        },
      }),
    ],
  ])('changes when %s changes', (_, mutate) => {
    const base = make({
      ...baseState(),
      minigames: {
        ...baseState().minigames,
        active: makeActiveMinigame('MINING_PROBE_LANDER', 1),
      },
    });
    expect(fingerprint(mutate(base))).not.toBe(fingerprint(base));
  });
});

describe('fingerprint — excluded fields & invariance', () => {
  it.each<[string, (s: GameState) => GameState]>([
    ['elapsedSeconds', (s) => ({ ...s, elapsedSeconds: s.elapsedSeconds + 42 })],
    [
      'hop.remainingSeconds',
      (s) => ({
        ...s,
        activeHop: { fromNodeId: 'sol', toNodeId: 'alpha', remainingSeconds: 99, energyCost: 5 },
      }),
    ],
    ['miningProgressSeconds', (s) => ({ ...s, miningProgressSeconds: 12.5 })],
    ['fractional energy', (s) => ({ ...s, currentEnergy: 50.99 })],
    ['fractional credits', (s) => ({ ...s, credits: 1000.99 })],
    ['pendingMaintenanceCredits', (s) => ({ ...s, pendingMaintenanceCredits: 4.5 })],
    ['hourlyRemainderSeconds', (s) => ({ ...s, hourlyRemainderSeconds: 1200 })],
    ['per-contract remainingSeconds', (s) => ({ ...s, activeContracts: [makeContract('c1', 50)] })],
    ['systemMenuOpen', (s) => ({ ...s, systemMenuOpen: !s.systemMenuOpen })],
    ['debugConsoleOpen', (s) => ({ ...s, debugConsoleOpen: !s.debugConsoleOpen })],
    [
      'ambushTriggeredThisLeg',
      (s) => ({ ...s, ambushTriggeredThisLeg: !s.ambushTriggeredThisLeg }),
    ],
  ])('ignores changes to %s', (_, mutate) => {
    const base = make({
      ...baseState(),
      activeHop: { fromNodeId: 'sol', toNodeId: 'alpha', remainingSeconds: 10, energyCost: 5 },
      activeContracts: [makeContract('c1', 100)],
    });
    expect(fingerprint(mutate(base))).toBe(fingerprint(base));
  });

  it('produces identical hashes for cloned states and reordered cargo keys', () => {
    const s1 = make({ ...baseState(), cargo: { Au: 2, Fe: 5, H: 1 } });
    const s2 = make({ ...baseState(), cargo: { H: 1, Au: 2, Fe: 5 } });
    expect(fingerprint(s1)).toBe(fingerprint(structuredClone(s1)));
    expect(fingerprint(s1)).toBe(fingerprint(s2));
  });

  it('treats zero and NaN cargo quantities as absent and survives hostile inputs', () => {
    const empty = make({ ...baseState(), cargo: {} });
    const noisy = make({
      ...baseState(),
      cargo: { Fe: 0, UNKNOWN_ELEMENT: Number.NaN, H: Number.POSITIVE_INFINITY },
    });
    expect(fingerprint(noisy)).toBe(fingerprint(empty));

    const hostile = make({
      ...createInitialGameState('hostile-seed'),
      currentEnergy: Number.NaN,
      credits: -999999,
      cargo: Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`E${i}`, i + 1])),
    });
    expect(fingerprint(hostile)).toMatch(/^[0-9a-f]{14}$/);
  });

  it('is order-independent for any permutation of cargo keys (fast-check)', () => {
    const entryArb = fc.tuple(fc.stringMatching(/^[A-Z][a-z]?$/), fc.integer({ min: 1, max: 50 }));
    fc.assert(
      fc.property(fc.uniqueArray(entryArb, { selector: ([k]) => k, maxLength: 15 }), (entries) => {
        const forward = make({ ...baseState(), cargo: Object.fromEntries(entries) });
        const reversed = make({
          ...baseState(),
          cargo: Object.fromEntries([...entries].reverse()),
        });
        expect(fingerprint(forward)).toBe(fingerprint(reversed));
      })
    );
  });
});

describe('isRunDue', () => {
  const active = (overrides: Partial<ReturnType<typeof activatePyBot>> = {}) => ({
    ...activatePyBot(createIdlePyBot(1), {
      scriptId: 's',
      scriptName: 's',
      source: '',
      languageVersion: 1,
      nowSeconds: 0,
    }),
    lastFingerprint: fingerprint(baseState()),
    lastRunAtSeconds: 10,
    nextHeartbeatAtSeconds: 10 + HEARTBEAT_SECONDS,
    ...overrides,
  });

  it('triggers on fingerprint change, heartbeat >= 10s, or offline wake', () => {
    const s = baseState(); // elapsedSeconds = 20
    const fp = fingerprint(s);
    expect(isRunDue(s, active({ nextHeartbeatAtSeconds: 30 }), 'different-fp')).toBe(true);
    expect(isRunDue(s, active({ nextHeartbeatAtSeconds: 20 }), fp)).toBe(true);
    expect(isRunDue(s, active({ nextHeartbeatAtSeconds: 30, offlineSeconds: 5 }), fp)).toBe(true);
    expect(isRunDue(s, active({ nextHeartbeatAtSeconds: 25 }), fp)).toBe(false);
  });

  it('never runs twice at the exact same elapsedSeconds even if fingerprint or offline changes', () => {
    const s = baseState();
    const pybot = active({ lastRunAtSeconds: s.elapsedSeconds, offlineSeconds: 60 });
    expect(isRunDue(s, pybot, 'different-fp')).toBe(false);
  });
});
