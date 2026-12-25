import { describe, expect, it } from 'vitest';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { createSeededHackBot } from '@/engine/hackBotTemplates';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';
import { expectNoNpcWord } from '@/test/noNpcCopy';
import { resolveDebugLine } from './copilotDebugParser';
import { planCopilotCommand } from './copilotPlanner';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';

const NOW_MS = new Date(2026, 11, 11, 15, 5).getTime();
const DRAW = (): number => 0.5;

function ghostBody(id: string, name: string, minable: readonly string[]): CelestialBody {
  return {
    id,
    systemId: 'ghost',
    parentBodyId: null,
    kind: 'planet',
    name,
    safety: 'Safe',
    resourceHints: minable,
    minableElements: minable,
  };
}

/** The mini sector, with bodies in `ghost`, a system the ship has never revealed. */
function sector(overrides: Partial<GameState> = {}): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeBodies: {
      ...base.universeBodies,
      ghost: [
        ghostBody('ghost-1', 'Ghost Prime', ['Au', 'Fe']),
        ghostBody('ghost-2', 'Ghost Two', ['C']),
      ],
    },
    ...overrides,
  });
}

function freighter(overrides: Partial<HackBotRecord>): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter One',
      archetype: 'arbitrage',
      seqId: 1,
      route: ['sol', 'tesla'],
      firstTurnAtSeconds: 0,
      homePortId: 'sol',
      awayPortId: 'tesla',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    }),
    ...overrides,
  };
}

function say(input: string, state: GameState = sector()) {
  return submitCopilotInput(EMPTY_COPILOT_SESSION, input, state, NOW_MS, DRAW);
}

function replyOf(input: string, state: GameState = sector()): string {
  return say(input, state)
    .session.messages.filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');
}

describe('which lines are debug lines', () => {
  it.each([
    ['debug freighters', 'debug_freighters'],
    ['debug list freighters', 'debug_freighters'],
    ['Debug bots', 'debug_freighters'],
    ['debug colonies', 'debug_colonies'],
    ['debug which systems have colonies?', 'debug_colonies'],
    ['debug', 'debug_help'],
    ['debug help', 'debug_help'],
  ])('reads "%s" as %s', (input, kind) => {
    expect(parseCopilotCommand(input, sector())?.command).toMatchObject({ kind });
  });

  it.each(['debugging the mining run', 'how do i debug this', 'is debug mode on'])(
    'leaves "%s" to the ordinary parser',
    (input) => {
      expect(resolveDebugLine(input, sector())).toBeNull();
    }
  );
});

describe('debug find <element>', () => {
  it.each(['debug find gold', 'debug systems with gold', 'debug where is Au', 'debug list gold'])(
    'reads "%s" as gold',
    (input) => {
      expect(parseCopilotCommand(input, sector())?.command).toEqual({
        kind: 'debug_find_element',
        symbol: 'Au',
      });
    }
  );

  it('lists a system the ship has never revealed, with its id and bodies', () => {
    const text = replyOf('debug find gold');
    expect(text).toContain('Gold (Au) is minable in 1 system');
    expect(text).toContain('Ghost (ghost): Ghost Prime');
    expect(text).not.toContain('Ghost Two');
  });

  it('says so when no system has the element', () => {
    expect(replyOf('debug find uranium')).toContain('No system has Uranium (U) to mine.');
  });

  it('asks for an element, and refuses a word that is not one', () => {
    expect(replyOf('debug find')).toContain('Which element?');
    expect(replyOf('debug find zzzzzzqq')).toContain("couldn't find an element");
  });

  it('is a read: it asks nothing and changes nothing', () => {
    const step = say('debug find iron');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });
});

describe('debug freighters', () => {
  const docked = freighter({ id: 'bot-1', nodeId: 'sol', hijacked: true });
  const flying = freighter({
    id: 'bot-2',
    name: 'Freighter Two',
    seqId: 2,
    nodeId: 'kepler-186',
    leg: { toNodeId: 'ghost', arriveAtSeconds: 125 },
  });

  it('names every freighter with the id of each system it is at or between', () => {
    const text = replyOf(
      'debug freighters',
      sector({ hackBots: [docked, flying], elapsedSeconds: 5 })
    );
    expect(text).toContain('2 freighters:');
    expect(text).toContain('- Freighter One [hacked]: docked at Sol (sol)');
    expect(text).toContain(
      '- Freighter Two: flying Kepler-186 (kepler-186) -> Ghost (ghost), arrives in 2m'
    );
    expect(text).toContain('debug move <id>');
    expectNoNpcWord(text);
  });

  it('says so when there are none', () => {
    expect(replyOf('debug freighters')).toContain('There are no freighters.');
  });
});

