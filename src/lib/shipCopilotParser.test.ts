/**
 * Ship Co-Pilot parser: noise stripping, fuzzy scoping, confirmation words, route /
 * telemetry commands and the phase / Energy / Credits guards. Every executable plan
 * is also run through the real reducer to prove it does what its summary says.
 */
import { describe, it, expect } from 'vitest';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { miningCycleSeconds } from '@/engine/mining';
import { DISCOVERY_CONSTANTS } from '@/engine/starMapDiscovery';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { deepFreeze } from '@/test/deepFreeze';
import { MINIGAME_DEFS } from '@/minigames';
import { getPortMarket } from '@/lib/market';
import { ELEMENTS } from '@/lib/elements';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { isUndockGateTriggered } from '@/engine/gameStateMachine.minigames';
import { applyActions } from './copilotPlanSupport';
import { copilotLogFileName } from './copilotInfoPlanner';
import { planCopilotCommand } from './copilotPlanner';
import {
  parseConfirmation,
  parseCopilotCommand,
  type ParsedCopilotProposal,
} from './shipCopilotParser';

function parse(input: string, state: GameState = buildCopilotState()): ParsedCopilotProposal {
  const proposal = parseCopilotCommand(input, state);
  if (!proposal) throw new Error(`"${input}" was not recognized`);
  return proposal;
}

/** Parse, plan against `state`, and run the plan's actions through the reducer. */
function run(input: string, state: GameState = buildCopilotState()) {
  const proposal = parse(input, state);
  if (!proposal.command) throw new Error(proposal.rejection ?? 'no command');
  const plan = planCopilotCommand(proposal.command, state);
  return { proposal, plan, next: applyActions(state, plan.actions) };
}

const HUB_AT_KEPLER = { currentLocationId: 'kepler-186' } as const;

/** Hawking revealed with a planet "Hawking c" and its moon "Hawking c-1". */
function hawkingState(): GameState {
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
}

/** A docked state whose next undock attempt is not password-gated (the gate is seeded per attempt). */
function ungatedDocked(): GameState {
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
}

describe('noise stripping', () => {
  it('drops greetings, polite filler and articles around a command', () => {
    const proposal = parse(
      'Hey there! Could you please select the Kepler-186 system for me? Thanks!'
    );
    expect(proposal.command).toEqual({ kind: 'select', systemId: 'kepler-186' });
    expect(proposal.summary).toBe('Plot route to Kepler-186 — 1 hop, 3 EN');
    expect(proposal.rejection).toBeNull();
  });

  it('ignores sentences and words that hold no command verb', () => {
    const proposal = parse('blah blah blorp. Yo, what a day! status');
    expect(proposal.command).toEqual({ kind: 'status' });
    expect(proposal.clause).toBe('status');
    // A trailing unknown word on a subjectless command is a target attempt, not noise.
    const stray = parse('blah blah blorp. Yo, what a day! status lol');
    expect(stray.command).toBeNull();
    expect(stray.rejection).toBe('Unknown or unrevealed target "lol".');
    expect(stray.clause).toBe('status lol');
  });

  it('uses the first clause that holds a command verb', () => {
    expect(parse('cargo; energy').command).toEqual({ kind: 'cargo' });
    expect(parse('hello\nwhere am I').command).toEqual({ kind: 'location' });
  });

  it('strips "can you / would you / thank you" and "a / an / the"', () => {
    expect(parse('Would you tell me about the Tesla system, thank you').command).toEqual({
      kind: 'info',
      systemId: 'tesla',
    });
  });

  it('returns null, without touching state, when nothing is a command', () => {
    const state = deepFreeze(buildCopilotState());
    expect(parseCopilotCommand('hello there, nice weather', state)).toBeNull();
    expect(parseCopilotCommand('', state)).toBeNull();
    expect(parseCopilotCommand('thanks!!!', state)).toBeNull();
  });
});

describe('confirmation words', () => {
  it.each(['yes', 'y', 'Confirm', 'ok', 'Yes please!', 'okay.'])('%s confirms', (word) => {
    expect(parseConfirmation(word)).toBe('confirm');
  });

  it.each(['no', 'n', 'cancel', 'abort', 'No thanks.'])('%s cancels', (word) => {
    expect(parseConfirmation(word)).toBe('cancel');
  });

  it('is neither for anything else', () => {
    expect(parseConfirmation('select sol')).toBeNull();
    expect(parseConfirmation('yes select sol')).toBeNull();
    expect(parseConfirmation('')).toBeNull();
  });
});

describe('fuzzy matching is scoped to what the player may know', () => {
  it('matches revealed systems by id, name, prefix, spacing and typo', () => {
    for (const text of ['kepler-186', 'KEPLER 186', 'kepler186', 'kep', 'keplr-186']) {
      expect(parse(`select ${text}`).command, text).toEqual({
        kind: 'select',
        systemId: 'kepler-186',
      });
    }
  });

  it('never resolves a system that has not been revealed', () => {
    const proposal = parse('select ghost');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toBe(
      "“ghost” isn't on my known charts. I know: Sol, Kepler-186, Tesla."
    );
  });

  it('asks which one when a prefix is ambiguous', () => {
    const state = buildCopilotState();
    const crowded = buildCopilotState({
      universeNodes: {
        ...state.universeNodes,
        'kepler-452': {
          ...state.universeNodes['kepler-186'],
          id: 'kepler-452',
          name: 'Kepler-452',
        },
      },
      revealedNodeIds: [...state.revealedNodeIds, 'kepler-452'],
    });
    const proposal = parse('select kepler', crowded);
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain('matches several known systems');
    expect(proposal.rejection).toContain('Kepler-186, Kepler-452');
  });

  it('asks for a system when none is named', () => {
    expect(parse('select').rejection).toContain('Which system?');
  });

  it.each(['orbit, Hawking C – one', 'orbit hawking c one', 'orbit hawking c 1'])(
    'resolves the dictated target "%s" to Hawking c-1',
    (input) => {
      expect(parse(input, hawkingState()).command).toEqual({
        kind: 'orbit',
        bodyId: 'hawking:p1:m0',
      });
    }
  );

  it('reads spoken quantities in trade and wait commands (US-CP-01)', () => {
    expect(parse('buy one iron').command).toEqual({ kind: 'buy', symbol: 'Fe', quantity: 1 });
    expect(parse('buy one nitrogen').command).toEqual({
      kind: 'buy',
      symbol: 'N',
      quantity: 1,
    });
    expect(parse('wait two hundred seconds').command).toEqual({ kind: 'wait', seconds: 200 });
    expect(parse('wait two minutes').command).toEqual({ kind: 'wait', seconds: 120 });
  });

  it('matches only bodies of the current system', () => {
    expect(parse('orbit luna').command).toEqual({ kind: 'orbit', bodyId: 'sol-luna' });
    expect(parse('orbit the planet earth').command).toEqual({ kind: 'orbit', bodyId: 'sol-earth' });
    expect(parse('orbit zzzz').rejection).toContain('known body matching “zzzz”');
    expect(parse('orbit').rejection).toContain('Bodies here: Earth, Luna');
    const away = parse('orbit luna', buildCopilotState(HUB_AT_KEPLER));
    expect(away.command).toEqual({ kind: 'orbit', bodyId: 'sol-luna' });
    expect(away.rejection).toBe('Luna is in Sol, not here. Plot a route there first.');
  });

  const LANDED_SOL = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });

  it('matches elements by symbol, name, prefix and typo', () => {
    expect(parse('mine Fe').command).toEqual({ kind: 'mine', symbol: 'Fe' });
    expect(parse('mine iron').command).toEqual({ kind: 'mine', symbol: 'Fe' });
    expect(parse('mine carbn').command).toEqual({ kind: 'mine', symbol: 'C' });
    expect(parse('mine sulf').command).toEqual({ kind: 'mine', symbol: 'S' });
    expect(parse('mine in').command).toEqual({ kind: 'mine', symbol: 'In' });
  });

  it('reports ambiguous and unknown elements', () => {
    expect(parse('mine cal').rejection).toContain('matches several elements');
    expect(parse('mine unobtainium').rejection).toContain("couldn't find an element matching");
    expect(parse('mine').rejection).toBe(
      'Mining needs a landing on a safe body. You are on the Star System Hub screen.'
    );
  });

  it('reads "start mining" and "mining" as the mining verb', () => {
    expect(parse('start mining iron', LANDED_SOL).command).toEqual({
      kind: 'mine',
      symbol: 'Fe',
    });
    expect(parse('mining carbon', LANDED_SOL).command).toEqual({
      kind: 'mine',
      symbol: 'C',
    });
  });

  it('never resolves a cessation lead-in to mining, even through the bare parser (US-CP-02)', () => {
    const proposal = parseCopilotCommand('stop mining iron', LANDED_SOL);
    expect(proposal?.command?.kind).not.toBe('mine');
  });

  it('records a typo-matched target as resolvedVia typo (US-CP-02)', () => {
    const proposal = parse('orbit erath');
    expect(proposal.command).toEqual({ kind: 'orbit', bodyId: 'sol-earth' });
    expect(proposal.audit?.resolvedVia).toBe('typo');
    expect(proposal.note).toContain('I took “erath” to mean Earth.');
  });

  it('offers the local minable elements when a landed ship says "mine" alone', () => {
    const asked = parse('mine', LANDED_SOL);
    expect(asked.command).toBeNull();
    expect(asked.rejection).toBe(
      'Which element would you like to mine? You can mine here: Iron (Fe), Carbon (C).'
    );
    expect(asked.options.map((option) => [option.id, option.rewrite])).toEqual([
      ['Fe', 'mine Iron'],
      ['C', 'mine Carbon'],
    ]);
  });
});

