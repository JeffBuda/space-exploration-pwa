/**
 * Ship Co-Pilot plans for hacked freighters: the Password Haxr breach, the script orders, the settlement
 * setting, and pause and resume. Breach and script orders act on the freighter at the ship's node;
 * pause and resume act on every hacked bot. All run through the normal confirmation policy. Pure:
 * plans against `state`, and the reducer does the work. Reads live in `copilotHackReadPlanner`.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotSettlement, LocatedHackBot } from '@/engine/hackBot.types';
import { disabledHackBotScript } from '@/engine/hackBotTemplates';
import { hackBotsOf } from '@/engine/hackBotFleet';
import { HACK_BREACH_COST_CREDITS, canAffordBreach, freightersHere } from '@/engine/hackBreach';
import { actionPlan, blockedPlan, readOnlyPlan } from './copilotPlanSupport';
import {
  hackedBots,
  planBotEarnings,
  planBotFault,
  planBotList,
  planBotStatus,
} from './copilotHackReadPlanner';
import type { HackCommand } from './copilotHackTypes';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';

const HACK_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'hack_breach',
  'hack_script',
  'hack_copy_script',
  'hack_disable',
  'hack_swap_account',
  'hack_skim',
  'hack_list',
  'hack_status',
  'hack_fault',
  'hack_earnings',
  'hack_pause',
  'hack_resume',
]);

export function isHackCommand(command: CopilotCommand): command is HackCommand {
  return HACK_KINDS.has(command.kind);
}

const NO_FREIGHTER = 'No freighter is drifting here. Fly to a node where one is.';
const NOT_HACKED = 'Hack the freighter here first (say "hack bot").';

function unhackedHere(state: GameState): LocatedHackBot | undefined {
  return freightersHere(state).find((bot) => !bot.hijacked);
}

function hackedHere(state: GameState): LocatedHackBot | undefined {
  return freightersHere(state).find((bot) => bot.hijacked);
}

function planBreach(state: GameState): CopilotPlan {
  const bot = unhackedHere(state);
  if (!bot) {
    const message =
      hackedHere(state) === undefined ? NO_FREIGHTER : 'The freighter here is already hacked.';
    return blockedPlan('Hack freighter', message);
  }
  if (!canAffordBreach(state)) {
    return blockedPlan(
      'Hack freighter',
      `A breach costs ${HACK_BREACH_COST_CREDITS} credits. You have ${state.credits}.`
    );
  }
  const action = { type: 'HACK_BOT_BREACH', payload: { botId: bot.id } } as const;
  return actionPlan(
    state,
    `Hack ${bot.name} for ${HACK_BREACH_COST_CREDITS} credits`,
    [action],
    (next) => ({ text: breachReply(next, bot) })
  );
}

/** What the breach did: it opens Password Haxr, or, with no game to play, it was settled on the spot. */
function breachReply(next: GameState, bot: LocatedHackBot): string {
  if (next.minigames.active?.breach) {
    return `Password Haxr is open: crack ${bot.name}'s transponder on screen, or flip a Quark. A win hacks it.`;
  }
  const hacked = hackBotsOf(next).some(
    (candidate) => candidate.id === bot.id && candidate.hijacked
  );
  return hacked
    ? `${bot.name} is hacked. Say "show bot script" to read its code.`
    : 'The breach failed and the transponder held. You can try again.';
}

function planScriptRead(state: GameState): CopilotPlan {
  const bot = hackedHere(state);
  if (!bot) return blockedPlan('Read bot script', NOT_HACKED);
  return readOnlyPlan(`Script of ${bot.name}`, {
    text: `${bot.name}'s script:\n${bot.armedScriptSource}`,
  });
}

function planCopyToNote(state: GameState): CopilotPlan {
  const bot = hackedHere(state);
  if (!bot) return blockedPlan('Save script to note', NOT_HACKED);
  const action = {
    type: 'HACK_BOT_COPY_TO_NOTE',
    payload: { botId: bot.id, currentEditorSource: bot.armedScriptSource },
  } as const;
  return actionPlan(state, `Save ${bot.name}'s script to a note`, [action], () => ({
    text: `Saved ${bot.name}'s script to a new note: "${bot.name} source".`,
  }));
}

