/**
 * Repairs for how speech recognition writes a short spoken order, applied before any other
 * gate reads the line: a word spelled out letter by letter ("P-O-R-T"), a correction of the
 * last attempt ("I said port, not court") and a word said twice ("port port"). Only words the
 * Co-Pilot knows as commands are ever rebuilt or merged, so a name, a number or an ordinary
 * sentence passes through untouched. Pure; the chat still shows what the player said.
 */
import { EXACT_COMMANDS } from './copilotExactCommands';
import { VERB_PHRASES } from './copilotVocabulary';

const isOneWord = (phrase: string): boolean => !phrase.includes(' ');

/** The single words that are a command (or the verb of one). Nothing else is rebuilt from letters. */
const COMMAND_WORDS: ReadonlySet<string> = new Set([
  ...VERB_PHRASES.map(([phrase]) => phrase).filter(isOneWord),
  ...EXACT_COMMANDS.flatMap((entry) => entry.inputs).filter(isOneWord),
]);

/** Three or more single letters joined by hyphens, dots or spaces: "P-O-R-T", "p o r t", "P. O. R. T.". */
const SPELLED_RUN = /\b[a-z](?:[\s.-]+[a-z]){2,}\b/gi;

/** Leading words that mark a repeat of the last attempt: "I said", "no, I meant", "like I said". */
const CORRECTION_LEAD =
  /^(?:(?:no|nope|sorry|again|so)[\s,]+)*(?:i\s+(?:said|meant|mean|was\s+saying)|like\s+i\s+said)\b[\s,:]*/i;

/** What the player did not mean: ", not court", "rather than court". Only read after a lead. */
const CORRECTION_TAIL = /[\s,]+(?:not|rather\s+than|instead\s+of)\b.*$/i;

/** What is left once a lead is cut: a bare "not court" says what to avoid, not what to do. */
const ONLY_A_REFUSAL = /^(?:not|rather\s+than|instead\s+of)\b/i;

const REPEATED_WORD = /\b([a-z]{3,})(?:[\s,]+\1\b)+/gi;

const LETTERS_ONLY = /[^a-z]/gi;

/** The command word the letters spell, or the letters unchanged: "i p o r t" still finds "port". */
function rebuildWord(run: string): string {
  const letters = run.replace(LETTERS_ONLY, '');
  for (let start = 0; start <= letters.length - 3; start++) {
    const word = letters.slice(start).toLowerCase();
    if (COMMAND_WORDS.has(word)) return `${letters.slice(0, start)} ${word}`.trim();
  }
  return run;
}

/** "P-O-R-T" → "port". */
export function joinSpelledLetters(text: string): string {
  return text.replace(SPELLED_RUN, rebuildWord);
}

/** "I said port PORT, not court" → "port PORT". A line without the lead is never cut. */
export function keepCorrection(text: string): string {
  const lead = CORRECTION_LEAD.exec(text);
  if (lead === null) return text;
  const kept = text.slice(lead[0].length).replace(CORRECTION_TAIL, '').trim();
  return kept === '' || ONLY_A_REFUSAL.test(kept) ? text : kept;
}

/** "port PORT" → "port". Numbers and names are never merged: "one one" can be a designator. */
export function mergeRepeatedCommand(text: string): string {
  return text.replace(REPEATED_WORD, (run: string, word: string) =>
    COMMAND_WORDS.has(word.toLowerCase()) ? word : run
  );
}

/** The line as the player meant it, or the line itself when nothing needed repair. */
export function repairSpokenLine(text: string): string {
  return mergeRepeatedCommand(keepCorrection(joinSpelledLetters(text)));
}