describe('route commands', () => {
  it('plots a multi-hop path over the known hyperlanes', () => {
    const { proposal, plan, next } = run('plot route to tesla');
    expect(proposal.summary).toBe('Plot route to Tesla — 2 hops, 7 EN');
    expect(plan.actions).toEqual([
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'kepler-186' } },
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'tesla' } },
    ]);
    expect(next.activeRoute).toEqual(['kepler-186', 'tesla']);
    expect(plan.reply.viewOnMap).toBe(true);
    expect(plan.reply.text).toContain('1. Sol → Kepler-186 · 3 LY · 3 EN · 3m');
    expect(plan.reply.text).toContain('2. Kepler-186 → Tesla · 4 LY · 4 EN · 4m');
    expect(plan.reply.text).toContain('Total: 2 hops · 7.0 LY · 7 EN · 7m');
    expect(plan.reply.text).toContain('You have 100 EN — enough.');
  });

  it('extends an existing route from its tail', () => {
    const { proposal, next } = run(
      'select tesla',
      buildCopilotState({ activeRoute: ['kepler-186'] })
    );
    expect(proposal.summary).toBe('Extend route to Tesla — 2 hops, 7 EN');
    expect(next.activeRoute).toEqual(['kepler-186', 'tesla']);
  });

  it('warns when the route is more than the ship can afford', () => {
    const { plan } = run('select tesla', buildCopilotState({ currentEnergy: 5 }));
    expect(plan.reply.text).toContain('short by 2 EN');
  });

  it('refuses the current system, a stop already on the route and unreachable systems', () => {
    expect(parse('select sol').rejection).toBe('You are already in Sol.');
    expect(
      parse('select kepler', buildCopilotState({ activeRoute: ['kepler-186'] })).rejection
    ).toBe('Kepler-186 is already on your route.');
    const isolated = buildCopilotState({ universeEdges: [] });
    expect(parse('select tesla', isolated).rejection).toContain('No charted hyperlane path');
  });

  it('refuses a path that doubles back over the route', () => {
    const base = buildCopilotState();
    const state = buildCopilotState({
      activeRoute: ['kepler-186'],
      universeNodes: {
        ...base.universeNodes,
        vega: { ...base.universeNodes.tesla, id: 'vega', name: 'Vega' },
      },
      universeEdges: [
        ...base.universeEdges,
        { id: 'e-sol-vega', sourceId: 'sol', targetId: 'vega', distanceLY: 2, hasPirates: false },
      ],
      revealedNodeIds: [...base.revealedNodeIds, 'vega'],
    });
    expect(parse('select vega', state).rejection).toBe(
      'The only path to Vega doubles back over your route.'
    );
  });

  it('locks route planning on committed screens such as the pirate loss', () => {
    const loss = buildCopilotState({ gamePhase: 'PIRATE_LOSS' });
    expect(parse('select tesla', loss).rejection).toContain(
      'Route planning is locked on the Pirate Loss screen'
    );
    expect(parse('clear route', loss).rejection).toContain('locked');
    expect(parse('save route', loss).rejection).toContain('locked');
    expect(parse('undo', loss).rejection).toContain('locked');
  });

  it('keeps planning stops while underway; the leg in flight is not a planned stop', () => {
    const hop = { fromNodeId: 'sol', toNodeId: 'kepler-186', remainingSeconds: 60, energyCost: 3 };
    const transit = buildCopilotState({ gamePhase: 'IN_TRANSIT', activeHop: hop });
    expect(parse('clear route', transit).rejection ?? '').not.toContain('locked');
    expect(parse('select tesla', transit).rejection ?? '').not.toContain('locked');
  });

  it('deselects a stop and severs every later stop', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186', 'tesla'] });
    const { proposal, next } = run('deselect kepler', state);
    expect(proposal.summary).toBe('Remove Kepler-186 and 1 later stop from the route');
    expect(next.activeRoute).toEqual([]);
    const tail = run('remove tesla', state);
    expect(tail.proposal.summary).toBe('Remove Tesla from the route');
    expect(tail.next.activeRoute).toEqual(['kepler-186']);
    expect(tail.plan.reply.viewOnMap).toBe(true);
  });

  it('undo (and a bare deselect) pops the tail stop', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186', 'tesla'] });
    expect(run('undo', state).next.activeRoute).toEqual(['kepler-186']);
    expect(run('deselect', state).next.activeRoute).toEqual(['kepler-186']);
    expect(run('please remove the last stop', state).next.activeRoute).toEqual(['kepler-186']);
  });

  it('refuses to deselect what is not on the route, or from an empty route', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    expect(parse('deselect tesla', state).rejection).toBe('Tesla is not on your route.');
    expect(parse('undo').rejection).toBe('Your route is empty.');
  });

  it('saves the route as the saved course, and refuses when there is nothing to save', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    const { plan, next } = run('save my route', state);
    expect(plan.actions).toEqual([{ type: 'SAVE_ROUTE_SLOT' }]);
    expect(next.routeSlots[SAVED_COURSE_SLOT_ID]).toEqual(['kepler-186']);
    expect(plan.reply.viewOnMap).toBe(true);
    expect(parse('save route').rejection).toContain('Nothing to save');
  });

  it('clears the route, and refuses when it is already empty', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    const { plan, next } = run('clear route', state);
    expect(plan.actions).toEqual([{ type: 'CLEAR_ROUTE' }]);
    expect(next.activeRoute).toEqual([]);
    expect(plan.reply).toEqual({ text: 'Route cleared.\nNo stops are plotted.', viewOnMap: true });
    expect(parse('clear route').rejection).toBe('Your route is already empty.');
  });

  it('shows a telemetry card with a View on Map chip', () => {
    const { proposal, plan } = run('tell me about Tesla');
    expect(proposal.summary).toBe('Show telemetry for Tesla');
    expect(plan.actions).toEqual([]);
    expect(plan.reply.viewOnMap).toBe(true);
    expect(plan.reply.card?.rows).toEqual([
      { label: 'Safety', value: 'Unsafe' },
      { label: 'Spaceport', value: 'No' },
      { label: 'Frontier', value: 'Yes (unscanned)' },
      { label: 'Stars', value: '1' },
      { label: 'Bodies', value: '0' },
      { label: 'Minerals (scanned)', value: 'None scanned yet' },
      { label: 'Spectral hints', value: 'Fe, C' },
      { label: 'From here', value: '2 hops, 7 EN · 7.0 LY' },
    ]);
  });

  it('telemetry for the current system, an unreachable system and an unknown one', () => {
    expect(run('info').plan.reply.card?.rows.at(-1)).toEqual({
      label: 'From here',
      value: 'Current system',
    });
    const isolated = buildCopilotState({ universeEdges: [] });
    expect(run('inspect tesla', isolated).plan.reply.card?.rows.at(-1)?.value).toBe(
      'No charted path yet'
    );
    expect(parse('inspect ghost').rejection).toContain("isn't on my known charts");
  });
});

