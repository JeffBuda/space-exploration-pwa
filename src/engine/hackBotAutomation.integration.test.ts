/**
 * The hacked-freighter loop through the real reducer, the real PyBot VM and the real ledger:
 * breach, edit, arm, and the bot follows the edited script; a faulty script stops only its own bot;
 * an unhacked bot trades into its own account; an unaffordable purchase faults; and a long absence
 * is capped and re-anchors the fleet.
 */
import { describe, expect, it } from 'vitest';
import { gameHackBotTurns, gameReducer } from '@/game/gameReducer';
import { MINIGAME_DEFS } from '@/minigames';
import { fleetWorld, seededTestBot } from '@/test/hackBotFixtures';
import { HACK_BOT_CATCH_UP_CAP_SECONDS } from './hackBotConstants';
import type { GameAction, GameState } from './gameStateMachine.types';
import type { HackBotRecord } from './hackBot.types';
import { HACK_BREACH_COST_CREDITS, rollHackBreach } from './hackBreach';
import { resolveOfflineProgression } from './offlineProgression';

const HOME = 'sol-earth-port';
const AWAY = 'alpha-ring-port';
const DAY = HACK_BOT_CATCH_UP_CAP_SECONDS;

const SHUTTLE = [
  'from pybot.v1.freighter import route',
  '',
  'def main():',
  '    return route.depart(route.lanes()[0].to)',
  '',
].join('\n');

const WAIT = 'def main():\n    return None\n';

function start(bots: readonly HackBotRecord[], overrides: Partial<GameState> = {}): GameState {
  return fleetWorld(bots, { currentLocationId: HOME, ...overrides });
}

function tick(state: GameState, seconds: number): GameState {
  return gameReducer(state, {
    type: 'TICK',
    payload: { deltaMs: seconds * 1000, deltaSeconds: seconds, destinationHasSpaceport: false },
  });
}

function runFor(state: GameState, seconds: number, step = 60): GameState {
  return Array.from({ length: Math.ceil(seconds / step) }).reduce<GameState>(
    (current) => tick(current, step),
    state
  );
}

function dispatch(state: GameState, action: GameAction): GameState {
  return gameReducer(state, action);
}

function botOf(state: GameState, id = 'bot-1'): HackBotRecord {
  const found = (state.hackBots ?? []).find((bot) => bot.id === id);
  if (found === undefined) throw new Error(`no bot ${id}`);
  return found;
}

