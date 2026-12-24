import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import {
  applyHackBotFault,
  armHackBotScript,
  armedScriptOf,
  commitRestoredDefault,
  readHackBotSource,
  resolveSettlementAccount,
  validateHackBotScript,
} from './hackBotExecutor';
import { createSeededHackBot, defaultScriptOf } from './hackBotTemplates';
import type { HackBotRecord } from './hackBot.types';

const LABEL = 'ACCT-ABC-904';

/** A trading script whose buy and sell settle to the given account values, bound as constants. */
function scriptWith(buyAccount: string, sellAccount: string): string {
  return [
    'HOME_PORT = "sol-earth-port"',
    'AWAY_PORT = "alpha-ring-port"',
    'SYMBOL = "ORE"',
    `BUY_ACCT = ${JSON.stringify(buyAccount)}`,
    `SELL_ACCT = ${JSON.stringify(sellAccount)}`,
    'def on_tick(ctx, mem):',
    '    if ctx.node == HOME_PORT:',
    '        buy(HOME_PORT, SYMBOL, 5, BUY_ACCT)',
    '        warp_toward(AWAY_PORT)',
    '    elif ctx.node == AWAY_PORT:',
    '        sell(AWAY_PORT, SYMBOL, 5, SELL_ACCT)',
    '        warp_toward(HOME_PORT)',
  ].join('\n');
}

function seededBot(): HackBotRecord {
  return deepFreeze(
    createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot 1',
      archetype: 'arbitrage',
      route: ['sol-earth-port', 'alpha-ring-port'],
      phaseSeconds: 0,
      homePortId: 'sol-earth-port',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: LABEL,
      batchQty: 5,
    })
  );
}

describe('resolveSettlementAccount', () => {
  it('recognises the dummy account and its own label as NPC_DUMMY', () => {
    expect(resolveSettlementAccount('NPC_DUMMY')).toBe('NPC_DUMMY');
    expect(resolveSettlementAccount(LABEL, LABEL)).toBe('NPC_DUMMY');
  });

  it('recognises the player account and its alias as PLAYER_PRIMARY', () => {
    expect(resolveSettlementAccount('PLAYER_PRIMARY')).toBe('PLAYER_PRIMARY');
    expect(resolveSettlementAccount('PLAYER_ACCT')).toBe('PLAYER_PRIMARY');
  });

  it('rejects unknown, empty and prototype-like strings', () => {
    expect(resolveSettlementAccount('ACCT-ZZZ-000', LABEL)).toBeNull();
    expect(resolveSettlementAccount('')).toBeNull();
    expect(resolveSettlementAccount('constructor')).toBeNull();
    expect(resolveSettlementAccount('__proto__')).toBeNull();
  });

  it('does not accept the label when none was supplied for the bot', () => {
    expect(resolveSettlementAccount(LABEL)).toBeNull();
  });
});