describe('read-only commands', () => {
  it('status reports a card of the ship', () => {
    const { plan } = run(
      'status',
      buildCopilotState({ cargo: { Fe: 2 }, activeRoute: ['kepler-186'] })
    );
    const rows = Object.fromEntries((plan.reply.card?.rows ?? []).map((r) => [r.label, r.value]));
    expect(rows).toMatchObject({
      Screen: 'Star System Hub',
      Location: 'Sol',
      Credits: '1,000 CR',
      Energy: '100 / 100 EN',
      Route: 'Sol → Kepler-186',
      Cargo: 'Fe × 2',
      Codex: '0 / 118',
    });
  });

  it('where, cargo, energy and codex answer in one line', () => {
    expect(run('where').plan.reply.text).toBe('You are in Sol on the Star System Hub screen.');
    const hop = { fromNodeId: 'sol', toNodeId: 'tesla', remainingSeconds: 41.2, energyCost: 3 };
    const flying = buildCopilotState({ gamePhase: 'IN_TRANSIT', activeHop: hop });
    expect(run('where am i', flying).plan.reply.text).toBe(
      'In transit from Sol to Tesla (42s left).'
    );
    expect(run('cargo').plan.reply.text).toBe('Cargo: Hold empty.');
    expect(run('cargo', buildCopilotState({ cargo: { Fe: 3, Au: 1 } })).plan.reply.text).toBe(
      'Cargo: Fe × 3, Au × 1.'
    );
    expect(run('energy').plan.reply.text).toBe('Energy: 100 / 100 EN. No route plotted.');
    expect(
      run('energy', buildCopilotState({ activeRoute: ['kepler-186', 'tesla'], currentEnergy: 5 }))
        .plan.reply.text
    ).toContain('Route needs 7 EN (short by 2 EN)');
    expect(
      run('energy', buildCopilotState({ activeRoute: ['kepler-186'] })).plan.reply.text
    ).toContain('Route needs 3 EN (affordable)');
    expect(run('codex').plan.reply.text).toContain('0 / 118 elements discovered');
  });

  it('goals names the next milestone, and help lists the commands', () => {
    const goals = run('goals').plan.reply.text;
    expect(goals).toContain('0 / 13 milestones unlocked.');
    expect(goals).toContain('Next goal:');
    const help = run('help').plan.reply.text;
    expect(help).toContain('• go to <system>');
    expect(help).toContain('I ask "Proceed?" before bigger orders');
  });

  it('goals reports completion once every milestone is unlocked', () => {
    const everything = buildCopilotState({
      scannedBodyIds: ['sol-earth'],
      discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
      currentLocationId: 'tesla',
      milestones: {
        totalWarpSeconds: 3_600,
        piratesEvadedCount: 1,
        tradesCompletedCount: 1,
        safeLandingsCount: 1,
        frontierEdgesChartedCount: 5,
        multiHopCompleted: true,
        minedExoticOrRare: true,
        visitedNonSolSystem: true,
      },
    });
    expect(run('goals', everything).plan.reply.text).toContain('All milestones achieved!');
  });
});

describe('transcript export commands', () => {
  it('export copies the transcript; export --file / save download it', () => {
    expect(run('export').plan.effect).toBe('copy_transcript');
    expect(run('copy').plan.effect).toBe('copy_transcript');
    expect(run('export --file').plan.effect).toBe('download_transcript');
    expect(run('save').plan.effect).toBe('download_transcript');
    expect(run('export --file').plan.reply.text).toBe('Downloading copilot-log-copilot-test.txt.');
    expect(run('export').plan.actions).toEqual([]);
  });

  it.each([
    'Copy this chat.',
    'Copy the chat log.',
    'Copy our conversation.',
    'Export this transcript.',
  ])('"%s" parses as a transcript copy with no premature success claim', (text) => {
    const { plan } = run(text);
    expect(plan.effect).toBe('copy_transcript');
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).not.toContain('copied');
  });

  it('keeps the log file name filesystem-safe', () => {
    expect(copilotLogFileName('seed 1/2:x')).toBe('copilot-log-seed_1_2_x.txt');
  });
});

