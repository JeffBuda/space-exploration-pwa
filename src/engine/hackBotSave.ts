import { isPlainRecord } from './plainRecord';
import type { HackBotRecord } from './hackBot.types';

const ARCHETYPES: readonly string[] = ['arbitrage', 'courier', 'hauler'];
const STATUSES: readonly string[] = ['ACTIVE', 'IDLE', 'FAULT'];

/** Keeps the well-formed bots of a saved list; anything that is not a list yields `[]`. */
export function parseHackBots(value: unknown): HackBotRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry: unknown): entry is HackBotRecord => isHackBotRecord(entry));
}

function isHackBotRecord(value: unknown): value is HackBotRecord {
  if (!isPlainRecord(value)) return false;
  const bot = value;
  return (
    typeof bot.id === 'string' &&
    typeof bot.name === 'string' &&
    typeof bot.archetype === 'string' &&
    ARCHETYPES.includes(bot.archetype) &&
    typeof bot.currentNodeId === 'string' &&
    typeof bot.homePortId === 'string' &&
    typeof bot.awayPortId === 'string' &&
    typeof bot.symbol === 'string' &&
    typeof bot.dummyAccountLabel === 'string' &&
    typeof bot.defaultScriptSource === 'string' &&
    typeof bot.armedScriptSource === 'string' &&
    typeof bot.hijacked === 'boolean' &&
    typeof bot.status === 'string' &&
    STATUSES.includes(bot.status) &&
    isPlainRecord(bot.memory) &&
    (bot.lastFaultDump === undefined || isPlainRecord(bot.lastFaultDump))
  );
}
