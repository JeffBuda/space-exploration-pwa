/**
 * Reducer handlers for Comms → Notes and the hacked bots' editor actions. Pure: the note clock is
 * the run's elapsed time, and note ids come from the notes already saved. Payloads come from the UI
 * but are untrusted: a missing or mistyped field makes the action a no-op, never an exception.
 */
import { evaluateFinancialAlerts, applyCreditDelta } from './financials';
import { armHackBotScript, armRefusal, commitRestoredDefault } from './hackBotExecutor';
import type { GameAction, GameState } from './gameStateMachine.types';
import type { HackBotRecord, HackBotSettlement } from './hackBot.types';
import type { BreachRun } from './minigames/minigame.types';
import { roomPhaseOfId } from './phaseTraits';
import { hackBotsOf } from './hackBotFleet';
import { isPlainRecord } from './plainRecord';
import type { NoteDoc } from './notes.types';
import {
  HACK_BREACH_COST_CREDITS,
  canAffordBreach,
  freightersHere,
  rollHackBreach,
} from './hackBreach';
import {
  createNoteDoc,
  deleteNoteDoc,
  formatFaultDump,
  nextNoteDocId,
  updateNoteDoc,
} from './notesDocs';

interface NewNoteFields {
  readonly title: string;
  readonly body: string;
  readonly sourceBotId?: string;
  readonly hasFaultDump?: boolean;
}

function textOf(payload: unknown, key: string): string | undefined {
  if (!isPlainRecord(payload)) return undefined;
  const value = payload[key];
  return typeof value === 'string' ? value : undefined;
}

function noteClock(state: GameState): number {
  return Math.round(state.elapsedSeconds * 1000);
}

/** Saves that predate Comms have no `notesDocs` or `hackBots` field; both read as empty. */
function notesOf(state: GameState): readonly NoteDoc[] {
  return state.notesDocs ?? [];
}

function appendNote(state: GameState, fields: NewNoteFields): GameState {
  const existing = notesOf(state);
  const notes = createNoteDoc(existing, {
    ...fields,
    id: nextNoteDocId(existing),
    nowMs: noteClock(state),
  });
  return { ...state, notesDocs: notes };
}

export function handleNoteCreate(state: GameState, payload: unknown): GameState {
  return appendNote(state, {
    title: textOf(payload, 'title') ?? '',
    body: textOf(payload, 'body') ?? '',
  });
}

export function handleNoteUpdate(state: GameState, payload: unknown): GameState {
  const id = textOf(payload, 'id');
  if (id === undefined) return state;
  const patch = isPlainRecord(payload) ? payload.patch : undefined;
  const fields = { title: textOf(patch, 'title'), body: textOf(patch, 'body') };
  return { ...state, notesDocs: updateNoteDoc(notesOf(state), id, fields, noteClock(state)) };
}

export function handleNoteDelete(state: GameState, payload: unknown): GameState {
  const id = textOf(payload, 'id');
  if (id === undefined) return state;
  return { ...state, notesDocs: deleteNoteDoc(notesOf(state), id) };
}

const SETTLEMENTS: readonly HackBotSettlement[] = ['dummy', 'skim', 'player'];

/**
 * Arm / Commit: a restored default re-arms and resets run state; any other script is stored as given.
 * Only a hacked bot takes a script. The real Check (outside the engine) vets the text before this
 * action is sent, and a script it would refuse faults the bot at its first run.
 */
export function handleHackBotArm(state: GameState, payload: unknown): GameState {
  const botId = textOf(payload, 'botId');
  const source = textOf(payload, 'source');
  if (botId === undefined || source === undefined) return state;
  const isRestoredDefault = isPlainRecord(payload) && payload.isRestoredDefault === true;
  if (!isRestoredDefault && armRefusal(source) !== null) return state;
  return replaceHackBot(state, botId, (bot) => {
    if (!bot.hijacked) return bot;
    return isRestoredDefault
      ? commitRestoredDefault(bot, state, state.elapsedSeconds)
      : armHackBotScript(bot, source, state, state.elapsedSeconds);
  });
}

/** Where a hacked bot's trades settle. Unknown settlements and bots that are not hacked change nothing. */
export function handleHackBotSetSettlement(state: GameState, payload: unknown): GameState {
  const botId = textOf(payload, 'botId');
  const settlement = SETTLEMENTS.find((candidate) => candidate === textOf(payload, 'settlement'));
  if (botId === undefined || settlement === undefined) return state;
  return replaceHackBot(state, botId, (bot) => (bot.hijacked ? { ...bot, settlement } : bot));
}

/** Pause: a hacked, running bot stops running its script. It still finishes a flight under way. */
export function handleHackBotPause(state: GameState, payload: unknown): GameState {
  const botId = textOf(payload, 'botId');
  if (botId === undefined) return state;
  return replaceHackBot(state, botId, (bot) =>
    bot.hijacked && bot.status === 'ACTIVE' ? { ...bot, status: 'IDLE' } : bot
  );
}

/** Resume: a paused bot runs its script again at once. A faulted bot needs a new script, not a resume. */
export function handleHackBotResume(state: GameState, payload: unknown): GameState {
  const botId = textOf(payload, 'botId');
  if (botId === undefined) return state;
  return replaceHackBot(state, botId, (bot) =>
    bot.hijacked && bot.status === 'IDLE'
      ? {
          ...bot,
          status: 'ACTIVE',
          nextTurnAtSeconds: Math.min(bot.nextTurnAtSeconds, state.elapsedSeconds),
        }
      : bot
  );
}