/** Breaches `botId` by playing the Password Haxr run it opens to a win, then acknowledging the result. */
function hack(state: GameState, botId: string): GameState {
  const started = dispatch(state, { type: 'HACK_BOT_BREACH', payload: { botId } });
  const active = started.minigames.active;
  if (!active) throw new Error('the breach opened no run');
  const log = MINIGAME_DEFS.PASSWORD_HAXR.solve(active.key, active);
  const held = dispatch(started, { type: 'MINIGAME_SUBMIT', payload: { log } });
  return dispatch(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
}

/** A bot whose breach roll succeeds at its first attempt, found by trying the run's seeded rolls. */
function breachableBot(): HackBotRecord {
  const base = fleetWorld([seededTestBot()]);
  const candidates = Array.from({ length: 40 }, (_, index) =>
    seededTestBot({ id: `bot-${String(index + 1)}` })
  );
  const lucky = candidates.find((bot) => rollHackBreach(base, bot).succeeded);
  if (lucky === undefined) throw new Error('no bot with a winning first roll');
  return lucky;
}

/** The ledger lines the fleet wrote; the ship's own hourly maintenance bills are not the fleet's. */
function fleetLines(state: GameState) {
  return state.financialLedger.filter((entry) => entry.kind !== 'MAINTENANCE_BILL');
}

function ledgerKinds(state: GameState): readonly string[] {
  return fleetLines(state).map((entry) => entry.kind);
}

function booked(state: GameState): number {
  return state.financialLedger.reduce((sum, entry) => sum + entry.deltaCredits, 0);
}

function fleetNet(state: GameState): number {
  return fleetLines(state).reduce((sum, entry) => sum + entry.deltaCredits, 0);
}

describe('hack, edit, arm: the freighter follows the edited script', () => {
  const lucky = breachableBot();
  const world = start([{ ...lucky, nextTurnAtSeconds: 0 }]);

  const breached = hack(world, lucky.id);
  const edited = dispatch(breached, {
    type: 'HACK_BOT_ARM',
    payload: { botId: lucky.id, source: SHUTTLE, isRestoredDefault: false },
  });

  it('breaching takes the bot over on the skim settlement and charges the attempt', () => {
    expect(botOf(breached, lucky.id)).toMatchObject({ hijacked: true, settlement: 'skim' });
    expect(breached.credits).toBe(world.credits - HACK_BREACH_COST_CREDITS);
    expect(ledgerKinds(breached)).toEqual(['HACK_BREACH']);
  });

  it('before the edit it trades by its generated script, and the player is paid the profit', () => {
    const trading = runFor(breached, 3 * 3600);
    expect(ledgerKinds(trading)).toContain('HACK_BOT_PAYOUT');
    expect(fleetNet(trading) - fleetNet(breached)).toBeGreaterThan(0);
  });

  it('the edit is stored and the bot runs it at once', () => {
    expect(botOf(edited, lucky.id).armedScriptSource).toBe(SHUTTLE);
    expect(botOf(edited, lucky.id).nextTurnAtSeconds).toBeLessThanOrEqual(edited.elapsedSeconds);
  });

  it('after the edit it only flies: no purchase, no sale, no credits, and it keeps moving', () => {
    const flying = runFor(edited, 3 * 3600);
    const bot = botOf(flying, lucky.id);
    expect(bot.status).toBe('ACTIVE');
    expect(bot.cargo).toBeNull();
    expect(ledgerKinds(flying)).toEqual(['HACK_BREACH']);
    expect(flying.credits).toBe(edited.credits + (booked(flying) - booked(edited)));
    expect(bot.turnsRun).toBeGreaterThan(4);
  });

  it('restoring the default sends it back to trading', () => {
    const restored = dispatch(edited, {
      type: 'HACK_BOT_ARM',
      payload: { botId: lucky.id, source: '', isRestoredDefault: true },
    });
    expect(botOf(restored, lucky.id).armedScriptSource).toBeUndefined();
    expect(ledgerKinds(runFor(restored, 3 * 3600))).toContain('HACK_BOT_PAYOUT');
  });
});

describe('faults stay with the bot that caused them', () => {
  const hackedPair = start([
    seededTestBot({
      id: 'bot-1',
      seqId: 1,
      hijacked: true,
      settlement: 'skim',
      nextTurnAtSeconds: 0,
    }),
    seededTestBot({
      id: 'bot-2',
      seqId: 2,
      hijacked: true,
      settlement: 'skim',
      nextTurnAtSeconds: 0,
    }),
  ]);
  const arm = (state: GameState, botId: string, source: string): GameState =>
    dispatch(state, { type: 'HACK_BOT_ARM', payload: { botId, source, isRestoredDefault: false } });

  it('a script error stops that bot, names its line, and leaves the other trading', () => {
    const broken = arm(hackedPair, 'bot-1', 'def main():\n    return missing_name\n');
    const later = runFor(broken, 3 * 3600);
    expect(botOf(later, 'bot-1').status).toBe('FAULT');
    expect(botOf(later, 'bot-1').lastFaultDump?.line).toBeGreaterThan(0);
    expect(botOf(later, 'bot-1').lastFaultDump?.trace).toMatch(/NameError|missing_name/);
    expect(botOf(later, 'bot-2').status).toBe('ACTIVE');
    expect(ledgerKinds(later)).toContain('HACK_BOT_PAYOUT');
  });

  it('a command the game refuses stops that bot with no script line', () => {
    const script = [
      'from pybot.v1.freighter import trade',
      '',
      'def main():',
      '    return trade.buy("UNOBTAINIUM", 1)',
      '',
    ].join('\n');
    const later = runFor(arm(hackedPair, 'bot-1', script), 600);
    expect(botOf(later, 'bot-1')).toMatchObject({ status: 'FAULT' });
    expect(botOf(later, 'bot-1').lastFaultDump?.line).toBe(0);
    expect(botOf(later, 'bot-1').lastFaultDump?.trace).toMatch(/does not trade UNOBTAINIUM/);
    expect(botOf(later, 'bot-2').status).toBe('ACTIVE');
  });

  it('a script too large to arm is refused and the bot keeps its old script', () => {
    const refused = arm(hackedPair, 'bot-1', 'x'.repeat(40_000));
    expect(botOf(refused, 'bot-1')).toEqual(botOf(hackedPair, 'bot-1'));
  });
});

describe('settlement through the real books', () => {
  it('an unhacked freighter trades into its own account: the player sees no credits at all', () => {
    const world = start([seededTestBot({ nextTurnAtSeconds: 0 })]);
    const later = runFor(world, 6 * 3600);
    expect(botOf(later).turnsRun).toBeGreaterThan(5);
    expect(fleetLines(later)).toEqual([]);
    expect(later.credits).toBe(world.credits + booked(later));
    expect(botOf(later).earnedCredits).toBeUndefined();
  });

  it('a player-settled purchase the player cannot afford stops the bot and takes nothing', () => {
    const world = start(
      [seededTestBot({ hijacked: true, settlement: 'player', nextTurnAtSeconds: 0 })],
      { credits: 5 }
    );
    const later = runFor(world, 600);
    expect(botOf(later).status).toBe('FAULT');
    expect(botOf(later).lastFaultDump?.trace).toMatch(/insufficient credits/i);
    expect(later.credits).toBe(5);
    expect(later.financialLedger).toEqual([]);
  });

  it('a player-settled bot books each purchase and each payout, and the books balance', () => {
    const world = start([
      seededTestBot({ hijacked: true, settlement: 'player', nextTurnAtSeconds: 0 }),
    ]);
    const later = runFor(world, 6 * 3600);
    const kinds = new Set(ledgerKinds(later));
    expect(kinds).toEqual(new Set(['HACK_BOT_PURCHASE', 'HACK_BOT_PAYOUT']));
    expect(later.credits).toBe(world.credits + booked(later));
    expect(fleetNet(later)).toBeGreaterThan(0);
  });
});

describe('a long absence', () => {
  const NOW_MS = 1_000;
  const waiting = (overrides: Partial<HackBotRecord>): HackBotRecord =>
    seededTestBot({
      hijacked: true,
      settlement: 'skim',
      armedScriptSource: WAIT,
      nodeId: AWAY,
      cargo: { symbol: 'ORE', qty: 5, costCredits: 50 },
      nextTurnAtSeconds: 0,
      ...overrides,
    });

  const away = (days: number, bots: readonly HackBotRecord[]): GameState =>
    resolveOfflineProgression(
      start(bots),
      NOW_MS + days * DAY * 1000,
      NOW_MS,
      false,
      undefined,
      undefined,
      gameHackBotTurns
    ).state;

  it('sends a freighter home with its cargo when the absence is beyond the cap', () => {
    const state = away(3, [waiting({ id: 'bot-1' })]);
    expect(botOf(state)).toMatchObject({ nodeId: HOME, leg: null, status: 'ACTIVE' });
    expect(botOf(state).cargo).toEqual({ symbol: 'ORE', qty: 5, costCredits: 50 });
  });

  it('leaves a freighter where it is when the absence is within the cap', () => {
    expect(botOf(away(0.5, [waiting({ id: 'bot-1' })])).nodeId).toBe(AWAY);
  });

  it('leaves a faulted freighter where it stopped', () => {
    const faulted = waiting({ id: 'bot-1', status: 'FAULT' });
    expect(botOf(away(3, [faulted])).nodeId).toBe(AWAY);
  });

  it('simulates only the last 24 game hours of a trading fleet', () => {
    const trader = seededTestBot({ id: 'bot-1', hijacked: true, nextTurnAtSeconds: 0 });
    const oneDay = botOf(away(1, [trader])).turnsRun;
    const threeDays = botOf(away(3, [trader])).turnsRun;
    expect(oneDay).toBeGreaterThan(50);
    expect(threeDays).toBeLessThan(oneDay * 1.5);
  });
});
