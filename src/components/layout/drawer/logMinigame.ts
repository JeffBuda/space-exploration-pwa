/** Log lines of a game whose def declares them, read from the kind the entry's state diff names. */
import { isRecord } from '@/lib/records';
import { bodyName, made, type DescribedEntry } from './logMessageParts';
import type { LogNames, RawLogEntry } from './logTypes';
import type { MinigameLogText } from '@/engine/minigames/outcome.types';

interface AssistRoll {
  readonly roll: number;
  readonly threshold: number;
  readonly succeeded: boolean;
}

const sideOf = (
  entry: RawLogEntry,
  side: 'prev' | 'next'
): Readonly<Record<string, unknown>> | undefined => {
  const raw = entry.stateDiff?.minigames?.[side];
  return isRecord(raw) ? raw : undefined;
};

const asKind = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

function activeKindOf(entry: RawLogEntry, side: 'prev' | 'next'): string | undefined {
  const active = sideOf(entry, side)?.active;
  return isRecord(active) ? asKind(active.kind) : undefined;
}

function lastResultWon(entry: RawLogEntry, side: 'prev' | 'next'): boolean | undefined {
  const result = sideOf(entry, side)?.lastResult;
  return isRecord(result) && typeof result.won === 'boolean' ? result.won : undefined;
}

function lastAssistRoll(entry: RawLogEntry, side: 'prev' | 'next'): AssistRoll | undefined {
  const assist = sideOf(entry, side)?.lastAssist;
  if (
    !isRecord(assist) ||
    typeof assist.roll !== 'number' ||
    typeof assist.threshold !== 'number' ||
    typeof assist.succeeded !== 'boolean'
  ) {
    return undefined;
  }
  return { roll: assist.roll, threshold: assist.threshold, succeeded: assist.succeeded };
}

/** The game the entry is about: named by a submit, else by the run that began or ended. */
function kindOf(entry: RawLogEntry, side: 'prev' | 'next'): string | undefined {
  return asKind(entry.action?.payload?.kind) ?? activeKindOf(entry, side);
}

function textOf(entry: RawLogEntry, names: LogNames, side: 'prev' | 'next') {
  const kind = kindOf(entry, side);
  return kind === undefined ? undefined : names.minigameLog?.(kind);
}

function fill(template: string, entry: RawLogEntry, names: LogNames, dest = ''): string {
  return template.split('{dest}').join(dest).split('{body}').join(bodyName(entry, names));
}

const line = (text: MinigameLogText, message: string): DescribedEntry =>
  made(text.category, message);

/** The game began. */
export function describeGameEntered(
  entry: RawLogEntry,
  names: LogNames,
  dest: string
): DescribedEntry | undefined {
  const text = textOf(entry, names, 'next');
  return text && line(text, fill(text.entered, entry, names, dest));
}

/** The game ended in a win and the ship goes on with its hop. */
export function describeGameResumed(
  entry: RawLogEntry,
  names: LogNames,
  dest: string
): DescribedEntry | undefined {
  const text = textOf(entry, names, 'prev');
  return text?.resumed === undefined
    ? undefined
    : line(text, fill(text.resumed, entry, names, dest));
}

/** A submitted run was judged. */
export function describeGameResult(
  entry: RawLogEntry,
  names: LogNames
): DescribedEntry | undefined {
  const text = textOf(entry, names, 'prev');
  const won = lastResultWon(entry, 'next');
  if (!text || won === undefined) return undefined;
  return line(text, fill(won ? text.won : text.lost, entry, names));
}

/** The d100 alternative was taken. */
export function describeGameAssist(
  entry: RawLogEntry,
  names: LogNames
): DescribedEntry | undefined {
  const text = textOf(entry, names, 'prev');
  if (!text) return undefined;
  const rolled = lastAssistRoll(entry, 'next');
  if (!rolled) return line(text, 'Rolled the d100');
  const verdict = rolled.succeeded ? text.assistWon : text.assistLost;
  return line(text, `Rolled d100: ${rolled.roll} (needed ${rolled.threshold}+), ${verdict}`);
}
