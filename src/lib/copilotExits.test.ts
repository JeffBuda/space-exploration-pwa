/**
 * The `exits` read and the state-audit commands: every phase must name at least one
 * way out, the sub-states that gate the exits must change the list, and the
 * END_GAME / Cargo Snag / load-route / abort commands must plan the exact engine
 * actions the buttons dispatch. See docs/starbot/STATE_COMMAND_AUDIT.md.
 */
import { describe, expect, it } from 'vitest';
import { bankruptcyOutcome, codexVictoryOutcome } from '@/engine/financials';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';
import { exitsFor, planExits } from './copilotExits';
import { planCopilotCommand } from './copilotPlanner';
import { parseCopilotCommand } from './shipCopilotParser';

const SCANNED_EARTH = { selectedBodyId: 'sol-earth', scannedBodyIds: ['sol-earth'] } as const;

function says(state: GameState): readonly string[] {
  return exitsFor(state).map((exit) => exit.say);
}

function landingRun(): GameState {
  const orbiting = buildCopilotState({ gamePhase: 'ORBITING_BODY', ...SCANNED_EARTH });
  return gameReducer(orbiting, { type: 'APPROACH_LANDING' });
}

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

describe('every phase names a way out', () => {
  const STATES: Record<GamePhase, GameState> = {
    INSTALL_GATE: buildCopilotState({ gamePhase: 'INSTALL_GATE' }),
    STAR_SYSTEM_HUB: buildCopilotState(),
    SPACEPORT_WELCOME: buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' }),
    SPACEPORT_MARKET: buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' }),
    SPACEPORT_JOB_BOARD: buildCopilotState({ gamePhase: 'SPACEPORT_JOB_BOARD' }),
    SPACEPORT_BANK: buildCopilotState({ gamePhase: 'SPACEPORT_BANK' }),
    IN_TRANSIT: buildCopilotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: 'kepler-186', remainingSeconds: 30, energyCost: 5 },
    }),
    PIRATE_LOSS: buildCopilotState({ gamePhase: 'PIRATE_LOSS' }),
    ORBITING_BODY: buildCopilotState({ gamePhase: 'ORBITING_BODY', ...SCANNED_EARTH }),
    MINIGAME: landingRun(),
    LANDED_MINING: buildCopilotState({ gamePhase: 'LANDED_MINING', ...SCANNED_EARTH }),
    END_GAME: buildCopilotState({ gamePhase: 'END_GAME', endGameOutcome: codexVictoryOutcome() }),
  };

  it.each(Object.entries(STATES))('%s lists at least one exit phrase', (_phase, state) => {
    expect(exitsFor(state).length).toBeGreaterThan(0);
    expect(planExits(state).reply.text).toContain('Say "');
  });

  it('names the screen, the system and tappable prompts', () => {
    const plan = planExits(buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' }));
    expect(plan.reply.text).toContain('spaceport');
    expect(plan.reply.text).toContain('Sol');
    expect(plan.reply.quickPrompts?.length).toBeGreaterThan(0);
  });
});

describe('sub-states gate the exits', () => {
  it('orbiting an unscanned body offers scan, not land; scanned offers land, not scan', () => {
    const unscanned = buildCopilotState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'sol-earth',
    });
    expect(says(unscanned)).toContain('scan');
    expect(says(unscanned)).not.toContain('land');
    expect(says(buildCopilotState({ gamePhase: 'ORBITING_BODY', ...SCANNED_EARTH }))).toContain(
      'land'
    );
  });

  it('warp is listed only with a plotted, affordable route; port only with a spaceport', () => {
    expect(says(buildCopilotState())).not.toContain('warp');
    expect(says(buildCopilotState({ activeRoute: ['kepler-186'] }))).toContain('warp');
    expect(
      says(buildCopilotState({ activeRoute: ['kepler-186'], currentEnergy: 0 }))
    ).not.toContain('warp');
    const noPort = buildCopilotState({ currentLocationId: 'kepler-186' });
    expect(says(noPort)).not.toContain('port');
  });

  it('a live ambush offers roll and abort; a held result offers only acknowledge, to its destination', () => {
    expect(says(ambushRun())).toEqual(expect.arrayContaining(['roll', 'abort']));
    const held = gameReducer(landingRun(), { type: 'MINIGAME_ABORT' });
    const exits = exitsFor(held);
    expect(exits.map((exit) => exit.say)).toEqual(['acknowledge result']);
    expect(exits[0]?.to).toContain('Orbiting');
  });

  it('victory lists continue endless and new run; bankruptcy lists only new run', () => {
    const victory = buildCopilotState({
      gamePhase: 'END_GAME',
      endGameOutcome: codexVictoryOutcome(),
    });
    expect(says(victory)).toEqual(expect.arrayContaining(['continue endless', 'new run']));
    const bankrupt = buildCopilotState({
      gamePhase: 'END_GAME',
      endGameOutcome: bankruptcyOutcome(),
    });
    expect(says(bankrupt)).toEqual(['new run']);
    expect(planExits(bankrupt).reply.text).toContain('bankruptcy');
  });

  it('landed with no element selected offers takeoff and mine, but no wait cycle', () => {
    const landed = buildCopilotState({ gamePhase: 'LANDED_MINING', ...SCANNED_EARTH });
    expect(says(landed)).toEqual(expect.arrayContaining(['take off', 'mine <element>']));
    expect(says(landed)).not.toContain('wait');
  });
});

