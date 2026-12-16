import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { walk } from '@/test/autopilotWalk';
import { buildCopilotState } from '@/test/copilotFixture';
import { rankDestinations, knownMapOf } from './advisor';
import { pursuableStops } from './contractRules';
import { deliverableHere } from './contracts';
import { nextObjective, visibleObjective, type Objective } from './objective';

const SEEDS = ['sol-prime-001', '53', '259', '89'];

/** Contracts end at Starports, so a hub holding one only shows up well into a run. */
const CONTRACT_WALK_STEPS = 1200;

function firstState(seed: string, wanted: (state: GameState) => boolean): GameState {
  let found: GameState | null = null;
  walk(seed, (state) => {
    if (found === null && wanted(state)) found = state;
  });
  if (found === null) throw new Error(`no matching state for seed ${seed}`);
  return found;
}

function firstStateAnySeed(wanted: (state: GameState) => boolean): GameState {
  for (const seed of SEEDS) {
    let found: GameState | null = null;
    walk(
      seed,
      (state) => {
        if (found === null && wanted(state)) found = state;
      },
      CONTRACT_WALK_STEPS
    );
    if (found !== null) return found;
  }
  throw new Error('no matching state in any seed');
}

function kindsSeen(): Set<Objective['kind']> {
  const kinds = new Set<Objective['kind']>();
  for (const seed of SEEDS) walk(seed, (state) => kinds.add(nextObjective(state).kind), 1200);
  return kinds;
}

describe('nextObjective along real autopilot playthroughs', () => {
  const kinds = kindsSeen();

  it.each(['SCAN_BODY', 'MINE', 'TRAVEL_TO', 'ARRIVING', 'COMPLETE_CONTRACT'] as const)(
    'reaches %s',
    (kind) => {
      expect(kinds.has(kind)).toBe(true);
    }
  );

  it('is pure: the same state gives the same objective and the state is not changed', () => {
    const state = deepFreeze(
      structuredClone(firstState('53', (s) => s.gamePhase === 'STAR_SYSTEM_HUB'))
    );
    expect(nextObjective(state)).toEqual(nextObjective(state));
  });
});

