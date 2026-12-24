import type { HackBotRecord, LocatedHackBot } from '@/engine/hackBot.types';
import { armedScriptOf } from '@/engine/hackBotExecutor';
import { createSeededHackBot, defaultScriptOf } from '@/engine/hackBotTemplates';

export const TEST_BOT_PARAMS = {
  id: 'bot-1',
  name: 'Freighter Bot',
  archetype: 'arbitrage',
  route: ['sol-earth-port', 'alpha-ring-port'],
  phaseSeconds: 0,
  homePortId: 'sol-earth-port',
  awayPortId: 'alpha-ring-port',
  symbol: 'ORE',
  dummyAccountLabel: 'ACCT-ABC-904',
  batchQty: 5,
} as const;

/** A stored freighter on the default test route, with any field overridden. */
export function seededTestBot(overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return { ...createSeededHackBot(TEST_BOT_PARAMS), ...overrides };
}

/** A hacked freighter docked at its home port, as the Comms panels receive it. */
export function locatedTestBot(overrides: Partial<LocatedHackBot> = {}): LocatedHackBot {
  const bot = seededTestBot({ hijacked: true });
  return {
    ...bot,
    locationNodeId: TEST_BOT_PARAMS.homePortId,
    defaultScriptSource: defaultScriptOf(bot),
    armedScriptSource: armedScriptOf(bot),
    ...overrides,
  };
}