describe('validateHackBotScript', () => {
  it('accepts full redirection, with the player on both buy and sell', () => {
    expect(validateHackBotScript(scriptWith('PLAYER_PRIMARY', 'PLAYER_PRIMARY'), LABEL)).toEqual({
      ok: true,
    });
  });

  it('accepts net-proceeds skim, with the dummy on buy and the player on sell', () => {
    expect(validateHackBotScript(scriptWith('NPC_DUMMY', 'PLAYER_PRIMARY'), LABEL)).toEqual({
      ok: true,
    });
  });

  it('accepts the generated default script for its own dummy label', () => {
    expect(validateHackBotScript(defaultScriptOf(seededBot()), LABEL)).toEqual({ ok: true });
  });

  it('rejects an empty or whitespace-only script', () => {
    expect(validateHackBotScript('   \n')).toMatchObject({ ok: false });
  });

  it('rejects a script without def on_tick', () => {
    const result = validateHackBotScript('buy(HOME, "X", 1, "PLAYER_PRIMARY")');
    expect(result).toMatchObject({ ok: false });
  });

  it('rejects a disallowed verb', () => {
    const result = validateHackBotScript(
      'def on_tick(ctx, mem):\n    transfer_credits("PLAYER_PRIMARY", 500)',
      LABEL
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('transfer_credits');
  });

  it('rejects a second function definition', () => {
    const result = validateHackBotScript(
      'def on_tick(ctx, mem):\n    pass\ndef helper():\n    pass',
      LABEL
    );
    expect(result).toMatchObject({ ok: false });
  });

  it('rejects a trade settled to an unknown account', () => {
    const result = validateHackBotScript(scriptWith('ACCT-ZZZ-000', 'PLAYER_PRIMARY'), LABEL);
    expect(result).toMatchObject({ ok: false });
  });

  it('rejects a trade whose account name is never bound to a string', () => {
    const script = scriptWith('PLAYER_PRIMARY', 'PLAYER_PRIMARY').replace(
      'buy(HOME_PORT, SYMBOL, 5, BUY_ACCT)',
      'buy(HOME_PORT, SYMBOL, 5, MYSTERY_ACCT)'
    );
    expect(validateHackBotScript(script, LABEL)).toMatchObject({ ok: false });
  });

  it('rejects a trade with no account argument', () => {
    const result = validateHackBotScript('def on_tick(ctx, mem):\n    sell(AWAY)', LABEL);
    expect(result).toMatchObject({ ok: false });
  });

  it('ignores a disallowed name that only appears inside a comment', () => {
    const script = `# print(secret)\n${scriptWith('PLAYER_PRIMARY', 'PLAYER_PRIMARY')}`;
    expect(validateHackBotScript(script, LABEL)).toEqual({ ok: true });
  });
});

describe('armHackBotScript', () => {
  it('arms a valid script on the bot', () => {
    const bot = seededBot();
    const source = scriptWith('PLAYER_PRIMARY', 'PLAYER_PRIMARY');
    const result = armHackBotScript(bot, source);

    expect(result).toMatchObject({ ok: true, bot: { armedScriptSource: source } });
    expect(bot.armedScriptSource).toBeUndefined();
  });

  it('never arms an invalid script and returns the reason', () => {
    const bot = seededBot();
    const result = armHackBotScript(bot, 'def on_tick(ctx, mem):\n    print("x")');

    expect(result.ok).toBe(false);
    expect(armedScriptOf(bot)).toBe(defaultScriptOf(bot));
  });
});

describe('commitRestoredDefault', () => {
  it('re-arms the default, resets memory, clears the fault and returns to ACTIVE', () => {
    const faulted: HackBotRecord = deepFreeze({
      ...seededBot(),
      armedScriptSource: 'def on_tick(ctx, mem):\n    pass',
      memory: { cycle: 9 },
      status: 'FAULT',
      lastFaultDump: { line: 3, trace: 'boom', memorySnapshot: {}, capturedAtMs: 1 },
    });
    const restored = commitRestoredDefault(faulted);

    expect(armedScriptOf(restored)).toBe(defaultScriptOf(faulted));
    expect(restored.armedScriptSource).toBeUndefined();
    expect(restored.memory).toEqual({});
    expect(restored.lastFaultDump).toBeUndefined();
    expect(restored.status).toBe('ACTIVE');
    expect(restored.hijacked).toBe(false);
  });

  it('keeps hijacked as the caller specifies', () => {
    expect(commitRestoredDefault(seededBot(), true).hijacked).toBe(true);
  });
});

describe('applyHackBotFault', () => {
  it('marks only this bot FAULT, keeps its node and attaches the raw dump', () => {
    const bot = seededBot();
    const dump = {
      line: 5,
      trace: 'Traceback…\nline 5',
      memorySnapshot: { held: 2 },
      capturedAtMs: 42,
    };
    const faulted = applyHackBotFault(bot, dump);

    expect(faulted.status).toBe('FAULT');
    expect(faulted.route).toBe(bot.route);
    expect(faulted.lastFaultDump).toEqual(dump);
    expect(bot.status).toBe('ACTIVE');
  });
});

describe('readHackBotSource (fog-of-war guard)', () => {
  it('returns the raw API system ids without changing the bot', () => {
    const bot = seededBot();
    const source = readHackBotSource(bot);

    expect(source).toContain('sol-earth-port');
    expect(source).toContain('alpha-ring-port');
    expect(armedScriptOf(bot)).toBe(source);
    expect(bot.armedScriptSource).toBeUndefined();
  });
});
