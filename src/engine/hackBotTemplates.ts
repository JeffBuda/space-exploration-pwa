import type { HackBotArchetype, HackBotRecord } from './hackBot.types';

export interface ArbitrageScriptParams {
  readonly homePortId: string;
  readonly awayPortId: string;
  readonly symbol: string;
  readonly dummyAccountLabel: string;
  readonly batchQty: number;
}

export interface SeedHackBotParams extends ArbitrageScriptParams {
  readonly id: string;
  readonly name: string;
  readonly archetype: HackBotArchetype;
  readonly route: readonly string[];
  readonly phaseSeconds: number;
}

/** The script a disabled bot runs: it does nothing on each tick, and it passes `validateHackBotScript`. */
export function disabledHackBotScript(): string {
  return 'def on_tick(ctx, mem):\n    pass\n';
}

/**
 * Builds the starter arbitrage script: buy at the home port, haul to the away port, sell, and loop.
 * Values are written as JSON string literals, so ids and symbols stay valid Python text.
 */
export function generateArbitrageBotScript(params: ArbitrageScriptParams): string {
  return [
    '# Arbitrage freighter: buy at home, haul to the away port, sell, repeat.',
    `HOME_PORT = ${JSON.stringify(params.homePortId)}`,
    `AWAY_PORT = ${JSON.stringify(params.awayPortId)}`,
    `SETTLEMENT_ACCT = ${JSON.stringify(params.dummyAccountLabel)}`,
    `SYMBOL = ${JSON.stringify(params.symbol)}`,
    `BATCH_QTY = ${params.batchQty}`,
    '',
    'def on_tick(ctx, mem):',
    '    if ctx.node == HOME_PORT:',
    '        buy(HOME_PORT, SYMBOL, BATCH_QTY, SETTLEMENT_ACCT)',
    '        warp_toward(AWAY_PORT)',
    '    elif ctx.node == AWAY_PORT:',
    '        sell(AWAY_PORT, SYMBOL, BATCH_QTY, SETTLEMENT_ACCT)',
    '        warp_toward(HOME_PORT)',
    '',
  ].join('\n');
}

/** A freshly spawned, unhacked bot whose armed script is the generated default. */
export function createSeededHackBot(params: SeedHackBotParams): HackBotRecord {
  const script = generateArbitrageBotScript(params);
  return {
    id: params.id,
    name: params.name,
    archetype: params.archetype,
    homePortId: params.homePortId,
    awayPortId: params.awayPortId,
    symbol: params.symbol,
    dummyAccountLabel: params.dummyAccountLabel,
    defaultScriptSource: script,
    armedScriptSource: script,
    hijacked: false,
    status: 'ACTIVE',
    memory: {},
    route: params.route,
    phaseSeconds: params.phaseSeconds,
  };
}