/** Copies the live editor buffer to a new note, with the fault dump appended when the bot is faulted. */
export function handleHackBotCopyToNote(state: GameState, payload: unknown): GameState {
  const botId = textOf(payload, 'botId');
  const source = textOf(payload, 'currentEditorSource');
  if (botId === undefined || source === undefined) return state;
  const bot = hackBotsOf(state).find((candidate) => candidate.id === botId);
  if (bot === undefined) return state;
  const faulted = bot.status === 'FAULT' && bot.lastFaultDump !== undefined;
  return appendNote(state, {
    title: `${bot.name} source`,
    body: formatFaultDump(source, faulted ? bot.lastFaultDump : undefined),
    sourceBotId: bot.id,
    hasFaultDump: faulted,
  });
}

/** The unhacked freighter docked here that a breach payload names, when the ship can pay for the attempt. */
export function breachTarget(state: GameState, payload: unknown): HackBotRecord | undefined {
  const botId = textOf(payload, 'botId');
  if (botId === undefined || !canAffordBreach(state)) return undefined;
  const target = freightersHere(state).find((bot) => bot.id === botId);
  return target === undefined || target.hijacked ? undefined : target;
}

const withBreachAttempt = (bot: HackBotRecord): HackBotRecord => ({
  ...bot,
  breachAttempts: (bot.breachAttempts ?? 0) + 1,
});

const hijacked = (bot: HackBotRecord): HackBotRecord =>
  bot.hijacked ? bot : { ...bot, hijacked: true, settlement: 'skim' };

/** Charges the attempt and counts it against the bot's next roll, hit or miss. */
export function chargeBreachAttempt(
  state: GameState,
  target: HackBotRecord,
  verdict?: 'hacked' | 'missed'
): GameState {
  const counted = replaceHackBot(state, target.id, withBreachAttempt);
  const note = verdict === undefined ? '' : `: ${verdict}`;
  const paid = applyCreditDelta(counted, {
    kind: 'HACK_BREACH',
    deltaCredits: -HACK_BREACH_COST_CREDITS,
    description: `Breach attempt on ${target.name}${note} (-${String(HACK_BREACH_COST_CREDITS)} CR)`,
  });
  return evaluateFinancialAlerts(paid);
}

/**
 * Breach without a game to play (a reducer built with no Password Haxr): a freighter docked here is
 * hacked when its seeded d100 roll succeeds. Every attempt costs credits and counts toward the next
 * roll; a miss leaves the bot as it was. Without the credits, or with no such freighter here, the
 * action is a no-op.
 */
export function handleHackBotBreach(state: GameState, payload: unknown): GameState {
  const target = breachTarget(state, payload);
  if (target === undefined) return state;
  const { succeeded } = rollHackBreach(state, target);
  const rolled = succeeded ? replaceHackBot(state, target.id, hijacked) : state;
  return chargeBreachAttempt(rolled, target, succeeded ? 'hacked' : 'missed');
}

/** A breach run ended: the ship goes back where it started, and the bot is hacked on a win. */
export function settleFreighterBreach(
  state: GameState,
  breach: BreachRun,
  won: boolean
): GameState {
  const back: GameState = {
    ...state,
    gamePhase: roomPhaseOfId(breach.origin) ?? 'STAR_SYSTEM_HUB',
  };
  return won ? replaceHackBot(back, breach.botId, hijacked) : back;
}

function replaceHackBot(
  state: GameState,
  botId: string,
  update: (bot: HackBotRecord) => HackBotRecord
): GameState {
  const bots = hackBotsOf(state);
  if (!bots.some((bot) => bot.id === botId)) return state;
  return {
    ...state,
    hackBots: bots.map((bot) => (bot.id === botId ? update(bot) : bot)),
  };
}

type ActionHandler = (state: GameState, action: GameAction) => GameState;

/** The Comms reducer entries: each handler runs only for its own action and reads the payload it names. */
export const COMMS_HANDLERS: Readonly<Record<string, ActionHandler>> = {
  NOTE_CREATE: (state, action) =>
    action.type === 'NOTE_CREATE' ? handleNoteCreate(state, action.payload) : state,
  NOTE_UPDATE: (state, action) =>
    action.type === 'NOTE_UPDATE' ? handleNoteUpdate(state, action.payload) : state,
  NOTE_DELETE: (state, action) =>
    action.type === 'NOTE_DELETE' ? handleNoteDelete(state, action.payload) : state,
  HACK_BOT_ARM: (state, action) =>
    action.type === 'HACK_BOT_ARM' ? handleHackBotArm(state, action.payload) : state,
  HACK_BOT_COPY_TO_NOTE: (state, action) =>
    action.type === 'HACK_BOT_COPY_TO_NOTE'
      ? handleHackBotCopyToNote(state, action.payload)
      : state,
  HACK_BOT_SET_SETTLEMENT: (state, action) =>
    action.type === 'HACK_BOT_SET_SETTLEMENT'
      ? handleHackBotSetSettlement(state, action.payload)
      : state,
  HACK_BOT_PAUSE: (state, action) =>
    action.type === 'HACK_BOT_PAUSE' ? handleHackBotPause(state, action.payload) : state,
  HACK_BOT_RESUME: (state, action) =>
    action.type === 'HACK_BOT_RESUME' ? handleHackBotResume(state, action.payload) : state,
};