describe('the audit commands plan the reducer actions', () => {
  it('continue endless plans CONTINUE_ENDLESS_MODE only from a victory', () => {
    const victory = buildCopilotState({
      gamePhase: 'END_GAME',
      endGameOutcome: codexVictoryOutcome(),
    });
    expect(planCopilotCommand({ kind: 'continue_endless' }, victory).actions).toEqual([
      { type: 'CONTINUE_ENDLESS_MODE' },
    ]);
    const bankrupt = buildCopilotState({
      gamePhase: 'END_GAME',
      endGameOutcome: bankruptcyOutcome(),
    });
    const refused = planCopilotCommand({ kind: 'continue_endless' }, bankrupt);
    expect(refused.blocked).toContain('bankruptcy');
    expect(refused.actions).toEqual([]);
    expect(
      planCopilotCommand({ kind: 'continue_endless' }, buildCopilotState()).blocked
    ).not.toBeNull();
  });

  it('new run plans RESET_NEW_RUN only from END_GAME', () => {
    const victory = buildCopilotState({
      gamePhase: 'END_GAME',
      endGameOutcome: codexVictoryOutcome(),
    });
    expect(planCopilotCommand({ kind: 'new_run' }, victory).actions).toEqual([
      { type: 'RESET_NEW_RUN' },
    ]);
    expect(planCopilotCommand({ kind: 'new_run' }, buildCopilotState()).blocked).not.toBeNull();
  });

  it('play cargo snag starts the minigame only from the spaceport concourse', () => {
    const welcome = buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' });
    expect(planCopilotCommand({ kind: 'play_cargo_snag' }, welcome).actions).toEqual([
      { type: 'START_MINIGAME', payload: { kind: 'CARGO_SNAG' } },
    ]);
    expect(
      planCopilotCommand({ kind: 'play_cargo_snag' }, buildCopilotState()).blocked
    ).not.toBeNull();
  });

  it('abort gives up a non-landing minigame as a held loss', () => {
    const plan = planCopilotCommand({ kind: 'abort' }, ambushRun());
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'MINIGAME_ABORT' }]);
    expect(plan.reply.text).toContain('acknowledge result');
  });

  it('load route refuses without a saved course and plans LOAD_ROUTE_SLOT with one', () => {
    expect(planCopilotCommand({ kind: 'load_route' }, buildCopilotState()).blocked).toContain(
      'No saved course'
    );
    const saved = buildCopilotState({ routeSlots: { 'saved-course': ['kepler-186'] } });
    expect(planCopilotCommand({ kind: 'load_route' }, saved).actions).toEqual([
      { type: 'LOAD_ROUTE_SLOT' },
    ]);
  });

  it('the pirate toll prices the hop destination, not the departure system', () => {
    const base = buildCopilotState({ gamePhase: 'PIRATE_LOSS' });
    const state: GameState = {
      ...base,
      universeNodes: {
        ...base.universeNodes,
        sol: { ...base.universeNodes.sol, hasSpaceport: false },
        'kepler-186': { ...base.universeNodes['kepler-186'], hasSpaceport: true },
      },
      activeHop: { fromNodeId: 'sol', toNodeId: 'kepler-186', remainingSeconds: 0, energyCost: 5 },
    };
    expect(planCopilotCommand({ kind: 'continue' }, state).actions).toEqual([
      { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: { destinationHasSpaceport: true } },
    ]);
  });

  it('wait recharges at the job board like the other idle screens', () => {
    const board = buildCopilotState({ gamePhase: 'SPACEPORT_JOB_BOARD', currentEnergy: 10 });
    const plan = planCopilotCommand({ kind: 'wait' }, board);
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]?.type).toBe('TICK');
  });
});

describe('the new phrases parse to the new kinds, and questions do not run them', () => {
  it.each([
    ['exits', 'exits'],
    ['where can i go', 'exits'],
    ['continue endless', 'continue_endless'],
    ['new run', 'new_run'],
    ['play cargo snag', 'play_cargo_snag'],
    ['load route', 'load_route'],
    ['give up', 'abort'],
  ])('%s parses as %s', (input, kind) => {
    expect(parseCopilotCommand(input, buildCopilotState())?.command?.kind).toBe(kind);
  });

  it('a question about continuing endless does not continue', () => {
    const victory = buildCopilotState({
      gamePhase: 'END_GAME',
      endGameOutcome: codexVictoryOutcome(),
    });
    const proposal = parseCopilotCommand('can i continue endless', victory);
    const plan = proposal?.command ? planCopilotCommand(proposal.command, victory) : null;
    expect(plan?.actions ?? []).toEqual([]);
  });
});
