import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getProbeLaunchBlocker } from '@/engine/probeEngine';
import type { ProbeDirection } from '@/engine/probe.types';
import { omitKey } from '@/lib/records';
import { bigUniverse, play, replyOf } from '@/test/debugShellFixtures';

const START = bigUniverse();
const EDGES = START.universeEdges;
const PORT = Object.values(START.universeNodes).find(
  (node) => node.hasSpaceport && node.id !== 'sol'
);
const HIDDEN = Object.keys(START.universeNodes).find((id) => !START.revealedNodeIds.includes(id));
const CALM = EDGES.find((edge) => !edge.hasPirates);
const PIRATED = EDGES.find((edge) => edge.hasPirates);

function withFreighter(away: string): GameState {
  const game = play(START);
  game.say('debug new freighter');
  const bots = game.state().hackBots ?? [];
  return { ...game.state(), hackBots: bots.map((bot) => ({ ...bot, awayPortId: away })) };
}

const DIRECTIONS: readonly ProbeDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function withProbe(): GameState {
  const stocked = { ...START, probes: { ...START.probes, recon_mk1: 1 } };
  for (const systemId of Object.keys(START.universeNodes)) {
    const direction = DIRECTIONS.find(
      (each) =>
        getProbeLaunchBlocker({ ...stocked, currentLocationId: systemId }, 'recon_mk1', each) ===
        null
    );
    if (direction === undefined) continue;
    const game = play(stocked);
    game.say(`debug new probe at ${systemId} ${direction}`);
    return game.state();
  }
  throw new Error('test setup: no launchable bearing');
}

const COLONY = {
  bodyId: START.universeBodies.sol?.at(0)?.id ?? '',
  profitSharePct: 5,
  establishedAtElapsedSeconds: 0,
  totalProfitCr: 0,
};