describe('nextObjective phases and rules', () => {
  const hub = firstState('53', (s) => s.gamePhase === 'STAR_SYSTEM_HUB');

  it('evades pirates during an ambush', () => {
    const ambushed: GameState = {
      ...hub,
      gamePhase: 'MINIGAME',
      minigames: {
        ...INITIAL_MINIGAMES,
        active: {
          kind: 'SIGNAL_JAMMER',
          key: 'k',
          attempt: 1,
          traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: true },
        },
      },
    };
    expect(nextObjective(ambushed)).toEqual({ kind: 'EVADE_PIRATES' });
  });

  it('reports arrival time while in transit', () => {
    const transit = firstState('53', (s) => s.gamePhase === 'IN_TRANSIT');
    expect(nextObjective(transit)).toEqual({
      kind: 'ARRIVING',
      nodeId: transit.activeHop?.toNodeId,
      secondsLeft: transit.activeHop?.remainingSeconds,
    });
  });

  it('ends the run in END_GAME, and explores freely only at the install gate', () => {
    expect(nextObjective({ ...hub, gamePhase: 'END_GAME' })).toEqual({
      kind: 'END_GAME',
    });
    expect(nextObjective({ ...hub, gamePhase: 'INSTALL_GATE' })).toEqual({
      kind: 'EXPLORE_FREELY',
    });
  });

  it('waits for energy when the next lane costs more than the ship holds', () => {
    const travelling = firstState(
      '53',
      (s) => s.gamePhase === 'STAR_SYSTEM_HUB' && nextObjective(s).kind === 'TRAVEL_TO'
    );
    const drained = nextObjective({ ...travelling, currentEnergy: 0 });
    const wait = drained.kind === 'WAIT_FOR_ENERGY' ? drained : { needed: 0, seconds: 0 };
    expect(drained.kind).toBe('WAIT_FOR_ENERGY');
    expect(wait.needed).toBeGreaterThan(0);
    expect(wait.seconds).toBeGreaterThan(0);
  });

  it('scans the system when nothing is hinted and it is not scanned yet', () => {
    const everything = ELEMENTS.map((e) => e.atomicNumber);
    const blank = {
      ...hub,
      activeContracts: [],
      discoveredElementIds: everything,
      scannedSystemIds: [],
    };
    expect(nextObjective(blank)).toEqual({ kind: 'SCAN_SYSTEM' });
  });

  it('heads for the unscanned frontier when the system is scanned and nothing is hinted', () => {
    const everything = ELEMENTS.map((e) => e.atomicNumber);
    const scanned = {
      ...hub,
      activeContracts: [],
      discoveredElementIds: everything,
      scannedSystemIds: [hub.currentLocationId],
    };
    const objective = nextObjective(scanned);
    expect(objective).toMatchObject({ kind: 'TRAVEL_TO', reason: 'FRONTIER' });
  });

  it('prefers a pursuable contract destination over a Codex hint', () => {
    const withContract = firstStateAnySeed(
      (s) =>
        s.gamePhase === 'STAR_SYSTEM_HUB' &&
        deliverableHere(s) === undefined &&
        pursuableStops(s).some((stop) => stop.id !== s.currentLocationId)
    );
    const objective = nextObjective(withContract);
    const route = objective.kind === 'TRAVEL_TO' ? objective.reason : objective.kind;
    expect(['CONTRACT', 'WAIT_FOR_ENERGY']).toContain(route);
  });

  it('keeps the body objective while the probe lander runs, not a travel suggestion', () => {
    const orbiting = firstStateAnySeed(
      (s) => s.gamePhase === 'ORBITING_BODY' && nextObjective(s).kind === 'SCAN_BODY'
    );
    const scan = nextObjective(orbiting);
    const landerRun = {
      ...INITIAL_MINIGAMES,
      active: {
        kind: 'MINING_PROBE_LANDER',
        key: 'k',
        attempt: 1,
        traits: { cadence: 'IDLE', onBody: true, routeLocked: false, inTransitFamily: false },
      },
    } as const;
    const flying = nextObjective({ ...orbiting, gamePhase: 'MINIGAME', minigames: landerRun });
    expect(flying).toEqual(
      expect.objectContaining({
        kind: 'MINE',
        bodyId: scan.kind === 'SCAN_BODY' ? scan.bodyId : '',
      })
    );
  });

  it('keeps hint targets at the top of the ranking when no contract is pursuable', () => {
    const state = firstState(
      '259',
      (s) =>
        s.gamePhase === 'STAR_SYSTEM_HUB' &&
        s.activeContracts.length === 0 &&
        rankDestinations(s, 1, knownMapOf(s)).length > 0
    );
    const objective = nextObjective(state);
    const top = rankDestinations(state, 1)[0];
    const travelling = { kind: 'TRAVEL_TO', nodeId: top.nodeId, reason: 'CODEX_HINT' };
    expect(objective).toEqual(
      expect.toBeOneOf([
        travelling,
        expect.objectContaining({ kind: 'SCAN_BODY' }),
        expect.objectContaining({ kind: 'WAIT_FOR_ENERGY' }),
      ])
    );
  });
});

describe('nextObjective finance leg (P-02)', () => {
  const BROKE = -90; // two hours of runway against the -100 bankruptcy limit

  it('sells the biggest free stack at a port market when the runway is short', () => {
    const state = buildCopilotState({
      gamePhase: 'SPACEPORT_MARKET',
      credits: BROKE,
      cargo: { Fe: 5, Au: 2 },
    });
    expect(nextObjective(state)).toEqual({ kind: 'SELL_CARGO', symbol: 'Au', quantity: 2 });
  });

  it('travels to the nearest known port to sell when away from one and broke', () => {
    const state = buildCopilotState({
      currentLocationId: 'kepler-186',
      credits: BROKE,
      cargo: { Au: 2 },
    });
    expect(nextObjective(state)).toMatchObject({
      kind: 'TRAVEL_TO',
      nodeId: 'sol',
      reason: 'FINANCE',
    });
  });

  it('does not divert from discovery on a healthy runway away from a port', () => {
    const state = buildCopilotState({
      currentLocationId: 'kepler-186',
      cargo: { Au: 2 },
    });
    const objective = nextObjective(state);
    expect(objective.kind).not.toBe('SELL_CARGO');
    expect(objective.kind === 'TRAVEL_TO' && objective.reason === 'FINANCE').toBe(false);
  });

  it('moves to the next hinted body when the surface underfoot is exhausted', () => {
    const state = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol', 'kepler-186', 'sol-earth'],
      discoveredElementIds: [26, 6], // Fe and C: everything Earth offered
      universeBodies: {
        sol: [
          {
            id: 'sol-earth',
            systemId: 'sol',
            parentBodyId: null,
            kind: 'planet',
            name: 'Earth',
            safety: 'Safe',
            resourceHints: ['Fe'],
            minableElements: ['Fe', 'C'],
          },
          {
            id: 'sol-luna',
            systemId: 'sol',
            parentBodyId: 'sol-earth',
            kind: 'moon',
            name: 'Luna',
            safety: 'Safe',
            resourceHints: ['Sn'],
            minableElements: ['Sn'],
          },
        ],
      },
    });
    expect(nextObjective(state)).toEqual({
      kind: 'SCAN_BODY',
      bodyId: 'sol-luna',
      newSymbols: ['Sn'],
    });
  });
});