function planDisable(state: GameState): CopilotPlan {
  const bot = hackedHere(state);
  if (!bot) return blockedPlan('Clear bot script', NOT_HACKED);
  const action = {
    type: 'HACK_BOT_ARM',
    payload: { botId: bot.id, source: disabledHackBotScript(), isRestoredDefault: false },
  } as const;
  return actionPlan(state, `Clear and save ${bot.name}'s script`, [action], () => ({
    text: `${bot.name}'s script is cleared and saved. The bot now does nothing.`,
  }));
}

const SETTLEMENT_SUMMARY: Readonly<Record<HackBotSettlement, string>> = {
  dummy: "the bot's own account",
  skim: 'a skim: its own account pays, you receive the profit',
  player: 'your account: you pay for each load and receive the whole sale',
};

function planSettlement(state: GameState, settlement: HackBotSettlement): CopilotPlan {
  const title = 'Set settlement';
  const bot = hackedHere(state);
  if (!bot) return blockedPlan(title, NOT_HACKED);
  if (bot.settlement === settlement) {
    return blockedPlan(title, `${bot.name} already settles to ${SETTLEMENT_SUMMARY[settlement]}.`);
  }
  const action = {
    type: 'HACK_BOT_SET_SETTLEMENT',
    payload: { botId: bot.id, settlement },
  } as const;
  return actionPlan(
    state,
    `Settle ${bot.name}'s trades to ${SETTLEMENT_SUMMARY[settlement]}`,
    [action],
    () => ({
      text: `${bot.name} now settles its trades to ${SETTLEMENT_SUMMARY[settlement]}.`,
    })
  );
}

function planPause(state: GameState): CopilotPlan {
  const running = hackedBots(state).filter((bot) => bot.status === 'ACTIVE');
  if (running.length === 0) return blockedPlan('Pause hacked bots', 'No hacked bot is running.');
  const actions = running.map(
    (bot) => ({ type: 'HACK_BOT_PAUSE', payload: { botId: bot.id } }) as const
  );
  return actionPlan(
    state,
    `Pause ${running.length} hacked bot${running.length === 1 ? '' : 's'}`,
    actions,
    () => ({
      text: `Paused ${running.map((bot) => bot.name).join(', ')}. They finish any flight under way, then wait.`,
    })
  );
}

function planResume(state: GameState): CopilotPlan {
  const paused = hackedBots(state).filter((bot) => bot.status === 'IDLE');
  if (paused.length === 0) return blockedPlan('Resume hacked bots', 'No hacked bot is paused.');
  const actions = paused.map(
    (bot) => ({ type: 'HACK_BOT_RESUME', payload: { botId: bot.id } }) as const
  );
  return actionPlan(
    state,
    `Resume ${paused.length} hacked bot${paused.length === 1 ? '' : 's'}`,
    actions,
    () => ({
      text: `Resumed ${paused.map((bot) => bot.name).join(', ')}.`,
    })
  );
}

/** Resolve one hacked-bot command against `state`. `command` is narrowed by `isHackCommand` in the router. */
export function planHackCommand(command: HackCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'hack_breach':
      return planBreach(state);
    case 'hack_script':
      return planScriptRead(state);
    case 'hack_copy_script':
      return planCopyToNote(state);
    case 'hack_disable':
      return planDisable(state);
    case 'hack_swap_account':
      return planSettlement(state, 'player');
    case 'hack_skim':
      return planSettlement(state, 'skim');
    case 'hack_list':
      return planBotList(state);
    case 'hack_status':
      return planBotStatus(state);
    case 'hack_fault':
      return planBotFault(state);
    case 'hack_earnings':
      return planBotEarnings(state);
    case 'hack_pause':
      return planPause(state);
    case 'hack_resume':
      return planResume(state);
  }
}
