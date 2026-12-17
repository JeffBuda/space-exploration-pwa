import { describe, expect, it } from 'vitest';
import type { Objective } from '@/playkit/autopilot/objective';
import { draftFor, hintAt, type AdviceScene } from './adviceCopy';

const SCENE: AdviceScene = {
  gamePhase: 'STAR_SYSTEM_HUB',
  resultHeld: false,
  route: [],
  bodyScanned: true,
  selectedBodyId: 'b',
  miningSymbol: null,
  systemScanned: true,
  frontierName: null,
  scanAffordable: true,
  extractionSeconds: null,
  names: { node: (id) => `System ${id}`, body: (id) => `Body ${id}` },
};

function scene(overrides: Partial<AdviceScene> = {}): AdviceScene {
  return { ...SCENE, ...overrides };
}

function explicit(objective: Objective, over: Partial<AdviceScene> = {}) {
  const draft = draftFor(objective, scene(over));
  return draft === null ? null : hintAt(draft, 'explicit');
}

describe('advice while orbiting an unscanned body', () => {
  const scan: Objective = { kind: 'SCAN_BODY', bodyId: 'b', newSymbols: ['Fe'] };
  const mine: Objective = { kind: 'MINE', bodyId: 'b', newSymbols: ['Fe'] };

  it('suggests running the scan minigame before landing', () => {
    const orbiting = { gamePhase: 'ORBITING_BODY', bodyScanned: false };
    expect(explicit(scan, orbiting)).toMatchObject({
      text: 'Run the orbital scan of Body b.',
      suggestedUtterance: 'scan',
    });
    expect(explicit(mine, orbiting)).toMatchObject({
      text: 'Scan Body b before landing.',
      suggestedUtterance: 'scan',
    });
  });

  it('starts a landing with "land" once the body is scanned', () => {
    const scanned = { gamePhase: 'ORBITING_BODY', bodyScanned: true, countdownSeconds: 0 };
    expect(explicit(mine, scanned)).toMatchObject({ suggestedUtterance: 'land' });
  });

  it('waits out the rest of an extraction cycle', () => {
    const mining = { gamePhase: 'LANDED_MINING', miningSymbol: 'Fe', extractionSeconds: 7.5 };
    expect(explicit(mine, mining)).toMatchObject({ suggestedUtterance: 'wait 8 seconds' });
  });

  it('waits out a transit and an energy recharge by their seconds', () => {
    const arriving: Objective = { kind: 'ARRIVING', nodeId: 'k', secondsLeft: 61.4 };
    expect(explicit(arriving)).toMatchObject({ suggestedUtterance: 'wait 62 seconds' });
    const energy: Objective = { kind: 'WAIT_FOR_ENERGY', needed: 4, seconds: 1 };
    expect(explicit(energy)).toMatchObject({ suggestedUtterance: 'wait 1 second' });
  });
});

describe('advice beside a frontier', () => {
  const travel: Objective = {
    kind: 'TRAVEL_TO',
    nodeId: 't',
    reason: 'FRONTIER',
    newSymbols: [],
    energyCost: 4,
  };

  it('suggests scanning the frontier instead of travelling to it', () => {
    expect(explicit(travel, { frontierName: 'Tesla' })).toMatchObject({
      suggestedUtterance: 'scan frontier Tesla',
    });
    expect(explicit({ kind: 'EXPLORE_FREELY' }, { frontierName: 'Tesla' })).toMatchObject({
      suggestedUtterance: 'scan frontier Tesla',
    });
  });

  it('suggests scanning this system while standing on an unscanned frontier', () => {
    const mine: Objective = { kind: 'MINE', bodyId: 'b', newSymbols: ['Fe'] };
    expect(explicit(mine, { systemScanned: false })).toMatchObject({
      suggestedUtterance: 'scan',
    });
  });

  it('does not suggest a scan it cannot pay for, off the scannable screens, or over a delivery', () => {
    expect(explicit(travel, { frontierName: 'Tesla', scanAffordable: false })).toMatchObject({
      suggestedUtterance: 'select System t',
    });
    expect(
      explicit(travel, { frontierName: 'Tesla', gamePhase: 'ORBITING_BODY', bodyScanned: true })
    ).toMatchObject({ suggestedUtterance: 'back' });
    const deliver: Objective = { kind: 'COMPLETE_CONTRACT', contractId: 'c' };
    expect(explicit(deliver, { frontierName: 'Tesla' })?.suggestedUtterance).toBeUndefined();
  });
});

