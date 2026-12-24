import { isValidPyBotMemory } from './gameStateMachine.pybot';
import { isPlainRecord } from './plainRecord';
import type { HackBotRecord } from './hackBot.types';

const ARCHETYPES: readonly string[] = ['arbitrage', 'courier', 'hauler'];
const STATUSES: readonly string[] = ['ACTIVE', 'IDLE', 'FAULT'];
const SETTLEMENTS: readonly string[] = ['dummy', 'skim', 'player'];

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

function isOptionalNumber(value: unknown): boolean {
  return value === undefined || isFiniteNumber(value);
}

function isLeg(value: unknown): boolean {
  return (
    value === null ||
    (isPlainRecord(value) &&
      typeof value.toNodeId === 'string' &&
      isFiniteNumber(value.arriveAtSeconds))
  );
}

function isCargo(value: unknown): boolean {
  return (
    value === null ||
    (isPlainRecord(value) &&
      typeof value.symbol === 'string' &&
      isFiniteNumber(value.qty) &&
      value.qty > 0 &&
      isFiniteNumber(value.costCredits))
  );
}

function hasIdentityFields(bot: Readonly<Record<string, unknown>>): boolean {
  return (
    typeof bot.id === 'string' &&
    typeof bot.name === 'string' &&
    typeof bot.archetype === 'string' &&
    ARCHETYPES.includes(bot.archetype) &&
    isFiniteNumber(bot.seqId) &&
    isRoute(bot.route) &&
    typeof bot.homePortId === 'string' &&
    typeof bot.awayPortId === 'string' &&
    typeof bot.symbol === 'string'
  );
}

function hasScriptFields(bot: Readonly<Record<string, unknown>>): boolean {
  return (
    typeof bot.dummyAccountLabel === 'string' &&
    isFiniteNumber(bot.batchQty) &&
    (bot.armedScriptSource === undefined || typeof bot.armedScriptSource === 'string') &&
    typeof bot.hijacked === 'boolean' &&
    typeof bot.status === 'string' &&
    STATUSES.includes(bot.status) &&
    typeof bot.settlement === 'string' &&
    SETTLEMENTS.includes(bot.settlement) &&
    isValidPyBotMemory(bot.memory) &&
    (bot.lastFaultDump === undefined || isPlainRecord(bot.lastFaultDump))
  );
}

function hasRunFields(bot: Readonly<Record<string, unknown>>): boolean {
  return (
    typeof bot.nodeId === 'string' &&
    isLeg(bot.leg) &&
    isCargo(bot.cargo) &&
    isFiniteNumber(bot.nextTurnAtSeconds) &&
    isFiniteNumber(bot.turnsRun) &&
    isOptionalNumber(bot.breachAttempts) &&
    isOptionalNumber(bot.earnedCredits)
  );
}

function isHackBotRecord(value: unknown): value is HackBotRecord {
  return (
    isPlainRecord(value) &&
    hasIdentityFields(value) &&
    hasScriptFields(value) &&
    hasRunFields(value)
  );
}