describe('phase-guarded flight commands', () => {
  const hop = { fromNodeId: 'sol', toNodeId: 'kepler-186', remainingSeconds: 90, energyCost: 3 };
  const mining = { gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' } as const;

  it('warp engages the first hop when a route is affordable', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    const { proposal, plan, next } = run('warp', state);
    expect(proposal.summary).toBe('Engage warp — 1 hop, 3 EN, 3m');
    expect(plan.actions).toEqual([
      { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 3, firstLegSeconds: 180 } },
    ]);
    expect(next.activeHop?.toNodeId).toBe('kepler-186');
    expect(plan.reply.text).toBe('Warp engaged toward Kepler-186. First hop: 3 EN, 3m.');
  });

  it('warp explains what is missing: screen, route or Energy', () => {
    expect(parse('warp', buildCopilotState(mining)).rejection).toBe(
      'Warp can only be engaged from a star system or a spaceport. You are on the Landed Mining screen.'
    );
    expect(parse('warp').rejection).toContain('No route is plotted');
    const poor = buildCopilotState({ activeRoute: ['kepler-186'], currentEnergy: 2 });
    expect(parse('engage warp', poor).rejection).toContain(
      'needs 3 EN but you have 2 EN (short by 1 EN)'
    );
  });

  it('abort aborts a landing run, and is refused elsewhere, including mid-warp', () => {
    const orbiting = buildCopilotState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol-earth'],
    });
    const flying = run('land', orbiting).next;
    expect(flying.gamePhase).toBe('MINIGAME');
    const aborted = run('abort', flying).next;
    expect(aborted.gamePhase).toBe('MINIGAME');
    expect(applyActions(aborted, [{ type: 'MINIGAME_ACKNOWLEDGE_RESULT' }]).gamePhase).toBe(
      'ORBITING_BODY'
    );
    expect(parse('abort').rejection).toContain('Nothing to abort');
    const transit = buildCopilotState({ gamePhase: 'IN_TRANSIT', activeHop: hop });
    expect(parse('abort', transit).rejection).toContain('Nothing to abort');
  });

  it('scan: system scan when in a system, starts the scan minigame when orbiting', () => {
    const unscanned = buildCopilotState({ scannedSystemIds: [] });
    const scan = run('scan', unscanned);
    expect(scan.proposal.summary).toBe('Scan Sol (5 EN) to chart nearby hyperlanes');
    expect(scan.next.scannedSystemIds).toContain('sol');
    expect(parse('scan').rejection).toBe('Sol is already scanned.');
    expect(
      parse('scan', buildCopilotState({ scannedSystemIds: [], currentEnergy: 2 })).rejection
    ).toBe('A system scan costs 5 EN but you have 2 EN.');
    const orbiting = buildCopilotState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'sol-earth',
    });
    const started = run('scan', orbiting);
    expect(started.plan.actions).toEqual([
      { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: 'sol-earth' } },
    ]);
    expect(started.next.gamePhase).toBe('MINIGAME');
    expect(started.next.minigames.active?.kind).toBe('ORBITAL_PLANET_SCANR');
    expect(started.next.scannedBodyIds).not.toContain('sol-earth');
    const done = buildCopilotState({ ...orbiting, scannedBodyIds: ['sol-earth'] });
    expect(parse('scan', done).rejection).toBe('Earth is already scanned.');
    expect(parse('scan', buildCopilotState(mining)).rejection).toContain('Scanning is available');
  });

  it('orbit selects a body from the star system screen only', () => {
    const { plan, next } = run('orbit luna');
    expect(plan.actions).toEqual([{ type: 'SELECT_BODY', payload: { bodyId: 'sol-luna' } }]);
    expect(next.gamePhase).toBe('ORBITING_BODY');
    expect(parse('orbit luna', buildCopilotState(mining)).rejection).toContain(
      'Pick an orbit target from the star system screen'
    );
  });

  it('land needs a scanned body; unsafe bodies are flagged', () => {
    const orbiting = { gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol-earth' } as const;
    expect(parse('land', buildCopilotState(orbiting)).rejection).toBe(
      'Finish the orbital scan first — say "scan".'
    );
    const scanned = buildCopilotState({ ...orbiting, scannedBodyIds: ['sol-earth'] });
    expect(run('land', scanned).next.gamePhase).toBe('MINIGAME');
    expect(run('land', scanned).proposal.summary).toBe('Begin landing on Earth');
    const state = buildCopilotState({ ...orbiting, scannedBodyIds: ['sol-earth'] });
    const unsafe = {
      ...state,
      universeBodies: {
        sol: state.universeBodies.sol.map((b) => ({ ...b, safety: 'Unsafe' as const })),
      },
    };
    expect(parse('land', unsafe).summary).toContain('WARNING: unsafe surface');
    const flying = run('land', scanned).next;
    expect(parse('land', flying).rejection).toContain('Landing needs you to be orbiting a body');
    expect(parse('land').rejection).toContain('Landing needs you to be orbiting a body');
  });

  it('takeoff only works on a surface', () => {
    expect(run('take off', buildCopilotState(mining)).next.gamePhase).toBe('ORBITING_BODY');
    expect(parse('takeoff').rejection).toContain('You are not on a surface');
  });

  it('mine selects an element the landed body offers', () => {
    const { plan, next } = run('mine iron', buildCopilotState(mining));
    expect(plan.actions).toEqual([
      { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Fe' } },
    ]);
    expect(next.miningElement).toBe('Fe');
    expect(parse('mine gold', buildCopilotState(mining)).rejection).toBe(
      'Gold (Au) is not minable here. Available: Fe, C.'
    );
    expect(parse('mine iron').rejection).toContain('Mining needs a landing on a safe body');
  });

  it('port docks, leaves the market or job board, and explains why not', () => {
    expect(run('port').next.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(parse('dock', buildCopilotState(HUB_AT_KEPLER)).rejection).toBe(
      'Kepler-186 has no spaceport.'
    );
    expect(parse('port', buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' })).rejection).toBe(
      'You are already docked.'
    );
    expect(run('port', buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' })).next.gamePhase).toBe(
      'SPACEPORT_WELCOME'
    );
    expect(
      run('port', buildCopilotState({ gamePhase: 'SPACEPORT_JOB_BOARD' })).next.gamePhase
    ).toBe('SPACEPORT_WELCOME');
    expect(parse('port', buildCopilotState(mining)).rejection).toContain(
      'Docking starts from the star system screen'
    );
  });

  it('market opens from the spaceport only', () => {
    expect(
      run('market', buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' })).next.gamePhase
    ).toBe('SPACEPORT_MARKET');
    expect(parse('market', buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' })).rejection).toBe(
      'You are already in the market.'
    );
    expect(parse('market').rejection).toContain('Dock first');
  });
});

describe('trading and probes', () => {
  const market = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' });
  const iron = getPortMarket(market, 'sol').prices.Fe;

  it('buys at the ask price and sells at the bid price', () => {
    const buy = run('buy 3 iron', market);
    expect(buy.proposal.summary).toBe(`Buy 3 Iron (Fe) @ ${iron.ask} CR = ${iron.ask * 3} CR`);
    expect(buy.plan.actions).toEqual([
      {
        type: 'EXECUTE_TRADE',
        payload: {
          direction: 'BUY',
          symbol: 'Fe',
          quantity: 3,
          price: iron.ask,
          atomicNumber: 26,
        },
      },
    ]);
    expect(buy.next.cargo.Fe).toBe(3);
    expect(buy.next.credits).toBe(1000 - iron.ask * 3);
    const held = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', cargo: { Fe: 5 } });
    const sell = run('sell 2 Fe', held);
    expect(sell.proposal.summary).toBe(`Sell 2 Iron (Fe) @ ${iron.bid} CR = ${iron.bid * 2} CR`);
    expect(sell.next.cargo.Fe).toBe(3);
    expect(run('buy iron', market).proposal.summary).toContain('Buy 1 Iron');
  });

  it('explains blocked trades: screen, Credits, holdings, quantity', () => {
    expect(parse('buy 1 iron').rejection).toContain('Trading needs the spaceport market');
    expect(parse('buy 50 iron', buildCopilotState({ ...market, credits: 10 })).rejection).toContain(
      `but you have 10 CR`
    );
    expect(parse('sell 4 iron', buildCopilotState({ ...market, cargo: { Fe: 1 } })).rejection).toBe(
      'You only hold 1 Iron (Fe).'
    );
    expect(parse('sell 4 iron', market).rejection).toBe('You only hold 0 Iron (Fe).');
    expect(parse('buy 0 iron', market).rejection).toBe('Quantity must be between 1 and 9999.');
    expect(parse('buy 99999 iron', market).rejection).toBe('Quantity must be between 1 and 9999.');
    expect(parse('buy 2 unobtainium', market).rejection).toContain("couldn't find");
  });

  it('refuses to buy or sell an element the docked port does not trade', () => {
    const subset: GameState = {
      ...createInitialGameState('sol-prime-001'),
      gamePhase: 'SPACEPORT_MARKET',
      credits: 100_000,
    };
    const listed = getPortMarket(subset, subset.currentLocationId).prices;
    const unlisted = ELEMENTS.find((el) => !(el.symbol in listed));
    if (!unlisted) throw new Error('Sol lists every element');
    const label = `${unlisted.name} (${unlisted.symbol})`;
    const message = `This port does not trade ${label}. Travel to another Spaceport that lists it.`;
    expect(parse(`buy 1 ${unlisted.name}`, subset).rejection).toBe(message);
    const held = { ...subset, cargo: { [unlisted.symbol]: 2 } };
    expect(parse(`sell 1 ${unlisted.name}`, held).rejection).toBe(message);
  });

  it('launches a probe in a heading; blocks without a probe or a lane', () => {
    const armed = buildCopilotState({ probes: { recon: 1, survey: 0 } });
    const { plan, next } = run('launch a recon probe east', armed);
    expect(plan.actions).toEqual([
      { type: 'LAUNCH_PROBE', payload: { tierId: 'recon', direction: 'E' } },
    ]);
    expect(next.activeProbes).toHaveLength(1);
    expect(plan.reply.viewOnMap).toBe(true);
    expect(parse('probe survey east', armed).rejection).toBe(
      'No probe of this type. Buy one at a Spaceport.'
    );
    expect(parse('probe recon west', armed).rejection).toBe(
      'No hyperlane leaves Sol that way. Pick another heading.'
    );
    expect(parse('probe recon').rejection).toContain('Say which probe and heading');
    expect(parse('probe NE').rejection).toContain('Say which probe and heading');
  });
});

describe('probe inventory and purchases', () => {
  const market = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' });
  const stocked = buildCopilotState({ probes: { recon: 2, survey: 1 } });

  it('reports the probes on board and in flight, and adds them to status', () => {
    expect(run('probes', stocked).plan.reply.text).toContain(
      'Probes: Recon Probe × 2, Survey Probe × 1 (0 in flight).'
    );
    expect(run('how many probes do I have', stocked).proposal.command).toEqual({ kind: 'probes' });
    expect(run('probe inventory', stocked).proposal.command).toEqual({ kind: 'probes' });
    const rows = run('status', stocked).plan.reply.card?.rows ?? [];
    expect(rows.find((row) => row.label === 'Probes')?.value).toBe(
      'Recon Probe × 2, Survey Probe × 1 (0 in flight)'
    );
  });

  it('buys probes in the market at their credit cost', () => {
    const { proposal, plan, next } = run('buy 2 recon probes', market);
    expect(proposal.summary).toBe('Buy 2 Recon Probes @ 45 CR = 90 CR');
    expect(plan.actions).toEqual([
      { type: 'BUY_PROBE', payload: { tierId: 'recon' } },
      { type: 'BUY_PROBE', payload: { tierId: 'recon' } },
    ]);
    expect(next.probes.recon).toBe(2);
    expect(next.credits).toBe(1000 - 90);
    expect(plan.reply.text).toContain('You now hold 2');
    expect(run('purchase survey probe', market).proposal.summary).toBe(
      'Buy 1 Survey Probe @ 120 CR = 120 CR'
    );
  });

  it('explains blocked probe purchases and never sells a probe', () => {
    expect(parse('buy recon probe').rejection).toContain('Probes are sold in the spaceport market');
    expect(parse('buy 50 survey probes', market).rejection).toContain('but you have 1,000 CR');
    expect(parse('buy a probe', market).rejection).toContain('Which probe?');
    expect(parse('sell recon probe', market).rejection).toBe(
      'Probes cannot be sold back to the port.'
    );
    expect(parse('buy 0 recon probes', market).rejection).toBe(
      'Quantity must be between 1 and 9999.'
    );
  });

  it('teaches the probe commands in the probes help topic', () => {
    expect(run('help probes').plan.reply.text).toContain('buy recon probes');
  });
});

describe('plans never mutate the state they read', () => {
  it('parses and plans against a deeply frozen state', () => {
    const state = deepFreeze(buildCopilotState({ activeRoute: ['kepler-186'] }));
    for (const text of [
      'select tesla',
      'undo',
      'status',
      'warp',
      'tell me about tesla',
      'orbit luna',
    ]) {
      expect(() => parse(text, state)).not.toThrow();
    }
  });

  it('a plan the reducer ignores is blocked, never pretended', () => {
    // Sol → Tesla has no hyperlane, so the reducer refuses ENGAGE_WARP for this route.
    const state = buildCopilotState({ activeRoute: ['tesla'] });
    expect(parse('warp', state).rejection).toBe(
      'The ship rejected that command. Nothing was changed.'
    );
  });
});

describe('ranked intent selection', () => {
  it('builds the command from the intent the words name most strongly, not the first verb', () => {
    expect(parse('land and mine iron').command).toEqual({ kind: 'mine', symbol: 'Fe' });
  });

  it('refuses a suggestion that names a mutating intent', () => {
    const proposal = parse('Maybe we should warp');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain("won't act");
  });

  it.each(['Can I buy 2 recon probes?', "Don't buy 2 recon probes"])(
    '%s answers read-only and never builds a purchase',
    (text) => {
      expect(parse(text).command).toEqual({ kind: 'probes' });
    }
  );

  it('asks which intent is meant when two read-only intents tie', () => {
    const proposal = parse('status goals');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toBe('Did you mean to check objectives or check status?');
  });

  it('answers a question that names a purchase with the read-only probe count', () => {
    expect(parse('Do I have enough credits to buy probes?').command).toEqual({ kind: 'probes' });
  });

  it('keeps the legacy explanation when no intent is named clearly', () => {
    expect(parse('buy').rejection).toContain('Which element?');
    expect(parse('probe').rejection).toContain('Say which probe');
  });
});

describe('phase plumbing commands (CBS-1)', () => {
  it.each([
    'start',
    'begin',
    'start run',
    'start game',
    'finish the install',
    'complete install',
    'new game',
  ])('"%s" finishes the install at the gate', (text) => {
    const state = buildCopilotState({ gamePhase: 'INSTALL_GATE' });
    const { plan, next } = run(text, state);
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([
      { type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } },
    ]);
    expect(next.gamePhase).toBe('SPACEPORT_WELCOME');
  });

  it('refuses to start again once the run has begun', () => {
    expect(parse('start').rejection).toContain('already started');
  });

  it.each(['undock', 'leave spaceport', 'leave port', 'depart spaceport', 'exit spaceport'])(
    '"%s" undocks from the spaceport welcome screen',
    (text) => {
      const state = ungatedDocked();
      const { plan, next } = run(text, state);
      expect(plan.blocked).toBeNull();
      expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
    }
  );

  it('undocks when undock is asked from the market', () => {
    const state = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' });
    expect(run('undock', state).next.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('plans undock together with orbit while docked', () => {
    const state = ungatedDocked();
    const { plan, next } = run('orbit Earth', state);
    expect(plan.blocked).toBeNull();
    expect(plan.actions.map((a) => a.type)).toEqual(['UNDOCK_TO_ORBIT', 'SELECT_BODY']);
    expect(next.gamePhase).toBe('ORBITING_BODY');
    expect(next.selectedBodyId).toBe('sol-earth');
  });

  it.each(['back', 'back to system', 'return to system', 'leave orbit', 'exit orbit'])(
    '"%s" returns from orbit to the system hub, never to a body',
    (text) => {
      const state = buildCopilotState({ gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol-earth' });
      const { proposal, plan, next } = run(text, state);
      expect(proposal.command).toEqual({ kind: 'back' });
      expect(plan.blocked).toBeNull();
      expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
    }
  );

  it.each(['continue', 'acknowledge', 'ok', 'okay', 'resume'])(
    '"%s" accepts the pirate toll from the pirate-loss screen',
    (text) => {
      const state = buildCopilotState({ gamePhase: 'PIRATE_LOSS', cargo: {} });
      const { plan, next } = run(text, state);
      expect(plan.blocked).toBeNull();
      expect(plan.actions).toEqual([
        { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: { destinationHasSpaceport: true } },
      ]);
      expect(next.gamePhase).not.toBe('PIRATE_LOSS');
    }
  );

  it('scopes "continue" to the pirate-loss screen', () => {
    expect(parse('continue').rejection).toContain('no pirate toll');
  });

  it.each(["don't undock", 'should I leave orbit?', 'if docked, undock'])(
    'negated and questioned plumbing ("%s") never executes',
    (text) => {
      const state = buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' });
      const proposal = parseCopilotCommand(text, state);
      const kind = proposal?.command?.kind;
      if (kind !== undefined) {
        expect(['undock', 'back', 'continue', 'start']).not.toContain(kind);
      }
    }
  );
});

describe('bounded waits (CBS-2)', () => {
  function transitState(remainingSeconds = 90): GameState {
    return buildCopilotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: 'kepler-186',
        remainingSeconds,
        totalSeconds: 90,
        energyCost: 3,
      },
    });
  }

  it('waiting out a transit arrives at the destination', () => {
    const { proposal, plan, next } = run('wait', transitState());
    expect(proposal.command).toEqual({ kind: 'wait' });
    expect(plan.blocked).toBeNull();
    expect(plan.summary).toBe('Advance time by 90s to complete warp transit');
    expect(plan.actions).toEqual([{ type: 'TICK', payload: { deltaMs: 90000, deltaSeconds: 90 } }]);
    expect(plan.reply.text).toBe('Arrived at Kepler-186.');
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(next.currentLocationId).toBe('kepler-186');
    expect(next.activeHop).toBeNull();
  });

  it.each(['accelerate', 'fast forward', 'advance time'])(
    '"%s" also waits out the transit',
    (text) => {
      const { plan, next } = run(text, transitState());
      expect(plan.blocked).toBeNull();
      expect(next.currentLocationId).toBe('kepler-186');
    }
  );

  it('an explicit duration in transit stops short, and clamps at arrival', () => {
    const short = run('wait 30 seconds', transitState());
    expect(short.proposal.command).toEqual({ kind: 'wait', seconds: 30 });
    expect(short.plan.summary).toContain('30s');
    expect(short.next.gamePhase).toBe('IN_TRANSIT');
    expect(short.next.activeHop?.remainingSeconds).toBe(60);

    const long = run('wait 3 minutes', transitState());
    expect(long.proposal.command).toEqual({ kind: 'wait', seconds: 180 });
    expect(long.plan.summary).toBe('Advance time by 90s to complete warp transit');
    expect(long.next.currentLocationId).toBe('kepler-186');
  });

  it('waiting cannot finish a scan (it is a minigame now), without stealing "accelerate the scan"', () => {
    const state = buildCopilotState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'sol-earth',
    });
    expect(parse('wait', state).rejection).toContain('minigame, not a timer');

    expect(run('accelerate the scan', state).proposal.command).toEqual({ kind: 'scan' });
    const done = buildCopilotState({ ...state, scannedBodyIds: ['sol-earth'] });
    expect(parse('wait', done).rejection).toContain('already full');
  });

  it('waiting is refused while a landing run is flying (no timer to run down)', () => {
    const orbiting = buildCopilotState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol-earth'],
    });
    const flying = run('land', orbiting).next;
    expect(flying.gamePhase).toBe('MINIGAME');
    expect(parse('wait', flying).rejection).toContain('Waiting works during a transit');
  });

  it('waiting completes the running extraction cycle', () => {
    const cycle = miningCycleSeconds('Fe');
    const state = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
      miningElement: 'Fe',
      miningProgressSeconds: cycle - 5,
      cargo: {},
    });
    const { plan, next } = run('wait', state);
    expect(plan.blocked).toBeNull();
    expect(plan.summary).toContain('5s');
    expect(next.cargo.Fe).toBe(1);
    expect(next.miningProgressSeconds).toBeLessThan(1);

    const unselected = buildCopilotState({ ...state, miningElement: null });
    expect(parse('wait', unselected).rejection).toContain('Select an element first');
  });

  it.each(['wait', 'wait for energy', 'wait for recharge', 'recharge'])(
    '"%s" at an empty tank recharges enough for a system scan',
    (text) => {
      const state = buildCopilotState({ currentEnergy: 0 });
      const { proposal, plan, next } = run(text, state);
      expect(proposal.command).toEqual({ kind: 'wait' });
      expect(plan.blocked).toBeNull();
      expect(next.currentEnergy).toBeGreaterThanOrEqual(
        DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST
      );
    }
  );

  it('refuses an idle wait at full energy instead of proposing a no-op', () => {
    const proposal = parse('wait');
    expect(proposal.command).toEqual({ kind: 'wait' });
    expect(proposal.rejection).toContain('already full');
    expect(planCopilotCommand({ kind: 'wait' }, buildCopilotState()).actions).toEqual([]);
  });

  it.each(["don't wait", 'how long until we arrive?'])(
    '"%s" never becomes a wait proposal',
    (text) => {
      expect(parseCopilotCommand(text, transitState())?.command?.kind).not.toBe('wait');
    }
  );

  it('refuses waits that have no timer to run down', () => {
    expect(parse('wait', buildCopilotState({ gamePhase: 'IN_TRANSIT' })).rejection).toContain(
      'No warp transit is in progress'
    );
    const untimeable = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      miningElement: 'Xx',
      miningProgressSeconds: 0,
    });
    expect(parse('wait', untimeable).rejection).toContain("can't time an extraction cycle");
    expect(parse('wait', buildCopilotState({ gamePhase: 'INSTALL_GATE' })).rejection).toContain(
      'Waiting works during a transit'
    );
  });

  it('refuses a zero-length wait however it was asked for', () => {
    expect(parse('wait 0 seconds', transitState()).rejection).toContain('How long should I wait');
    expect(planCopilotCommand({ kind: 'wait', seconds: 0 }, transitState()).blocked).toContain(
      'How long should I wait'
    );
  });

  it('an explicit mining wait keeps its full length, surplus included', () => {
    const cycle = miningCycleSeconds('Fe');
    const state = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
      miningElement: 'Fe',
      miningProgressSeconds: cycle - 5,
      cargo: {},
    });
    const { plan, next } = run('wait 3 minutes', state);
    expect(plan.blocked).toBeNull();
    expect(plan.summary).toContain('180s');
    expect(next.cargo.Fe ?? 0).toBeGreaterThan(1);
  });
});

