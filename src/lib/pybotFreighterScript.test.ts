import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { buildTurnInput } from '@/engine/hackBotContext';
import { disabledHackBotScript, defaultScriptOf } from '@/engine/hackBotTemplates';
import { checkSource } from '@/pybot/check/check';
import { runFreighterScript } from '@/pybot/host/freighterHost';
import { seedPyBotRng } from '@/lib/pybotRng';
import { buildFreighterHostContext } from '@/lib/pybotFreighterRunner';
import { checkFreighterScript } from '@/lib/pybotFreighterCheck';
import { expectNoNpcWord } from '@/test/noNpcCopy';

const SEEDS = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta'];

function seededBots(seed: string): {
  readonly state: GameState;
  readonly bots: readonly HackBotRecord[];
} {
  const state = createInitialGameState(seed);
  return { state, bots: state.hackBots ?? [] };
}

function runAt(state: GameState, bot: HackBotRecord, nodeId: string, held: number) {
  const input = buildTurnInput(state, {
    ...bot,
    nodeId,
    cargo: held > 0 ? { symbol: bot.symbol, qty: held, costCredits: held } : null,
  });
  return runFreighterScript(buildFreighterHostContext(input), input.source, {
    memory: input.memory,
    rng: seedPyBotRng(input.rngScope),
  });
}

describe('the generated freighter script', () => {
  it('passes the real Check for the freighter target, for every freighter of several universes', () => {
    for (const seed of SEEDS) {
      const { state, bots } = seededBots(seed);
      expect(bots.length, seed).toBeGreaterThanOrEqual(1);
      for (const bot of bots) {
        const outcome = checkSource(defaultScriptOf(bot, state), { target: 'freighter' });
        expect(outcome.ok, `${seed} ${bot.id}`).toBe(true);
        expect(checkFreighterScript(defaultScriptOf(bot, state)), `${seed} ${bot.id}`).toBeNull();
      }
    }
  });

  it('documents every hop of the route as a comment with names, light years and flight time', () => {
    const { state, bots } = seededBots('alpha');
    const bot = bots[0];
    expect(bot).toBeDefined();
    if (bot === undefined) return;
    const script = defaultScriptOf(bot, state);
    const hopLines = script.split('\n').filter((line) => /^#\s+hop \d+:/.test(line));
    expect(hopLines).toHaveLength(bot.route.length);
    for (const line of hopLines) {
      expect(line).toMatch(/->/);
      expect(line).toMatch(/\d+\.\d ly/);
      expect(line).toMatch(/\d+h \d{2}m/);
    }
    expect(script).toContain('from pybot.v1.freighter import log, notes, route, trade');
    for (const nodeId of bot.route) expect(script).toContain(JSON.stringify(nodeId));
  });

  it('buys the batch at the home port, sells everything at the away port and flies on otherwise', () => {
    for (const seed of SEEDS) {
      const { state, bots } = seededBots(seed);
      for (const bot of bots) {
        const label = `${seed} ${bot.id}`;
        const buy = runAt(state, bot, bot.homePortId, 0);
        expect(buy.fault, label).toBeNull();
        expect(buy.command, label).toEqual({ kind: 'buy', symbol: bot.symbol, qty: bot.batchQty });
        const sell = runAt(state, bot, bot.awayPortId, bot.batchQty);
        expect(sell.fault, label).toBeNull();
        expect(sell.command, label).toEqual({
          kind: 'sell',
          symbol: bot.symbol,
          qty: bot.batchQty,
        });
        const away = runAt(state, bot, bot.homePortId, bot.batchQty);
        expect(away.command?.kind, label).toBe('depart');
      }
    }
  });

  it('keeps the loop position in notes so a route that revisits a port does not bounce', () => {
    const { state, bots } = seededBots('alpha');
    const revisiting = bots.find((bot) => new Set(bot.route).size < bot.route.length);
    const bot = revisiting ?? bots[0];
    if (bot === undefined) throw new Error('no freighters seeded');
    const first = runAt(state, bot, bot.homePortId, bot.batchQty);
    expect(first.memory).toHaveProperty('stop', 1);
  });

  it('writes no player-facing "NPC" in the script text', () => {
    const { state, bots } = seededBots('alpha');
    for (const bot of bots) expectNoNpcWord(defaultScriptOf(bot, state));
  });
});

describe('the cleared script', () => {
  it('passes Check and waits', () => {
    expect(checkFreighterScript(disabledHackBotScript())).toBeNull();
    const { state, bots } = seededBots('alpha');
    const bot = bots[0];
    if (bot === undefined) throw new Error('no freighters seeded');
    const input = buildTurnInput(state, bot);
    const result = runFreighterScript(buildFreighterHostContext(input), disabledHackBotScript(), {
      memory: {},
      rng: seedPyBotRng('x'),
    });
    expect(result.fault).toBeNull();
    expect(result.command).toBeNull();
  });
});

describe('the freighter Check', () => {
  it('refuses an empty script and a ship module, naming the line', () => {
    expect(checkFreighterScript('   ')).toMatch(/empty/i);
    const ship = 'from pybot.v1 import ship\n\ndef main():\n    return None\n';
    expect(checkFreighterScript(ship)).toMatch(/^Line \d+:/);
  });
});
