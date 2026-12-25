import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import { seededTestBot } from '@/test/hackBotFixtures';
import {
  MAP_BADGE_ORDER,
  badgeKindsOf,
  badgeSummaryOf,
  buildMapBadges,
  type MapBadge,
} from './mapBadges';

const base: GameState = { ...createInitialGameState('map-badges-seed'), hackBots: [] };
const SHOWN = Object.fromEntries(Object.keys(base.universeNodes).map((id) => [id, true]));
const [HOME = 'sol', FAR = 'sol'] = Object.keys(base.universeNodes);
const at = (overrides: Partial<GameState>): GameState => ({ ...base, ...overrides });
const badgesAt = (state: GameState, nodeId: string): readonly MapBadge[] =>
  buildMapBadges(state, SHOWN)[nodeId] ?? [];

const contract = (overrides: Partial<ActiveContract> = {}): ActiveContract => ({
  id: 'c1',
  kind: 'passenger',
  distanceTier: 'local',
  deadlineBucket: 'session',
  passengerName: 'Ada Okafor',
  originSystemId: HOME,
  destinationSystemId: FAR,
  hopCount: 1,
  timeLimitSeconds: 7200,
  bidCredits: 100,
  depositCredits: 20,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: 7200,
  ...overrides,
});

const bot = (overrides = {}) =>
  seededTestBot({ hijacked: true, nodeId: FAR, leg: null, ...overrides });

describe('buildMapBadges: deliveries', () => {
  it('badges the destination of each active contract with who or what is due and when', () => {
    const state = at({ activeContracts: [contract()] });
    const [badge] = badgesAt(state, FAR);
    expect(badge?.kind).toBe('delivery');
    expect(badge?.tone).toBe('info');
    expect(badge?.summary).toBe('1 delivery due');
    expect(badge?.lines).toEqual(['Deliver Ada Okafor · 2h left']);
  });

  it('counts several deliveries to one star and words an untimed supply order', () => {
    const state = at({
      activeContracts: [
        contract(),
        contract({
          id: 'c2',
          kind: 'element_supply',
          passengerName: undefined,
          elementSymbol: 'Fe',
          elementQuantity: 12,
          timeLimitSeconds: null,
          remainingSeconds: null,
        }),
      ],
    });
    const [badge] = badgesAt(state, FAR);
    expect(badge?.count).toBe(2);
    expect(badge?.summary).toBe('2 deliveries due');
    expect(badge?.lines[1]).toBe('Deliver 12 Fe · no deadline');
  });

  it('turns urgent under ten minutes, danger once expired, and success when it can be handed in', () => {
    const urgent = at({ activeContracts: [contract({ remainingSeconds: 300 })] });
    expect(badgesAt(urgent, FAR)[0]?.tone).toBe('warning');
    const expired = at({ activeContracts: [contract({ remainingSeconds: 0 })] });
    expect(badgesAt(expired, FAR)[0]?.tone).toBe('danger');
    const ready = at({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: FAR,
      activeContracts: [contract()],
    });
    const [badge] = badgesAt(ready, FAR);
    expect(badge?.tone).toBe('success');
    expect(badge?.lines[0]).toContain('ready to hand in');
  });
});

