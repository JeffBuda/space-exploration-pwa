/**
 * Ship Co-Pilot plans for hacked freighters: the d100 breach and the script orders. Each acts on the
 * freighter at the ship's node and runs through the normal confirmation policy. Pure: plans against
 * `state`, and the reducer does the work.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { LocatedHackBot } from '@/engine/hackBot.types';
import { retargetSettlementAccount, validateHackBotScript } from '@/engine/hackBotExecutor';
import { disabledHackBotScript } from '@/engine/hackBotTemplates';
import {
  HACK_BREACH_COST_CREDITS,
  canAffordBreach,
  freightersHere,
  rollHackBreach,
} from '@/engine/hackBreach';
import { actionPlan, blockedPlan, readOnlyPlan } from './copilotPlanSupport';
import type { HackCommand } from './copilotHackTypes';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';

const HACK_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'hack_breach',
  'hack_script',
  'hack_copy_script',
  'hack_disable',
  'hack_swap_account',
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
  const breach = rollHackBreach(state, bot);
  const action = { type: 'HACK_BOT_BREACH', payload: { botId: bot.id } } as const;
  const outcome = breach.succeeded
    ? `${bot.name} is hacked. Say "show bot script" to read its code.`
    : 'The breach failed and the transponder held. You can try again.';
  return actionPlan(
    state,
    `Hack ${bot.name} for ${HACK_BREACH_COST_CREDITS} credits`,
    [action],
    () => ({
      text: `Rolled d100: ${breach.roll} (needed ${breach.threshold} or less). ${outcome}`,
    })
  );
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

function planSwapAccount(state: GameState): CopilotPlan {
  const bot = hackedHere(state);
  if (!bot) return blockedPlan('Replace settlement account', NOT_HACKED);
  const source = retargetSettlementAccount(bot.armedScriptSource, bot.dummyAccountLabel);
  if (source === bot.armedScriptSource) {
    return blockedPlan(
      'Replace settlement account',
      `${bot.name}'s script does not pay the freighter's own account, so there is nothing to replace.`
    );
  }
  const check = validateHackBotScript(source, bot.dummyAccountLabel);
  if (!check.ok) {
    return blockedPlan(
      'Replace settlement account',
      `The replaced script would not arm: ${check.reason}`
    );
  }
  const action = {
    type: 'HACK_BOT_ARM',
    payload: { botId: bot.id, source, isRestoredDefault: false },
  } as const;
  return actionPlan(state, `Pay ${bot.name}'s trades to your account`, [action], () => ({
    text: `${bot.name} now settles its trades to your account.`,
  }));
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
      return planSwapAccount(state);
  }
}
