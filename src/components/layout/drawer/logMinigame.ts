/** Log lines of a game whose def declares them, read from the kind the entry's state diff names. */
import { bodyName, made, type DescribedEntry } from './logMessageParts';
import type { LogNames, RawLogEntry } from './logTypes';
import type { MinigameLogText } from '@/engine/minigames/outcome.types';

interface DiffSide {
  active?: { kind?: unknown; breach?: unknown } | null;
  lastResult?: { won?: unknown } | null;
  lastAssist?: { roll: number; threshold: number; succeeded: boolean } | null;
}

const sideOf = (entry: RawLogEntry, side: 'prev' | 'next'): DiffSide | undefined =>
  entry.stateDiff?.minigames?.[side] as DiffSide | undefined;

const asKind = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

/** The game the entry is about: named by a submit, else by the run that began or ended. */
function kindOf(entry: RawLogEntry, side: 'prev' | 'next'): string | undefined {
  return asKind(entry.action?.payload?.kind) ?? asKind(sideOf(entry, side)?.active?.kind);
}

function textOf(entry: RawLogEntry, names: LogNames, side: 'prev' | 'next') {
  const kind = kindOf(entry, side);
  const text = kind === undefined ? undefined : names.minigameLog?.(kind);
  const breached = sideOf(entry, side)?.active?.breach !== undefined;
  return text?.breach && breached ? { ...text, ...text.breach } : text;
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
  const won = sideOf(entry, 'next')?.lastResult?.won;
  if (!text || typeof won !== 'boolean') return undefined;
  return line(text, fill(won ? text.won : text.lost, entry, names));
}

/** The d100 alternative was taken. */
export function describeGameAssist(
  entry: RawLogEntry,
  names: LogNames
): DescribedEntry | undefined {
  const text = textOf(entry, names, 'prev');
  if (!text) return undefined;
  const rolled = sideOf(entry, 'next')?.lastAssist;
  if (!rolled) return line(text, 'Rolled the d100');
  const verdict = rolled.succeeded ? text.assistWon : text.assistLost;
  return line(text, `Rolled d100: ${rolled.roll} (needed ${rolled.threshold}+), ${verdict}`);
}
