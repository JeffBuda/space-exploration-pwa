import { describe, it, expect } from 'vitest';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import type { ActiveProbe } from '@/engine/probe.types';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { advanceMiningTime, miningCycleSeconds } from '@/engine/mining';
import { FEATURE_REGISTRY } from '@/lib/featureFlags';
import { buildCopilotState } from '@/test/copilotFixture';
import { getCopilotActionPolicy } from './copilotActionPolicy';
import { planInfoCommand } from './copilotInfoPlanner';
import { planCopilotCommand } from './copilotPlanner';
import type { CopilotCardRow } from './copilotTypes';
import { parseCopilotCommand } from './shipCopilotParser';

/** Every phase, listed once. The Record type fails to compile if the engine adds a phase. */
const ALL_PHASES: Record<GamePhase, true> = {
  INSTALL_GATE: true,
  STAR_SYSTEM_HUB: true,
  SPACEPORT_WELCOME: true,
  SPACEPORT_MARKET: true,
  SPACEPORT_JOB_BOARD: true,
  SPACEPORT_BANK: true,
  IN_TRANSIT: true,
  PIRATE_LOSS: true,
  ORBITING_BODY: true,
  MINIGAME: true,
  LANDED_MINING: true,
  END_GAME: true,
};

const IRON = 'Fe';
const IRON_CYCLE = 30;

const LANDED: Partial<GameState> = {
  gamePhase: 'LANDED_MINING',
  currentLocationId: 'sol',
  selectedBodyId: 'sol-earth',
  miningElement: IRON,
  miningProgressSeconds: 0,
};

function statusRows(state: GameState): readonly CopilotCardRow[] {
  return planInfoCommand({ kind: 'status' }, state).reply.card?.rows ?? [];
}

function valueOf(rows: readonly CopilotCardRow[], label: string): string | undefined {
  return rows.find((row) => row.label === label)?.value;
}

describe('mining status', () => {
  it('the iron cycle is the 30 s the table below assumes', () => {
    expect(miningCycleSeconds(IRON)).toBe(IRON_CYCLE);
  });

  it.each([
    { progress: 0, nextUnit: '30s', percent: '0%', boundary: 'zero progress' },
    { progress: 15, nextUnit: '15s', percent: '50%', boundary: 'partial progress' },
    { progress: 29, nextUnit: '1s', percent: '96%', boundary: 'one second short' },
    { progress: 29.5, nextUnit: '1s', percent: '98%', boundary: 'half a second short rounds up' },
    { progress: 30, nextUnit: '0s', percent: '100%', boundary: 'completion, clamped at zero' },
  ])(
    'at $boundary (progress $progress s) the next unit is in $nextUnit and the cycle is $percent',
    ({ progress, nextUnit, percent }) => {
      const rows = statusRows(buildCopilotState({ ...LANDED, miningProgressSeconds: progress }));
      expect(valueOf(rows, 'Next unit in')).toBe(nextUnit);
      expect(valueOf(rows, 'Cycle progress')).toBe(percent);
    }
  );

  it('names the element, the location and the quantity already in cargo', () => {
    const rows = statusRows(buildCopilotState({ ...LANDED, cargo: { [IRON]: 3, C: 9 } }));
    expect(valueOf(rows, 'Location')).toBe('Sol › Earth');
    expect(valueOf(rows, 'Element')).toBe('Iron (Fe), common');
    expect(valueOf(rows, 'In cargo')).toBe('Fe × 3');
  });

  it('a completed cycle adds one unit and resets the progress to zero', () => {
    const almostDone = buildCopilotState({ ...LANDED, miningProgressSeconds: 29.5 });
    const completed = advanceMiningTime(almostDone, 0.5);
    const rows = statusRows(completed);
    expect(completed.cargo[IRON]).toBe(1);
    expect(valueOf(rows, 'In cargo')).toBe('Fe × 1');
    expect(valueOf(rows, 'Next unit in')).toBe('30s');
    expect(valueOf(rows, 'Cycle progress')).toBe('0%');
  });

  it('says so when no element is chosen, and lists what the body offers', () => {
    const rows = statusRows(buildCopilotState({ ...LANDED, miningElement: null }));
    expect(valueOf(rows, 'Element')).toBe(
      'None selected. Say "mine <element>". Minable here: Fe, C.'
    );
    expect(valueOf(rows, 'Next unit in')).toBeUndefined();
  });
});

