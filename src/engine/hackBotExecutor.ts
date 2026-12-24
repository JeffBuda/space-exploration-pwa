/**
 * What the player can do to a hacked freighter's script. The engine never judges script text: the
 * real Check (outside the engine) vets a script before it is armed, and a script Check refuses
 * faults the bot at its first run. A script can never reach the player's credits, because trades
 * settle by the bot's `settlement` setting, which is not text in the script.
 */
import { PYBOT_SOURCE_MAX_BYTES, utf8Bytes } from './gameStateMachine.pybot';
import type { HackBotFaultDump, HackBotRecord } from './hackBot.types';
import { defaultScriptOf, type ScriptWorld } from './hackBotTemplates';

/** The script a bot runs: the player's override, else its generated default. */
export function armedScriptOf(bot: HackBotRecord, world: ScriptWorld): string {
  return bot.armedScriptSource ?? defaultScriptOf(bot, world);
}

/** Why a script may not be armed, or `null` when it may. Size is the only judgement the engine makes. */
export function armRefusal(source: string): string | null {
  if (source.trim() === '') return 'The script is empty.';
  return utf8Bytes(source) > PYBOT_SOURCE_MAX_BYTES ? 'The script is too long.' : null;
}

/** A script that is not the generated default is stored; the default is regenerated and never stored. */
function withArmedScript(bot: HackBotRecord, source: string, world: ScriptWorld): HackBotRecord {
  return {
    ...bot,
    armedScriptSource: source === defaultScriptOf(bot, world) ? undefined : source,
  };
}

/** Frees a bot that a fault stopped, and lets it run at `atSeconds`; a paused bot stays paused. */
function restarted(bot: HackBotRecord, atSeconds: number): HackBotRecord {
  return {
    ...bot,
    status: bot.status === 'IDLE' ? 'IDLE' : 'ACTIVE',
    lastFaultDump: undefined,
    nextTurnAtSeconds:
      bot.leg === null ? Math.min(bot.nextTurnAtSeconds, atSeconds) : bot.nextTurnAtSeconds,
  };
}

/** Arms `source`, clears a fault, and lets the bot run it at `atSeconds`. */
export function armHackBotScript(
  bot: HackBotRecord,
  source: string,
  world: ScriptWorld,
  atSeconds: number
): HackBotRecord {
  return restarted(withArmedScript(bot, source, world), atSeconds);
}

/** Re-arms the bot's default script and clears its run state; `hijacked` is the caller's choice. */
export function commitRestoredDefault(
  bot: HackBotRecord,
  world: ScriptWorld,
  atSeconds: number
): HackBotRecord {
  return {
    ...restarted(withArmedScript(bot, defaultScriptOf(bot, world), world), atSeconds),
    memory: {},
    status: 'ACTIVE',
  };
}

/** Isolates a fault to this bot: it goes FAULT and keeps its node, while the raw dump is attached. */
export function applyHackBotFault(bot: HackBotRecord, dump: HackBotFaultDump): HackBotRecord {
  return { ...bot, status: 'FAULT', lastFaultDump: dump };
}
