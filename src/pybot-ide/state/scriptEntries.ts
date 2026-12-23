import { problemsOf, type IdeProblem } from '../check/problems';
import { applyPatch, type ScriptRecord } from '../library/schema';

export interface LibraryScript {
  readonly record: ScriptRecord;
  readonly problems: readonly IdeProblem[];
  /** The source last written to the library; the open text differs from it while the tab is unsaved. */
  readonly savedSource: string;
}

export const isDirty = (entry: LibraryScript): boolean => entry.record.source !== entry.savedSource;

export const entryOf = (
  record: ScriptRecord,
  savedSource: string = record.source
): LibraryScript => ({
  record,
  problems: problemsOf(record.source),
  savedSource,
});

/** Applies `change` to the script named `id` and leaves the others as they are. */
export const mapScript = (
  scripts: readonly LibraryScript[],
  id: string,
  change: (entry: LibraryScript) => LibraryScript
): readonly LibraryScript[] =>
  scripts.map((entry) => (entry.record.id === id ? change(entry) : entry));

export const withRecord = (entry: LibraryScript, record: ScriptRecord): LibraryScript =>
  entryOf(record, entry.savedSource);

/** The script as it was last saved: the open text is replaced by the saved text. */
export const revertedEntry = (entry: LibraryScript): LibraryScript =>
  entryOf(applyPatch(entry.record, { source: entry.savedSource }), entry.savedSource);

/** The script with `source` written to the library: that text is now both open and saved. */
export const savedEntry = (entry: LibraryScript, source: string): LibraryScript =>
  entryOf(applyPatch(entry.record, { source }), source);