describe('debug colonies', () => {
  it('lists the systems that have a colony, with the body and its share', () => {
    const state = sector({
      colonies: [
        {
          bodyId: 'ghost-1',
          profitSharePct: 7,
          establishedAtElapsedSeconds: 0,
          totalProfitCr: 0,
        },
      ],
      colonyEstablishments: [
        {
          bodyId: 'sol-earth',
          progressSeconds: 10,
          establishedAtElapsedSeconds: 0,
        },
      ],
    });
    const text = replyOf('debug colonies', state);
    expect(text).toContain('2 systems with a colony:');
    expect(text).toContain('- Ghost (ghost): Ghost Prime (ghost-1, 7% profit share)');
    expect(text).toContain('- Sol (sol): Earth (sol-earth, being established)');
  });

  it('lists every build under way as being established', () => {
    const state = sector({
      colonyEstablishments: [
        { bodyId: 'sol-earth', progressSeconds: 10, establishedAtElapsedSeconds: 0 },
        { bodyId: 'ghost-1', progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    });
    const text = replyOf('debug colonies', state);
    expect(text).toContain('Earth (sol-earth, being established)');
    expect(text).toContain('Ghost Prime (ghost-1, being established)');
  });

  it('says so when no system has one', () => {
    expect(replyOf('debug colonies')).toContain('No system has a colony yet.');
  });
});

describe('debug move', () => {
  it.each([
    ['debug move ghost', 'ghost'],
    ['debug move to Kepler-186', 'kepler-186'],
    ['debug teleport tesla', 'tesla'],
    ['debug move player to ghost', 'ghost'],
    ['debug move earth', 'sol-earth'],
    ['debug move luna in sol', 'sol-luna'],
    ['debug move Ghost Two at ghost', 'ghost-2'],
    ['debug move sol-luna', 'sol-luna'],
  ])('reads "%s" as a move to %s', (input, placeId) => {
    expect(parseCopilotCommand(input, sector())?.command).toEqual({ kind: 'debug_move', placeId });
  });

  it('runs at once and carries the ship to a system it has never revealed', () => {
    const state = sector();
    const step = say('debug move ghost', state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([{ type: 'DEBUG_MOVE_PLAYER', payload: { placeId: 'ghost' } }]);
    const moved = step.actions.reduce(gameReducer, state);
    expect(moved.currentLocationId).toBe('ghost');
    expect(moved.revealedNodeIds).toContain('ghost');
  });

  it('puts the ship in orbit of a body named with its system', () => {
    const state = sector();
    const moved = say('debug move ghost two in ghost', state).actions.reduce(gameReducer, state);
    expect(moved.gamePhase).toBe('ORBITING_BODY');
    expect(moved.selectedBodyId).toBe('ghost-2');
    expect(moved.currentLocationId).toBe('ghost');
  });

  it('tells the player where it went and that the run is marked', () => {
    const text = replyOf('debug move earth');
    expect(text).toContain('Moved to Earth (sol-earth) in Sol (sol), in orbit.');
    expect(text).toContain('marked as using debug commands');
  });

  it('asks where when no place is given', () => {
    expect(replyOf('debug move')).toContain('Where to?');
    expect(replyOf('debug move to the')).toContain('No system or body matches');
  });

  it('never teleports on a typo: it suggests the place instead', () => {
    const step = say('debug move keplr-186');
    expect(step.actions).toEqual([]);
    expect(replyOf('debug move keplr-186')).toContain('Did you mean Kepler-186 (kepler-186)?');
  });

  it('asks for an id when a name fits several places', () => {
    const base = sector();
    const state = sector({
      universeNodes: {
        ...base.universeNodes,
        'kepler-22': { ...base.universeNodes['kepler-186'], id: 'kepler-22', name: 'Kepler-22' },
      },
    });
    const text = replyOf('debug move kepler', state);
    expect(text).toContain('matches several places');
    expect(text).toContain('Kepler-186 (kepler-186)');
    expect(text).toContain('Kepler-22 (kepler-22)');
  });

  it('refuses where the ship cannot be lifted, and where it already is', () => {
    const install = planCopilotCommand(
      { kind: 'debug_move', placeId: 'ghost' },
      sector({ gamePhase: 'INSTALL_GATE' })
    );
    expect(install.blocked).toContain('cannot be moved from here');
    const here = planCopilotCommand({ kind: 'debug_move', placeId: 'sol' }, sector());
    expect(here.blocked).toBe('You are already at Sol (sol).');
    const orbiting = planCopilotCommand(
      { kind: 'debug_move', placeId: 'sol-earth' },
      sector({ gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol-earth' })
    );
    expect(orbiting.blocked).toContain('You are already at Earth');
  });

  it('is never run by a question, a negation or a condition', () => {
    for (const input of [
      'can you debug move ghost?',
      "don't debug move ghost",
      'if i have energy debug move ghost',
    ]) {
      expect(say(input).actions, input).toEqual([]);
    }
  });
});

describe('debug help', () => {
  it('lists the four debug commands', () => {
    const text = replyOf('debug help');
    for (const phrase of ['debug freighters', 'debug colonies', 'debug find', 'debug move']) {
      expect(text).toContain(phrase);
    }
  });
});