/** A landing run over Earth whose seeded d100 roll goes the way `succeeded` says. */
function landerState(succeeded: boolean): GameState {
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const key = `copilot-test::MINING_PROBE_LANDER::sol-earth|Safe|planet::${String(attempt)}`;
    if (MINIGAME_DEFS.MINING_PROBE_LANDER.assistRoll(key).succeeded !== succeeded) continue;
    return buildCopilotState({
      gamePhase: 'MINIGAME',
      selectedBodyId: 'sol-earth',
      minigames: {
        attempts: {},
        lastAssist: null,
        active: {
          kind: 'MINING_PROBE_LANDER',
          key,
          attempt,
          context: 'sol-earth|Safe|planet',
          subject: 'sol-earth',
          traits: MINIGAME_DEFS.MINING_PROBE_LANDER.traits,
        },
      },
    });
  }
  throw new Error('no landing attempt with the wanted roll');
}

/** A pirate-ambush run on the Sol lane whose seeded d100 roll goes the way `succeeded` says. */
function jammerState(succeeded: boolean): GameState {
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const key = `copilot-test::SIGNAL_JAMMER::sol>kepler-186::${String(attempt)}`;
    if (MINIGAME_DEFS.SIGNAL_JAMMER.assistRoll(key).succeeded !== succeeded) continue;
    return buildCopilotState({
      gamePhase: 'MINIGAME',
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: 'kepler-186',
        remainingSeconds: 60,
        totalSeconds: 60,
        energyCost: 3,
      },
      minigames: {
        attempts: {},
        lastAssist: null,
        active: {
          kind: 'SIGNAL_JAMMER',
          key,
          attempt,
          context: 'sol>kepler-186',
          subject: 'sol>kepler-186',
          traits: MINIGAME_DEFS.SIGNAL_JAMMER.traits,
        },
      },
    });
  }
  throw new Error('no ambush attempt with the wanted roll');
}