describe('advice copy', () => {
  it('has no advice when there is nothing left to chase', () => {
    expect(draftFor({ kind: 'EXPLORE_FREELY' }, SCENE)).toBeNull();
    expect(draftFor({ kind: 'END_GAME' }, SCENE)).toBeNull();
  });

  it('points at a system, naming the elements it may hold, and offers to plot it', () => {
    const travel: Objective = {
      kind: 'TRAVEL_TO',
      nodeId: 'k',
      reason: 'CODEX_HINT',
      newSymbols: ['Fe'],
      energyCost: 3.2,
    };
    const draft = draftFor(travel, SCENE);
    expect(draft && hintAt(draft, 'specific').text).toBe(
      'System k is your best next stop, about 4 EN away. You could find Iron (Fe).'
    );
    expect(explicit(travel)).toMatchObject({
      text: 'Chart a course to System k, about 4 EN away.',
      suggestedUtterance: 'select System k',
    });
  });

  it('says to fly once the route to that system is plotted', () => {
    const travel: Objective = {
      kind: 'TRAVEL_TO',
      nodeId: 'k',
      reason: 'CONTRACT',
      newSymbols: [],
      energyCost: 1,
    };
    expect(explicit(travel, { route: ['a', 'k'] })).toMatchObject({
      text: 'Your route to System k is plotted. Fly it.',
      suggestedUtterance: 'warp',
      rationale: 'Delivering a contract pays out credits.',
    });
  });

  it('gives the runnable first move toward warp from screens that cannot warp', () => {
    const travel: Objective = {
      kind: 'TRAVEL_TO',
      nodeId: 'k',
      reason: 'CODEX_HINT',
      newSymbols: [],
      energyCost: 2,
    };
    const plotted = { route: ['k'] };
    expect(explicit(travel, { ...plotted, gamePhase: 'LANDED_MINING' })).toMatchObject({
      suggestedUtterance: 'takeoff',
    });
    expect(explicit(travel, { ...plotted, gamePhase: 'ORBITING_BODY' })).toMatchObject({
      suggestedUtterance: 'back',
    });
    expect(explicit(travel, { ...plotted, gamePhase: 'SPACEPORT_MARKET' })).toMatchObject({
      suggestedUtterance: 'undock',
    });
    expect(explicit(travel, { ...plotted, gamePhase: 'SPACEPORT_JOB_BOARD' })).toMatchObject({
      suggestedUtterance: 'undock',
    });
    expect(explicit(travel, { ...plotted, gamePhase: 'STAR_SYSTEM_HUB' })).toMatchObject({
      suggestedUtterance: 'warp',
    });
    expect(explicit(travel, { systemScanned: false })).toMatchObject({
      suggestedUtterance: 'scan',
    });
    // A route plotted to another stop: fly it first — plotting the objective
    // system may be refused for doubling back over the route.
    expect(explicit(travel, { route: ['a', 'b'] })).toMatchObject({
      text: 'Fly your plotted route first.',
      suggestedUtterance: 'warp',
    });
  });

  it('points back to a warp-capable screen before a system scan, and scans before landing', () => {
    expect(explicit({ kind: 'SCAN_SYSTEM' }, { gamePhase: 'LANDED_MINING' })).toMatchObject({
      suggestedUtterance: 'takeoff',
    });
    expect(explicit({ kind: 'SCAN_SYSTEM' }, { gamePhase: 'ORBITING_BODY' })).toMatchObject({
      suggestedUtterance: 'back',
    });
    const mine: Objective = { kind: 'MINE', bodyId: 'b', newSymbols: ['Fe'] };
    expect(explicit(mine, { gamePhase: 'ORBITING_BODY', bodyScanned: false })).toMatchObject({
      suggestedUtterance: 'scan',
    });
  });

  it('tells a frontier trip from a hint-led one', () => {
    const frontier: Objective = {
      kind: 'TRAVEL_TO',
      nodeId: 'k',
      reason: 'FRONTIER',
      newSymbols: [],
      energyCost: 1,
    };
    const draft = draftFor(frontier, SCENE);
    expect(draft && hintAt(draft, 'gentle').text).toContain('uncharted systems');
  });

  it('scans a body from the hub by orbiting it, and from orbit by speeding the scan up', () => {
    const scan: Objective = { kind: 'SCAN_BODY', bodyId: 'b', newSymbols: ['Fe'] };
    expect(explicit(scan)).toMatchObject({ suggestedUtterance: 'orbit Body b' });
    expect(explicit(scan, { gamePhase: 'ORBITING_BODY' })).toMatchObject({
      suggestedUtterance: 'scan',
    });
    const bare: Objective = { kind: 'SCAN_BODY', bodyId: 'b', newSymbols: [] };
    const draft = draftFor(bare, SCENE);
    expect(draft && hintAt(draft, 'specific').text).toBe('Body b has not been scanned yet.');
  });

  it('lands before it mines, and mines the first new element once on the surface', () => {
    const mine: Objective = { kind: 'MINE', bodyId: 'b', newSymbols: ['Fe', 'C'] };
    expect(explicit(mine, { gamePhase: 'ORBITING_BODY' })).toMatchObject({
      text: 'Land on Body b.',
      suggestedUtterance: 'land',
    });
    expect(explicit(mine, { gamePhase: 'LANDED_MINING' })).toMatchObject({
      text: 'Mine Fe.',
      suggestedUtterance: 'mine Fe',
    });
  });

  it('says wait, not mine again, when the target element is already being mined', () => {
    const mine: Objective = { kind: 'MINE', bodyId: 'b', newSymbols: ['Fe', 'C'] };
    expect(explicit(mine, { gamePhase: 'LANDED_MINING', miningSymbol: 'Fe' })).toMatchObject({
      suggestedUtterance: 'wait',
    });
    expect(explicit(mine, { gamePhase: 'LANDED_MINING', miningSymbol: 'C' })).toMatchObject({
      suggestedUtterance: 'mine Fe',
    });
  });

  it('keeps the elements of an unscanned body to itself', () => {
    const mine: Objective = { kind: 'MINE', bodyId: 'b', newSymbols: ['Fe'] };
    const draft = draftFor(mine, scene({ bodyScanned: false }));
    expect(draft && hintAt(draft, 'specific').text).toBe(
      'Body b may hold something new once you land.'
    );
  });

  it('asks to scan the system, hand in a contract, wait for energy, wait for arrival', () => {
    expect(explicit({ kind: 'SCAN_SYSTEM' })).toMatchObject({ suggestedUtterance: 'scan' });
    expect(explicit({ kind: 'COMPLETE_CONTRACT', contractId: 'c' })?.text).toContain('Contracts');
    expect(explicit({ kind: 'WAIT_FOR_ENERGY', needed: 4.1, seconds: 75 })?.text).toBe(
      'Your ship needs about 5 EN first. That is roughly 1m 15s of recharging. Give it a moment.'
    );
    expect(explicit({ kind: 'ARRIVING', nodeId: 'k', secondsLeft: 30.2 })?.text).toBe(
      'You are on your way to System k, 31s left.'
    );
    expect(explicit({ kind: 'EVADE_PIRATES' })?.text).toContain('jammer');
  });

  it('gives a phrase only at the explicit level', () => {
    const draft = draftFor({ kind: 'SCAN_SYSTEM' }, SCENE);
    expect(draft && hintAt(draft, 'gentle').suggestedUtterance).toBeUndefined();
    expect(draft && hintAt(draft, 'specific').suggestedUtterance).toBeUndefined();
  });

  it('during a minigame, every draft resolves it with "roll" instead of the paused world move', () => {
    const minigame = { gamePhase: 'MINIGAME' } as const;
    expect(explicit({ kind: 'EVADE_PIRATES' }, minigame)).toMatchObject({
      suggestedUtterance: 'roll',
    });
    const mine: Objective = { kind: 'MINE', bodyId: 'b', newSymbols: ['Fe'] };
    const mineHint = explicit(mine, minigame);
    expect(mineHint?.suggestedUtterance).toBe('roll');
    expect(mineHint?.text).toContain('Roll the d100');
    expect(mineHint?.text).not.toContain('Land on');
    const scan: Objective = { kind: 'SCAN_BODY', bodyId: 'b', newSymbols: ['Fe'] };
    const scanHint = explicit(scan, minigame);
    expect(scanHint?.suggestedUtterance).toBe('roll');
    expect(scanHint?.text).not.toContain('scan');
    const travel: Objective = {
      kind: 'TRAVEL_TO',
      nodeId: 'k',
      reason: 'CODEX_HINT',
      newSymbols: [],
      energyCost: 1,
    };
    expect(explicit(travel, minigame)?.suggestedUtterance).toBe('roll');
  });

  it('sells cargo from every port screen with the runnable first move', () => {
    const sell: Objective = { kind: 'SELL_CARGO', symbol: 'Fe', quantity: 5 };
    expect(explicit(sell, { gamePhase: 'SPACEPORT_MARKET' })).toMatchObject({
      text: 'Sell your 5 Iron (Fe) at this market.',
      suggestedUtterance: 'sell 5 Fe',
    });
    expect(explicit(sell, { gamePhase: 'SPACEPORT_WELCOME' })?.suggestedUtterance).toBe('market');
    expect(explicit(sell, { gamePhase: 'SPACEPORT_JOB_BOARD' })?.suggestedUtterance).toBe('port');
    expect(explicit(sell, { gamePhase: 'STAR_SYSTEM_HUB' })?.suggestedUtterance).toBe('port');
    expect(explicit(sell, { gamePhase: 'LANDED_MINING' })?.suggestedUtterance).toBe('takeoff');
    expect(explicit(sell, { gamePhase: 'ORBITING_BODY' })?.suggestedUtterance).toBe('back');
  });

  it('a finance trip is not preempted by a frontier scan', () => {
    const finance: Objective = {
      kind: 'TRAVEL_TO',
      nodeId: 'sol',
      reason: 'FINANCE',
      newSymbols: [],
      energyCost: 3,
    };
    expect(explicit(finance, { frontierName: 'Tesla' })).toMatchObject({
      text: 'Chart a course to System sol to sell your cargo, about 3 EN away.',
      suggestedUtterance: 'select System sol',
    });
  });

  it('heads back toward the hub when the hinted body is not the one underfoot', () => {
    const scan: Objective = { kind: 'SCAN_BODY', bodyId: 'sol-luna', newSymbols: ['Sn'] };
    expect(
      explicit(scan, { gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' })
    ).toMatchObject({
      text: 'Take off first — then scan Body sol-luna.',
      suggestedUtterance: 'takeoff',
    });
    expect(
      explicit(scan, { gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol-earth' })
    ).toMatchObject({
      text: 'Return to the system hub first — then scan Body sol-luna.',
      suggestedUtterance: 'back',
    });
  });

  it('outside a minigame the land and scan moves are unchanged', () => {
    const mine: Objective = { kind: 'MINE', bodyId: 'b', newSymbols: ['Fe'] };
    expect(explicit(mine, { gamePhase: 'ORBITING_BODY' })?.suggestedUtterance).toBe('land');
    const scan: Objective = { kind: 'SCAN_BODY', bodyId: 'b', newSymbols: [] };
    expect(explicit(scan, { gamePhase: 'ORBITING_BODY' })?.suggestedUtterance).toBe('scan');
  });
});
