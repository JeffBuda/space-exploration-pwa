/**
 * Ship Co-Pilot reads of the bots the player hacked: the list, one bot's status, faults and earnings.
 * Read-only and fog-safe: a port is named only once the ship has revealed it, so a reply never leaks
 * a system the map does not show.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotSettlement, HackBotStatus, LocatedHackBot } from '@/engine/hackBot.types';
import { locateHackBots } from '@/engine/hackBotFleet';
import { readOnlyPlan } from './copilotPlanSupport';
import { hackBotPlaceLabel } from './hackBotView';
import type { CopilotPlan } from './copilotTypes';

const NO_HACKED_BOTS =
  'You have no hacked bots yet. Breach a freighter at a node you share with it.';

const STATUS_WORDS: Readonly<Record<HackBotStatus, string>> = {
  ACTIVE: 'running',
  IDLE: 'paused',
  FAULT: 'faulted',
};

const SETTLEMENT_WORDS: Readonly<Record<HackBotSettlement, string>> = {
  dummy: 'its own account',
  skim: 'a skim (you receive the profit)',
  player: 'your account',
};

export function hackedBots(state: GameState): readonly LocatedHackBot[] {
  return locateHackBots(state).filter((bot) => bot.hijacked);
}

function whereText(state: GameState, bot: LocatedHackBot): string {
  return bot.leg === null
    ? `docked at ${hackBotPlaceLabel(state, bot.nodeId)}`
    : `flying to ${hackBotPlaceLabel(state, bot.leg.toNodeId)}`;
}

function earnedText(bot: LocatedHackBot): string {
  return `${bot.earnedCredits ?? 0} CR earned`;
}

export function botSummary(state: GameState, bot: LocatedHackBot): string {
  const hold = bot.cargo === null ? 'empty hold' : `${bot.cargo.qty} ${bot.cargo.symbol} aboard`;
  return `${bot.name}: ${STATUS_WORDS[bot.status]}, ${whereText(state, bot)}, ${hold}, settles to ${SETTLEMENT_WORDS[bot.settlement]}, ${earnedText(bot)}.`;
}

export function planBotList(state: GameState): CopilotPlan {
  const bots = hackedBots(state);
  if (bots.length === 0) return readOnlyPlan('List hacked bots', { text: NO_HACKED_BOTS });
  const lines = bots.map((bot) => `- ${botSummary(state, bot)}`);
  return readOnlyPlan('List hacked bots', {
    text: [`You have ${bots.length} hacked bot${bots.length === 1 ? '' : 's'}:`, ...lines].join(
      '\n'
    ),
  });
}

export function planBotStatus(state: GameState): CopilotPlan {
  const here = hackedBots(state).find(
    (bot) => bot.locationNodeId !== null && bot.locationNodeId === state.currentLocationId
  );
  if (here === undefined || state.activeHop !== null) {
    return readOnlyPlan('Bot status', {
      text: 'No hacked freighter is docked here. Say "list hacked bots" to see all of them.',
    });
  }
  return readOnlyPlan(`Status of ${here.name}`, { text: botSummary(state, here) });
}

function faultText(state: GameState, bot: LocatedHackBot): string {
  const dump = bot.lastFaultDump;
  const line = dump !== undefined && dump.line > 0 ? ` at line ${dump.line}` : '';
  const cause = dump?.trace.split('\n')[0] ?? 'no details were kept';
  return `${bot.name} faulted${line} while ${whereText(state, bot)}: ${cause}`;
}

export function planBotFault(state: GameState): CopilotPlan {
  const faulted = hackedBots(state).filter((bot) => bot.status === 'FAULT');
  if (faulted.length === 0) {
    return readOnlyPlan('Bot faults', { text: 'No hacked bot is faulted.' });
  }
  return readOnlyPlan('Bot faults', {
    text: [
      ...faulted.map((bot) => `- ${faultText(state, bot)}`),
      'Fix the script in Comms, then arm it, or restore the default script.',
    ].join('\n'),
  });
}

export function planBotEarnings(state: GameState): CopilotPlan {
  const bots = hackedBots(state);
  if (bots.length === 0) return readOnlyPlan('Bot earnings', { text: NO_HACKED_BOTS });
  const total = bots.reduce((sum, bot) => sum + (bot.earnedCredits ?? 0), 0);
  const lines = bots.map((bot) => `- ${bot.name}: ${earnedText(bot)}`);
  return readOnlyPlan('Bot earnings', {
    text: [...lines, `Total: ${total} CR earned by your hacked bots.`].join('\n'),
  });
}
