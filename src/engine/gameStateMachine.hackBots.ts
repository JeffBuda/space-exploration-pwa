/**
 * Reducer handlers for Comms → Notes and the hacked bots' editor actions. Pure: the note clock is
 * the run's elapsed time, and note ids come from the notes already saved. Payloads come from the UI
 * but are untrusted: a missing or mistyped field makes the action a no-op, never an exception.
 */
import { armHackBotScript, commitRestoredDefault } from './hackBotExecutor';
import type { GameState } from './gameStateMachine.types';
import type { HackBotRecord } from './hackBotTypes';
import { isPlainRecord } from './plainRecord';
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

function appendNote(state: GameState, fields: NewNoteFields): GameState {
  const notes = createNoteDoc(state.notesDocs, {
    ...fields,
    id: nextNoteDocId(state.notesDocs),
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
  return { ...state, notesDocs: updateNoteDoc(state.notesDocs, id, fields, noteClock(state)) };
}

export function handleNoteDelete(state: GameState, payload: unknown): GameState {
  const id = textOf(payload, 'id');
  if (id === undefined) return state;
  return { ...state, notesDocs: deleteNoteDoc(state.notesDocs, id) };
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
  const bot = state.hackBots.find((candidate) => candidate.id === botId);
  if (bot === undefined) return state;
  const faulted = bot.status === 'FAULT' && bot.lastFaultDump !== undefined;
  return appendNote(state, {
    title: `${bot.name} source`,
    body: formatFaultDump(source, faulted ? bot.lastFaultDump : undefined),
    sourceBotId: bot.id,
    hasFaultDump: faulted,
  });
}

function replaceHackBot(
  state: GameState,
  botId: string,
  update: (bot: HackBotRecord) => HackBotRecord
): GameState {
  if (!state.hackBots.some((bot) => bot.id === botId)) return state;
  return {
    ...state,
    hackBots: state.hackBots.map((bot) => (bot.id === botId ? update(bot) : bot)),
  };
}