describe('visibleObjective (fog of war)', () => {
  it('lists only elements found on scanned bodies at the destination', () => {
    const base = createInitialGameState('next-strip-fog');
    const [nodeId, bodies] = Object.entries(base.universeBodies).find(([, list]) =>
      list.some((b) => b.minableElements.length > 0)
    ) ?? ['', []];
    const body = bodies.find((b) => b.minableElements.length > 0);
    const symbol = body?.minableElements[0] ?? 'H';
    const objective: Objective = {
      kind: 'TRAVEL_TO',
      nodeId,
      reason: 'CODEX_HINT',
      newSymbols: [symbol, 'Zz'],
      energyCost: 1,
    };
    expect(visibleObjective(base, objective)).toMatchObject({ newSymbols: [] });
    const scanned = { ...base, scannedBodyIds: [...base.scannedBodyIds, body?.id ?? ''] };
    expect(visibleObjective(scanned, objective)).toMatchObject({ newSymbols: [symbol] });
  });

  it('leaves non-travel objectives untouched', () => {
    const base = createInitialGameState('next-strip-fog-other');
    const objective: Objective = { kind: 'SCAN_SYSTEM' };
    expect(visibleObjective(base, objective)).toBe(objective);
  });
});

describe('bank loan hint', () => {
  const atPort = (overrides: Partial<GameState> = {}): GameState =>
    buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME', credits: 9, ...overrides });

  it('suggests taking a loan at a spaceport with a free slot and low credits', () => {
    expect(nextObjective(atPort()).kind).toBe('TAKE_LOAN');
    expect(nextObjective(atPort({ gamePhase: 'SPACEPORT_BANK' })).kind).toBe('TAKE_LOAN');
  });

  it('stays quiet when credits cover two hourly bills', () => {
    expect(nextObjective(atPort({ credits: 10 })).kind).not.toBe('TAKE_LOAN');
  });

  it('suggests a loan even with no cash at all, since the principal pays the bills', () => {
    expect(nextObjective(atPort({ credits: 0 })).kind).toBe('TAKE_LOAN');
    expect(nextObjective(atPort({ credits: -40 })).kind).toBe('TAKE_LOAN');
  });

  it('does not stack a loan while payments due next hour exceed the cash on hand', () => {
    const loan = {
      id: 'l0',
      offerId: 'sol-loan-1',
      systemId: 'sol',
      principalCredits: 240,
      interestRate: 0.1,
      termHours: 24,
      totalInterestCredits: 24,
      totalOwedCredits: 264,
      remainingPrincipalCredits: 240,
      interestPaidCredits: 0,
      hoursBilled: 0,
      secondsSinceLastBill: 3600,
      accruedSeconds: 3600,
      pendingLoanCredits: 0,
      takenAtElapsedSeconds: 0,
    };
    const strained = atPort({ credits: 9, activeLoans: [loan] });
    expect(nextObjective(strained).kind).not.toBe('TAKE_LOAN');
    const idle = atPort({
      credits: 9,
      maintenanceElapsedSeconds: 1800,
      activeLoans: [{ ...loan, secondsSinceLastBill: 0 }],
    });
    expect(nextObjective(idle).kind).toBe('TAKE_LOAN');
  });

  it('stays quiet away from a spaceport and at the loan cap', () => {
    expect(nextObjective(atPort({ gamePhase: 'STAR_SYSTEM_HUB' })).kind).not.toBe('TAKE_LOAN');
    const full = atPort({
      activeLoans: Array.from({ length: 5 }, (_, i) => ({
        id: `l${i}`,
        offerId: 'sol-loan-1',
        systemId: 'sol',
        principalCredits: 100,
        interestRate: 0.1,
        termHours: 24,
        totalInterestCredits: 10,
        totalOwedCredits: 110,
        remainingPrincipalCredits: 100,
        interestPaidCredits: 0,
        hoursBilled: 0,
        secondsSinceLastBill: 0,
        accruedSeconds: 0,
        pendingLoanCredits: 0,
        takenAtElapsedSeconds: 0,
      })),
    });
    expect(nextObjective(full).kind).not.toBe('TAKE_LOAN');
  });
});