describe('status by phase', () => {
  const HOP = {
    fromNodeId: 'sol',
    toNodeId: 'kepler-186',
    remainingSeconds: 30,
    totalSeconds: 120,
    energyCost: 3,
  };

  const PROBE: ActiveProbe = {
    id: 'probe-1',
    tierId: 'recon',
    direction: 'NE',
    originNodeId: 'sol',
    currentNodeId: 'sol',
    legToNodeId: 'ghost',
    legEdgeId: 'e-sol-ghost',
    legDistanceLY: 2,
    legRemainingSeconds: 12,
    remainingRangeLY: 10,
    visitedNodeIds: ['sol'],
    discoveredCount: 0,
  };

  it.each<{
    name: string;
    state: Partial<GameState>;
    expects: Record<string, string>;
    absent: readonly string[];
  }>([
    {
      name: 'the star system hub shows the system and the route',
      state: { gamePhase: 'STAR_SYSTEM_HUB' },
      expects: { Location: 'Sol', Route: 'None plotted' },
      absent: ['Next unit in', 'Orbital scan', 'Destination'],
    },
    {
      name: 'a spaceport shows the route too',
      state: { gamePhase: 'SPACEPORT_WELCOME' },
      expects: { Location: 'Sol', Route: 'None plotted' },
      absent: ['Next unit in'],
    },
    {
      name: 'transit shows the destination, progress and time left',
      state: { gamePhase: 'IN_TRANSIT', activeHop: HOP },
      expects: {
        Location: 'In transit',
        Destination: 'Kepler-186',
        Progress: '75%',
        'Time left': '30s',
      },
      absent: ['Next unit in', 'Element'],
    },
    {
      name: 'orbit shows the body and the pending scan',
      state: {
        gamePhase: 'ORBITING_BODY',
        selectedBodyId: 'sol-earth',
      },
      expects: {
        Location: 'Sol › Earth',
        'Orbital scan': 'Not scanned yet. Say "scan" to run the Orbital Planet Scanr.',
      },
      absent: ['Route', 'Element'],
    },
    {
      name: 'a finished orbital scan says it is complete',
      state: {
        gamePhase: 'ORBITING_BODY',
        selectedBodyId: 'sol-earth',
        scannedBodyIds: ['sol-earth'],
      },
      expects: { 'Orbital scan': 'Complete. Say "land" to start the landing run.' },
      absent: [],
    },
    {
      name: 'a landing run shows no countdown rows',
      state: { gamePhase: 'MINIGAME', selectedBodyId: 'sol-earth' },
      expects: { Screen: 'Minigame' },
      absent: ['Descent', 'Orbital scan'],
    },
    {
      name: 'a minigame on screen names the game and says the d100 assist is available',
      state: {
        gamePhase: 'MINIGAME',
        minigames: {
          ...INITIAL_MINIGAMES,
          active: { kind: 'ORBITAL_PLANET_SCANR', key: 'k', attempt: 1 },
        },
      },
      expects: {
        Minigame: 'Orbital Planet Scanr (ORBITAL_PLANET_SCANR)',
        'd100 assist': 'Available. Say "roll" to take it instead of playing.',
      },
      absent: ['Result'],
    },
    {
      name: 'a held minigame result says how to settle it, with no d100 assist left to take',
      state: {
        gamePhase: 'MINIGAME',
        minigames: {
          ...INITIAL_MINIGAMES,
          active: { kind: 'ORBITAL_PLANET_SCANR', key: 'k', attempt: 1 },
          pendingResult: {
            result: { kind: 'ORBITAL_PLANET_SCANR', context: '', won: true, finalMode: 'ASSIST' },
            outcome: { assisted: true },
          },
        },
      },
      expects: { Result: 'Held. Say "acknowledge result" to settle it.' },
      absent: ['d100 assist'],
    },
    {
      name: 'a probe in flight shows its heading and time to the next system, never its target',
      state: { gamePhase: 'STAR_SYSTEM_HUB', activeProbes: [PROBE] },
      expects: { 'In flight': 'Recon Probe NE, next system in 12s' },
      absent: [],
    },
  ])('$name', ({ state, expects, absent }) => {
    const rows = statusRows(buildCopilotState(state));
    for (const [label, value] of Object.entries(expects)) {
      expect(valueOf(rows, label), label).toBe(value);
    }
    for (const label of absent) {
      expect(valueOf(rows, label), label).toBeUndefined();
    }
    expect(JSON.stringify(rows)).not.toContain('Ghost');
  });

  it.each(Object.keys(ALL_PHASES) as GamePhase[])(
    'the %s screen names its own label and carries no activity rows',
    (phase) => {
      const state = buildCopilotState({ gamePhase: phase });
      const rows = statusRows(state);
      expect(valueOf(rows, 'Screen')).toBe(FEATURE_REGISTRY.screens[phase].label);
      expect(valueOf(rows, 'Next unit in')).toBeUndefined();
      expect(valueOf(rows, 'Destination')).toBeUndefined();
    }
  );
});

describe('status is read-only', () => {
  it.each(Object.keys(ALL_PHASES) as GamePhase[])(
    'in %s it proposes nothing, changes nothing and has no effect',
    (phase) => {
      const state = buildCopilotState({ gamePhase: phase });
      const proposal = parseCopilotCommand('status', state);
      expect(proposal).not.toBeNull();
      if (!proposal?.command) throw new Error('status should resolve to a command');
      expect(getCopilotActionPolicy(proposal)).toBe('read-only');
      const plan = planCopilotCommand(proposal.command, state);
      expect(plan.actions).toEqual([]);
      expect(plan.effect).toBeNull();
      expect(plan.blocked).toBeNull();
    }
  );
});