describe('buildMapBadges: colonies', () => {
  const body = Object.values(base.universeBodies).flat()[0];
  if (!body) throw new Error('fixture has no body');
  const colony = {
    bodyId: body.id,
    profitSharePct: 7,
    establishedAtElapsedSeconds: 0,
    totalProfitCr: 1234,
  };

  it('badges the system of an active colony with its share and earnings', () => {
    const [badge] = badgesAt(at({ colonies: [colony] }), body.systemId);
    expect(badge?.kind).toBe('colony');
    expect(badge?.tone).toBe('success');
    expect(badge?.lines).toEqual([`${body.name} · 7% share · 1,234 CR earned`]);
  });

  it('marks a colony still being built as a warning with the share earned so far', () => {
    const state = at({
      colonyEstablishments: [
        { bodyId: body.id, progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    });
    const [badge] = badgesAt(state, body.systemId);
    expect(badge?.tone).toBe('warning');
    expect(badge?.lines[0]).toContain('building');
  });

  it('badges every build under way, one line each', () => {
    const others = Object.values(base.universeBodies)
      .flat()
      .filter((candidate) => candidate.systemId === body.systemId && candidate.id !== body.id);
    if (others.length === 0) throw new Error('fixture lacks a second body in the system');
    const state = at({
      colonyEstablishments: [
        { bodyId: body.id, progressSeconds: 0, establishedAtElapsedSeconds: 0 },
        { bodyId: others[0].id, progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    });
    const [badge] = badgesAt(state, body.systemId);
    expect(badge?.count).toBe(2);
    expect(badge?.lines.join('\n')).toContain(body.name);
    expect(badge?.lines.join('\n')).toContain(others[0].name);
  });

  it('counts an active colony and a build on the same star together, worst tone first', () => {
    const other = Object.values(base.universeBodies)
      .flat()
      .find((candidate) => candidate.systemId === body.systemId && candidate.id !== body.id);
    if (!other) return;
    const state = at({
      colonies: [colony],
      colonyEstablishments: [
        { bodyId: other.id, progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    });
    const [badge] = badgesAt(state, body.systemId);
    expect(badge?.count).toBe(2);
    expect(badge?.tone).toBe('warning');
  });
});

describe('buildMapBadges: freighters', () => {
  it('shows a hacked bot at the port it is docked at, with its status and hold', () => {
    const [badge] = badgesAt(at({ hackBots: [bot({ status: 'ACTIVE' })] }), FAR);
    expect(badge?.kind).toBe('bot');
    expect(badge?.tone).toBe('success');
    expect(badge?.lines[0]).toMatch(/running · docked · empty hold$/);
  });

  it('shows a bot in flight at the port it is flying to, and flags a fault', () => {
    const flying = bot({
      nodeId: HOME,
      leg: { toNodeId: FAR, arriveAtSeconds: 50 },
      cargo: { symbol: 'Fe', qty: 4, costCredits: 8 },
      status: 'FAULT',
    });
    const [badge] = badgesAt(at({ hackBots: [flying] }), FAR);
    expect(badge?.tone).toBe('danger');
    expect(badge?.lines[0]).toMatch(/stopped on a fault · flying in · 4 Fe aboard$/);
    expect(badgesAt(at({ hackBots: [flying] }), HOME)).toEqual([]);
  });

  it('flags an idle bot as a warning and ignores a bot the player has not hacked', () => {
    expect(badgesAt(at({ hackBots: [bot({ status: 'IDLE' })] }), FAR)[0]?.tone).toBe('warning');
    expect(badgesAt(at({ hackBots: [bot({ hijacked: false })] }), FAR)).toEqual([]);
  });

  it('offers a breach only for a freighter docked where the ship is', () => {
    const drifting = bot({ hijacked: false, nodeId: FAR });
    const here = at({ currentLocationId: FAR, activeHop: null, hackBots: [drifting] });
    const [badge] = badgesAt(here, FAR);
    expect(badge?.kind).toBe('freighter');
    expect(badge?.lines[0]).toBe(
      'A freighter is drifting here · breach it from the spaceport for 30 CR'
    );
    const missed = at({
      currentLocationId: FAR,
      activeHop: null,
      hackBots: [{ ...drifting, breachAttempts: 1 }],
    });
    expect(badgesAt(missed, FAR)[0]?.lines[0]).toMatch(/^The breach failed; a freighter/);
    const elsewhere = at({ currentLocationId: HOME, hackBots: [drifting] });
    expect(badgesAt(elsewhere, FAR)).toEqual([]);
  });
});

describe('buildMapBadges: placement', () => {
  it('leaves out a star the map does not show', () => {
    const state = at({ activeContracts: [contract()] });
    expect(buildMapBadges(state, { [HOME]: true })).toEqual({});
  });

  it('orders the badges on a star: delivery, colony, bot, freighter', () => {
    const state = at({
      currentLocationId: FAR,
      activeHop: null,
      activeContracts: [contract()],
      hackBots: [bot(), bot({ id: 'bot-2', hijacked: false })],
    });
    expect(badgesAt(state, FAR).map((badge) => badge.kind)).toEqual([
      'delivery',
      'bot',
      'freighter',
    ]);
  });

  it('lists the kinds in use in key order and words the badges for a screen reader', () => {
    const state = at({
      activeContracts: [contract()],
      hackBots: [bot()],
    });
    const badges = buildMapBadges(state, SHOWN);
    expect(badgeKindsOf(badges)).toEqual(
      MAP_BADGE_ORDER.filter((kind) => kind !== 'colony' && kind !== 'freighter')
    );
    expect(badgeSummaryOf(badges[FAR])).toBe('1 delivery due, 1 hacked bot');
    expect(badgeSummaryOf(undefined)).toBe('');
  });
});
