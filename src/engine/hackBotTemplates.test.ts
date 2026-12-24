import { describe, expect, it } from 'vitest';
import {
  createSeededHackBot,
  defaultScriptOf,
  generateArbitrageBotScript,
  type SeedHackBotParams,
} from './hackBotTemplates';

const PARAMS = {
  homePortId: 'sol-earth-port',
  awayPortId: 'alpha-ring-port',
  symbol: 'ORE',
  dummyAccountLabel: 'ACCT-ABC-904',
  batchQty: 5,
};

const SEED: SeedHackBotParams = {
  ...PARAMS,
  id: 'bot-1',
  name: 'Freighter Bot 1',
  archetype: 'arbitrage',
  route: ['sol-earth-port', 'alpha-ring-port'],
  phaseSeconds: 0,
};

describe('generateArbitrageBotScript', () => {
  it('is deterministic: identical inputs give a byte-identical script', () => {
    expect(generateArbitrageBotScript(PARAMS)).toBe(generateArbitrageBotScript({ ...PARAMS }));
  });

  it('declares the ports, account, symbol and quantity constants', () => {
    const script = generateArbitrageBotScript(PARAMS);

    expect(script).toContain('HOME_PORT = "sol-earth-port"');
    expect(script).toContain('AWAY_PORT = "alpha-ring-port"');
    expect(script).toContain('SETTLEMENT_ACCT = "ACCT-ABC-904"');
    expect(script).toContain('SYMBOL = "ORE"');
    expect(script).toContain('BATCH_QTY = 5');
  });

  it('defines on_tick that buys, warps, sells and loops back', () => {
    const script = generateArbitrageBotScript(PARAMS);

    expect(script).toContain('def on_tick(ctx, mem):');
    expect(script).toContain('buy(HOME_PORT, SYMBOL, BATCH_QTY, SETTLEMENT_ACCT)');
    expect(script).toContain('warp_toward(AWAY_PORT)');
    expect(script).toContain('sell(AWAY_PORT, SYMBOL, BATCH_QTY, SETTLEMENT_ACCT)');
    expect(script).toContain('warp_toward(HOME_PORT)');
  });

  it('escapes quotes in values so they cannot break the Python literal', () => {
    const script = generateArbitrageBotScript({ ...PARAMS, symbol: 'OR"E' });
    expect(script).toContain('SYMBOL = "OR\\"E"');
  });
});

describe('createSeededHackBot', () => {
  it('starts active, unhacked and with empty memory', () => {
    const bot = createSeededHackBot(SEED);

    expect(bot.hijacked).toBe(false);
    expect(bot.status).toBe('ACTIVE');
    expect(bot.memory).toEqual({});
    expect(bot.lastFaultDump).toBeUndefined();
  });

  it('arms the default script so armed and default match at seed time', () => {
    const bot = createSeededHackBot(SEED);

    expect(bot.armedScriptSource).toBeUndefined();
    expect(defaultScriptOf(bot)).toBe(generateArbitrageBotScript(PARAMS));
  });

  it('copies identity and route fields from the params', () => {
    const bot = createSeededHackBot(SEED);

    expect(bot).toMatchObject({
      id: 'bot-1',
      name: 'Freighter Bot 1',
      archetype: 'arbitrage',
      route: ['sol-earth-port', 'alpha-ring-port'],
      phaseSeconds: 0,
      homePortId: 'sol-earth-port',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
    });
  });
});