const FAULTS: readonly (readonly [string, string, Partial<GameState>])[] = [
  ['lane-ids', 'used twice', { universeEdges: [...EDGES, ...EDGES.slice(0, 1)] }],
  [
    'lane-ends',
    'is not a system',
    {
      universeEdges: [
        ...EDGES,
        { id: 'e-bad', sourceId: 'sol', targetId: 'nowhere', distanceLY: 5, hasPirates: false },
      ],
    },
  ],
  [
    'lane-ends',
    'to itself',
    {
      universeEdges: [
        ...EDGES,
        { id: 'e-loop', sourceId: 'sol', targetId: 'sol', distanceLY: 5, hasPirates: false },
      ],
    },
  ],
  [
    'lane-lengths',
    'is 0 ly long',
    { universeEdges: EDGES.map((edge, at) => (at === 0 ? { ...edge, distanceLY: 0 } : edge)) },
  ],
  [
    'reachable',
    'cannot be reached from sol',
    {
      universeEdges: EDGES.filter(
        (edge) => edge.sourceId !== PORT?.id && edge.targetId !== PORT?.id
      ),
    },
  ],
  ['port-markets', 'no market', { portMarkets: omitKey(START.portMarkets, PORT?.id ?? '') }],
  ['discovery-ids', 'not a system', { revealedNodeIds: [...START.revealedNodeIds, 'nowhere'] }],
  ['discovery-ids', 'not a lane', { knownClearEdgeIds: ['no-such-lane'] }],
  ['discovery-order', 'scanned but not revealed', { scannedSystemIds: [HIDDEN ?? ''] }],
  ['discovery-order', 'visited but not revealed', { visitedSystemIds: [HIDDEN ?? ''] }],
  ['lane-intel', 'known as pirated but has no pirates', { knownPirateEdgeIds: [CALM?.id ?? ''] }],
  ['lane-intel', 'known as clear but has pirates', { knownClearEdgeIds: [PIRATED?.id ?? ''] }],
  [
    'lane-intel',
    'both pirated and clear',
    { knownPirateEdgeIds: [PIRATED?.id ?? ''], knownClearEdgeIds: [PIRATED?.id ?? ''] },
  ],
  ['ship-place', 'not a system', { currentLocationId: 'nowhere' }],
  ['ship-place', 'not a body', { selectedBodyId: 'no-body' }],
  ['active-route', 'not a chain of lanes', { activeRoute: [PORT?.id ?? '', 'nowhere'] }],
  [
    'colonies',
    'not a body',
    {
      colonies: [
        { bodyId: 'no-body', profitSharePct: 5, establishedAtElapsedSeconds: 0, totalProfitCr: 0 },
      ],
    },
  ],
  ['probes', 'recon_mk1 probes', { probes: { ...START.probes, recon_mk1: -1 } }],
  ['colonies', 'more than one colony', { colonies: [COLONY, COLONY] }],
  ['colonies', 'outside 1-25', { colonies: [{ ...COLONY, profitSharePct: 40 }] }],
  [
    'colonies',
    'not a body',
    {
      colonyEstablishments: [
        { bodyId: 'no-body', progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    },
  ],
  ['ship-numbers', 'is outside 0 to', { currentEnergy: START.maxEnergy + 5 }],
  ['ship-numbers', 'Credits read', { credits: Number.NaN }],
];

describe('debug check', () => {
  it('passes every check on a fresh sector', () => {
    const reply = replyOf('debug check', START);
    expect(reply).toContain('All 14 checks pass.');
    expect(reply).not.toContain('FAIL');
  });

  it.each(FAULTS)('fails %s when the game is broken (%s)', (id, text, fault) => {
    const row = replyOf('debug check', { ...START, ...fault })
      .split('\n')
      .find((line) => line.startsWith(`${id} ·`));
    expect(row).toContain('result=FAIL');
    expect(row).toContain(text);
    expect(
      replyOf('debug check then where result=FAIL then cat', { ...START, ...fault })
    ).toContain(text);
  });

  it('checks freighters that were spawned and reports a port that is not one', () => {
    expect(replyOf('debug check', play(START).state())).toContain('All 14 checks pass.');
    const bad = withFreighter('nowhere');
    expect(replyOf('debug check', bad)).toContain(
      'freighters · Freighters trade between real ports · result=FAIL'
    );
    expect(replyOf('debug check then where result=FAIL then cat', bad)).toContain(
      '“nowhere” is not a port'
    );
  });

  it('reports a freighter route that skips a lane, one that is missing and a repeated id', () => {
    const base = withFreighter('sol');
    const [bot] = base.hackBots ?? [];
    const skipping = { ...base, hackBots: [{ ...bot, route: [bot.homePortId, 'nowhere'] }] };
    expect(replyOf('debug check', skipping)).toContain('no lane joins');
    const lost = { ...base, hackBots: [{ ...bot, route: [] }] };
    expect(replyOf('debug check', lost)).toContain('has no route');
    const twice = { ...base, hackBots: [bot, bot] };
    expect(replyOf('debug check', twice)).toContain('freighter id');
  });

  it('reports a probe in flight at a system that is not there, and a repeated id', () => {
    const flying = withProbe();
    expect(replyOf('debug check', flying)).toContain('All 14 checks pass.');
    const [probe] = flying.activeProbes;
    const lost = { ...flying, activeProbes: [{ ...probe, currentNodeId: 'nowhere' }] };
    expect(replyOf('debug check', lost)).toContain(
      'probes · Probes are at real systems · result=FAIL'
    );
    const twice = { ...flying, activeProbes: [probe, probe] };
    expect(replyOf('debug check', twice)).toContain('probe id');
  });

  it('copes with a sector that has no systems at all', () => {
    const empty = { ...START, universeNodes: {}, universeEdges: [], universeBodies: {} };
    const saved = play(empty).say('debug check then where result=FAIL then cat then copy').copyText;
    expect(saved).toContain('The sector has no systems.');
  });

  it('says how many checks failed, and caps a long list of problems', () => {
    const edges = EDGES.map((edge) => ({ ...edge, distanceLY: 0 }));
    const reply = replyOf('debug check', { ...START, universeEdges: edges });
    expect(reply).toContain(
      '1 of 14 checks failed. Say "then where result=FAIL then cat" for every problem.'
    );
    const saved = play({ ...START, universeEdges: edges }).say(
      'debug check then where result=FAIL then cat then copy'
    ).copyText;
    expect(saved).toContain('problems: ' + String(edges.length));
    expect(saved).toContain('…and ' + String(edges.length - 50) + ' more.');
  });

  it('stays true after a tester changes lanes with debug commands', () => {
    const game = play({ ...START, knownClearEdgeIds: [CALM?.id ?? ''] });
    game.say(`debug new pirate on ${CALM?.id ?? ''}`);
    expect(game.say('debug check').reply).toContain('All 14 checks pass.');
    game.say(`debug rm pirate ${CALM?.id ?? ''}`);
    game.confirm();
    expect(game.say('debug validate').reply).toContain('All 14 checks pass.');
  });
});