/** An orbital-scan run over Earth whose seeded d100 roll goes the way `succeeded` says. */
function scannerState(succeeded: boolean): GameState {
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const key = `copilot-test::ORBITAL_PLANET_SCANR::sol-earth::${String(attempt)}`;
    if (MINIGAME_DEFS.ORBITAL_PLANET_SCANR.assistRoll(key).succeeded !== succeeded) continue;
    return buildCopilotState({
      gamePhase: 'MINIGAME',
      selectedBodyId: 'sol-earth',
      minigames: {
        attempts: {},
        lastAssist: null,
        active: {
          kind: 'ORBITAL_PLANET_SCANR',
          key,
          attempt,
          context: 'sol-earth',
          subject: 'sol-earth',
          traits: MINIGAME_DEFS.ORBITAL_PLANET_SCANR.traits,
        },
      },
    });
  }
  throw new Error('no scan attempt with the wanted roll');
}

describe('rolling the d100 for a minigame (CBS-3)', () => {
  /** Apply the held result the way the player's own acknowledgement does. */
  const applied = (held: GameState): GameState =>
    applyActions(held, [{ type: 'MINIGAME_ACKNOWLEDGE_RESULT' }]);

  it.each([
    'roll',
    'roll d100',
    'd100',
    'take the d100 assist',
    'take the d100',
    'assist',
    'minigame assist',
    'auto resolve',
  ])('"%s" holds the probe landing result for acknowledgement', (text) => {
    const { proposal, plan, next } = run(text, landerState(true));
    expect(proposal.command).toEqual({ kind: 'roll' });
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'MINIGAME_ASSIST' }]);
    expect(plan.summary).toContain('probe landing');
    expect(next.gamePhase).toBe('MINIGAME');
    expect(next.minigames.pendingResult?.result.won).toBe(true);
    expect(next.minigames.active).not.toBeNull();
    expect(applied(next).gamePhase).toBe('LANDED_MINING');
    expect(plan.reply.text).toContain('landed');
    expect(plan.reply.text).toContain('Try saying: "acknowledge result"');
  });

  it('a failed landing roll is held back in orbit once acknowledged, told how to retry', () => {
    const { plan, next } = run('roll', landerState(false));
    expect(plan.actions).toEqual([{ type: 'MINIGAME_ASSIST' }]);
    expect(next.gamePhase).toBe('MINIGAME');
    expect(applied(next).gamePhase).toBe('ORBITING_BODY');
    expect(plan.reply.text).toContain('back in orbit');
    expect(plan.reply.text).toContain('"land"');
  });

  it('"roll" names the ambush it evades and resumes the transit once acknowledged', () => {
    const { proposal, plan, next } = run('roll', jammerState(true));
    expect(proposal.command).toEqual({ kind: 'roll' });
    expect(plan.actions).toEqual([{ type: 'MINIGAME_ASSIST' }]);
    expect(plan.summary).toContain('pirate ambush');
    expect(next.gamePhase).toBe('MINIGAME');
    expect(applied(next).gamePhase).toBe('IN_TRANSIT');
    expect(plan.reply.text).toContain('transit has resumed');
  });

  it('a failed ambush roll ends in the pirate-loss toll once acknowledged, told to continue', () => {
    const { plan, next } = run('roll', jammerState(false));
    expect(next.gamePhase).toBe('MINIGAME');
    expect(applied(next).gamePhase).toBe('PIRATE_LOSS');
    expect(plan.reply.text).toContain('breached the hold');
    expect(plan.reply.text).toContain('"continue"');
  });

  it('"roll" names the orbital scan it resolves; a win scans the body once acknowledged', () => {
    const { plan, next } = run('roll', scannerState(true));
    expect(plan.actions).toEqual([{ type: 'MINIGAME_ASSIST' }]);
    expect(plan.summary).toContain('orbital scan');
    expect(next.gamePhase).toBe('MINIGAME');
    expect(next.scannedBodyIds).not.toContain('sol-earth');
    const settled = applied(next);
    expect(settled.gamePhase).toBe('ORBITING_BODY');
    expect(settled.scannedBodyIds).toContain('sol-earth');
    expect(plan.reply.text).toContain('is scanned');
  });

  it('a failed scan roll leaves the body unscanned once acknowledged, told how to retry', () => {
    const { plan, next } = run('roll', scannerState(false));
    const settled = applied(next);
    expect(settled.gamePhase).toBe('ORBITING_BODY');
    expect(settled.scannedBodyIds).not.toContain('sol-earth');
    expect(plan.reply.text).toContain('"scan" again');
  });

  it('"abort" during a scan run holds the loss and keeps the body unscanned once acknowledged', () => {
    const { plan, next } = run('abort', scannerState(true));
    expect(plan.actions).toEqual([{ type: 'MINIGAME_ABORT' }]);
    expect(next.gamePhase).toBe('MINIGAME');
    const settled = applied(next);
    expect(settled.gamePhase).toBe('ORBITING_BODY');
    expect(settled.scannedBodyIds).not.toContain('sol-earth');
    expect(plan.reply.text).toContain('Try saying: "acknowledge result"');
  });

  it('"acknowledge result" applies a held result, and is blocked when nothing is held', () => {
    const held = run('roll', landerState(true)).next;
    const { proposal, plan, next } = run('acknowledge result', held);
    expect(proposal.command).toEqual({ kind: 'acknowledge_result' });
    expect(plan.actions).toEqual([{ type: 'MINIGAME_ACKNOWLEDGE_RESULT' }]);
    expect(next.gamePhase).toBe('LANDED_MINING');
    expect(next.minigames.pendingResult ?? null).toBeNull();
    expect(plan.reply.text).toContain('Result acknowledged');
    const none = run('acknowledge result', landerState(true));
    expect(none.plan.actions).toEqual([]);
    expect(none.plan.blocked).toContain('No minigame result is waiting');
    expect(parse('should I acknowledge result?', held).rejection).not.toBeNull();
  });

  it('StarBot never acknowledges on its own: a second "roll" while held only points at acknowledgement', () => {
    const held = run('roll', landerState(true)).next;
    const again = run('roll', held);
    expect(again.plan.actions).toEqual([]);
    expect(again.next).toBe(held);
    expect(again.plan.reply.text).toContain('Try saying: "acknowledge result"');
  });

  it('outside a minigame the roll is blocked honestly, with no actions', () => {
    expect(parse('roll').rejection).toContain('No minigame is on screen right now.');
    expect(parse('roll', buildCopilotState({ gamePhase: 'MINIGAME' })).rejection).toContain(
      'No minigame is on screen right now.'
    );
    expect(planCopilotCommand({ kind: 'roll' }, buildCopilotState()).actions).toEqual([]);
    expect(planCopilotCommand({ kind: 'roll' }, buildCopilotState()).blocked).toContain(
      'No minigame is on screen right now.'
    );
  });
});

