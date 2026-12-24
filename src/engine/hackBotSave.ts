import { isPlainRecord } from './plainRecord';
import type { HackBotRecord } from './hackBot.types';

const ARCHETYPES: readonly string[] = ['arbitrage', 'courier', 'hauler'];
const STATUSES: readonly string[] = ['ACTIVE', 'IDLE', 'FAULT'];

/** Keeps the well-formed bots of a saved list; anything that is not a list yields `[]`. */
export function parseHackBots(value: unknown): HackBotRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry: unknown): entry is HackBotRecord => isHackBotRecord(entry));
}

/** A loop of at least two node ids; anything shorter cannot be a route. */
function isRoute(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) && value.length >= 2 && value.every((entry) => typeof entry === 'string')
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function hasIdentityFields(bot: Readonly<Record<string, unknown>>): boolean {
  return (
    typeof bot.id === 'string' &&
    typeof bot.name === 'string' &&
    typeof bot.archetype === 'string' &&
    ARCHETYPES.includes(bot.archetype) &&
    isRoute(bot.route) &&
    isFiniteNumber(bot.phaseSeconds) &&
    typeof bot.homePortId === 'string' &&
    typeof bot.awayPortId === 'string' &&
    typeof bot.symbol === 'string'
  );
}

function hasScriptAndRunFields(bot: Readonly<Record<string, unknown>>): boolean {
  return (
    typeof bot.dummyAccountLabel === 'string' &&
    isFiniteNumber(bot.batchQty) &&
    (bot.armedScriptSource === undefined || typeof bot.armedScriptSource === 'string') &&
    typeof bot.hijacked === 'boolean' &&
    typeof bot.status === 'string' &&
    STATUSES.includes(bot.status) &&
    isPlainRecord(bot.memory) &&
    (bot.lastFaultDump === undefined || isPlainRecord(bot.lastFaultDump))
  );
}

function isHackBotRecord(value: unknown): value is HackBotRecord {
  return isPlainRecord(value) && hasIdentityFields(value) && hasScriptAndRunFields(value);
}
