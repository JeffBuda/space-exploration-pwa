import { describe, expect, it } from 'vitest';
import {
  PLAYER_SETTLEMENT_TOKEN,
  resolveSettlementAccount,
  retargetSettlementAccount,
  validateHackBotScript,
} from './hackBotExecutor';

const LABEL = 'ACCT-ABC-904';
const SCRIPT = [
  `SETTLEMENT_ACCT = "${LABEL}"`,
  'def on_tick(ctx, mem):',
  '    buy("sol-earth-port", "ORE", 5, SETTLEMENT_ACCT)',
  '    sell("alpha-ring-port", "ORE", 5, "NPC_DUMMY")',
].join('\n');

describe('retargetSettlementAccount', () => {
  it('replaces the NPC label and NPC_DUMMY with the player token', () => {
    const next = retargetSettlementAccount(SCRIPT, LABEL);
    expect(next).toContain(`SETTLEMENT_ACCT = "${PLAYER_SETTLEMENT_TOKEN}"`);
    expect(next).toContain(`"${PLAYER_SETTLEMENT_TOKEN}")`);
    expect(next).not.toContain(LABEL);
    expect(next).not.toContain('NPC_DUMMY');
  });

  it('returns the script unchanged when it names no freighter account', () => {
    const plain = 'def on_tick(ctx, mem):\n    pass';
    expect(retargetSettlementAccount(plain, LABEL)).toBe(plain);
  });

  it('ignores an empty label instead of splitting on every character', () => {
    expect(retargetSettlementAccount('def on_tick(ctx, mem):\n    pass', '')).toBe(
      'def on_tick(ctx, mem):\n    pass'
    );
  });

  it('produces a script that validates and settles to the player', () => {
    const next = retargetSettlementAccount(SCRIPT, LABEL);
    expect(validateHackBotScript(next, LABEL)).toEqual({ ok: true });
    expect(resolveSettlementAccount(PLAYER_SETTLEMENT_TOKEN, LABEL)).toBe('PLAYER_PRIMARY');
  });
});