describe('local inspection (CBS-4)', () => {
  it.each([
    "what's here",
    'what is here',
    'what is at this system',
    "what's in this system",
    'list bodies',
    'list planets',
  ])('"%s" lists the current system read-only, leaking no unscanned details', (text) => {
    const { proposal, plan } = run(text);
    expect(proposal.command).toEqual({ kind: 'local_bodies' });
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('Sol');
    expect(plan.reply.text).toContain('spaceport here');
    expect(plan.reply.text).toContain('Earth (planet) — unscanned');
    expect(plan.reply.text).toContain('Luna (moon) — unscanned');
    expect(plan.reply.text).not.toContain('Safety');
    expect(plan.reply.text).not.toContain('Iron');
    expect(plan.reply.text).not.toContain('(Fe)');
  });

  it('a scanned body shows safety and minables, undiscovered ones marked', () => {
    const state = buildCopilotState({ scannedBodyIds: ['sol-earth'], discoveredElementIds: [26] });
    const { plan } = run("what's here", state);
    expect(plan.reply.text).toContain('Earth (planet) — scanned · Safety: Safe');
    expect(plan.reply.text).toContain('Iron (Fe)');
    expect(plan.reply.text).toContain('Carbon (C, undiscovered)');
    expect(plan.reply.text).toContain('Luna (moon) — unscanned');
  });

  it.each(['tell me about Earth', 'inspect Luna', 'info on Earth'])(
    '"%s" resolves to that body',
    (text) => {
      expect(parse(text).command?.kind).toBe('body_info');
    }
  );

  it('an unscanned body answers with scan guidance and no leaked details', () => {
    const { proposal, plan } = run('tell me about Earth');
    expect(proposal.command).toEqual({ kind: 'body_info', bodyId: 'sol-earth' });
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('Earth is a planet in Sol');
    expect(plan.reply.text).toContain("hasn't been scanned yet");
    expect(plan.reply.text).toContain('Try saying: "orbit Earth"');
    expect(plan.reply.text).not.toContain('Safety');
    expect(plan.reply.text).not.toContain('Iron');
  });

  it('a scanned body answers with safety and marked minables', () => {
    const state = buildCopilotState({ scannedBodyIds: ['sol-earth'], discoveredElementIds: [6] });
    const { plan } = run('tell me about Earth', state);
    expect(plan.reply.text).toContain('Safety: Safe');
    expect(plan.reply.text).toContain('Carbon (C)');
    expect(plan.reply.text).toContain('Iron (Fe, undiscovered)');
  });

  it('a body only in an unrevealed system is not on the charts and leaks nothing', () => {
    const base = buildCopilotState();
    const state = buildCopilotState({
      universeBodies: {
        ...base.universeBodies,
        ghost: [
          {
            id: 'ghost-phantom',
            systemId: 'ghost',
            parentBodyId: null,
            kind: 'planet',
            name: 'Phantom',
            safety: 'Unsafe',
            resourceHints: ['Au'],
            minableElements: ['Au'],
          },
        ],
      },
    });
    const proposal = parse('tell me about Phantom', state);
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain("isn't on my known charts");
    expect(proposal.rejection).not.toContain('Au');
    expect(proposal.rejection).not.toContain('Unsafe');
  });

  it('system telemetry still wins for a system name', () => {
    expect(parse('tell me about Sol').command).toEqual({ kind: 'info', systemId: 'sol' });
    expect(parse('tell me about Tesla').command).toEqual({ kind: 'info', systemId: 'tesla' });
  });

  it.each([
    'what can I mine here',
    'what can i mine',
    'what elements can I mine here',
    'what resources are here',
    'available elements',
  ])('"%s" on a scanned surface lists marked minables', (text) => {
    const state = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol-earth'],
      discoveredElementIds: [26],
    });
    const { proposal, plan } = run(text, state);
    expect(proposal.command).toEqual({ kind: 'minables_here' });
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('Iron (Fe)');
    expect(plan.reply.text).toContain('Carbon (C, undiscovered)');
  });

  it('minables while orbiting an unscanned body explains scan-first and leaks nothing', () => {
    const state = buildCopilotState({ gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol-earth' });
    const { plan } = run('what can I mine here', state);
    expect(plan.reply.text).toContain("hasn't been scanned yet");
    expect(plan.reply.text).toContain('Try saying: "scan"');
    expect(plan.reply.text).not.toContain('Iron');
    expect(plan.reply.text).not.toContain('Carbon');
  });

  it('minables from the hub summarizes scanned bodies and points at an unscanned one', () => {
    const scanned = buildCopilotState({ scannedBodyIds: ['sol-earth'], discoveredElementIds: [6] });
    const { plan } = run('what can I mine here', scanned);
    expect(plan.reply.text).toContain('Known minables in Sol:');
    expect(plan.reply.text).toContain('Earth: Iron (Fe, undiscovered), Carbon (C)');
    expect(plan.reply.text).toContain("Luna hasn't been scanned yet");

    const blank = run('what can I mine here');
    expect(blank.plan.reply.text).toContain('Nothing scanned to mine in Sol yet.');
    expect(blank.plan.reply.text).toContain("Earth hasn't been scanned yet");
    expect(blank.plan.reply.text).not.toContain('Iron');
  });

  it('minables in transit is an honest pointer, never a list', () => {
    const state = buildCopilotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: 'kepler-186', remainingSeconds: 30, energyCost: 3 },
      scannedBodyIds: ['sol-earth'],
    });
    const { plan } = run('what can I mine here', state);
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('surface of a scanned body');
    expect(plan.reply.text).not.toContain('Iron');
  });

  it('mutating commands sharing these words still parse as before', () => {
    const mining = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });
    expect(parse('mine Fe', mining).command).toEqual({ kind: 'mine', symbol: 'Fe' });
    expect(parse('orbit Earth').command).toEqual({ kind: 'orbit', bodyId: 'sol-earth' });
    expect(parse('scan', buildCopilotState({ scannedSystemIds: [] })).command).toEqual({
      kind: 'scan',
    });
  });
});

