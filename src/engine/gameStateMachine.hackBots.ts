/**
 * Reducer handlers for Comms → Notes and the hacked bots' editor actions. Pure: the note clock is
 * the run's elapsed time, and note ids come from the notes already saved. Payloads come from the UI
 * but are untrusted: a missing or mistyped field makes the action a no-op, never an exception.
 */
import { evaluateFinancialAlerts, applyCreditDelta } from './financials';
import { armHackBotScript, commitRestoredDefault } from './hackBotExecutor';
import type { GameAction, GameState } from './gameStateMachine.types';
import type { HackBotRecord } from './hackBot.types';
import { hackBotsOf } from './hackBotRoute';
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

/** Arm / Commit: a restored default re-arms and resets run state; any other script arms only if it validates. */
export function handleHackBotArm(state: GameState, payload: unknown): GameState {
  const botId = textOf(payload, 'botId');
  const source = textOf(payload, 'source');
  if (botId === undefined || source === undefined) return state;
  const isRestoredDefault = isPlainRecord(payload) && payload.isRestoredDefault === true;
  return replaceHackBot(state, botId, (bot) => {
    if (isRestoredDefault) return commitRestoredDefault(bot, bot.hijacked);
    const result = armHackBotScript(bot, source);
    return result.ok ? result.bot : bot;
  });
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

/**
 * Breach: a freighter docked here is hacked when its d100 roll succeeds. Every attempt costs credits
 * and counts toward the next roll; a miss leaves the bot as it was. Without the credits, or with no
 * such freighter here, the action is a no-op.
 */
export function handleHackBotBreach(state: GameState, payload: unknown): GameState {
  const botId = textOf(payload, 'botId');
  if (botId === undefined || !canAffordBreach(state)) return state;
  const target = freightersHere(state).find((bot) => bot.id === botId);
  if (target === undefined || target.hijacked) return state;
  const { succeeded } = rollHackBreach(state, target);
  const breached = replaceHackBot(state, botId, (bot) => ({
    ...bot,
    hijacked: bot.hijacked || succeeded,
    breachAttempts: (bot.breachAttempts ?? 0) + 1,
  }));
  const paid = applyCreditDelta(breached, {
    kind: 'HACK_BREACH',
    deltaCredits: -HACK_BREACH_COST_CREDITS,
    description: `Breach attempt on ${target.name}: ${succeeded ? 'hacked' : 'missed'} (-${String(HACK_BREACH_COST_CREDITS)} CR)`,
  });
  return evaluateFinancialAlerts(paid);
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
  HACK_BOT_BREACH: (state, action) =>
    action.type === 'HACK_BOT_BREACH' ? handleHackBotBreach(state, action.payload) : state,
};