describe('typo-tolerant verbs (US-CP-04)', () => {
  const ORBITING = buildCopilotState({
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: 'sol-earth',
    scannedBodyIds: ['sol-earth'],
  });
  const LANDED = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });

  it.each([
    ['stauts', { kind: 'status' }],
    ['crago', { kind: 'cargo' }],
  ])('reads "%s" as the read-only command it typo\'s', (typed, command) => {
    expect(parse(typed).command).toEqual(command);
  });

  it("reads a typo'd mutating verb and names the correction", () => {
    const proposal = parse('landd', ORBITING);
    expect(proposal.command).toEqual({ kind: 'land' });
    expect(proposal.verbCorrection).toEqual({ typed: 'landd', corrected: 'land' });
    expect(proposal.note).toContain('Did you mean “land”?');
  });

  it("reads a typo'd verb in front of its argument", () => {
    expect(parse('orbti earth').command).toEqual({ kind: 'orbit', bodyId: 'sol-earth' });
    expect(parse('mien iron', LANDED).command).toEqual({ kind: 'mine', symbol: 'Fe' });
  });

  it('asks which command a tied typo means instead of guessing', () => {
    const proposal = parse('undok');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain('“undo” or “undock”');
    expect(proposal.rejection).toContain("won't guess");
  });

  it("never lets a typo'd verb override a negation or a question", () => {
    for (const typed of ["don't landd", 'should i landd?']) {
      const proposal = parse(typed, ORBITING);
      expect(proposal.command, typed).toBeNull();
      expect(proposal.rejection, typed).toContain("won't act on a question");
    }
  });

  it('leaves exact verbs exactly as they were', () => {
    const proposal = parse('status');
    expect(proposal.command).toEqual({ kind: 'status' });
    expect(proposal.verbCorrection).toBeUndefined();
    expect(proposal.note).toBeNull();
  });

  it('still finds nothing in a line with no verb, typo or not', () => {
    expect(parseCopilotCommand('hello there, nice weather', buildCopilotState())).toBeNull();
  });
});

describe('element symbols that look like speech-act words', () => {
  it('parses "mine No" as Nobelium, not as a negated command', () => {
    const state = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });
    expect(parse('mine No', state).command).toEqual({ kind: 'mine', symbol: 'No' });
  });
});
