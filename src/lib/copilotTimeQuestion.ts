/**
 * Questions about timing. "when" opens a question ("when was Magellan-1 launched?") or joins a
 * condition ("when I land, mine iron"), and the word alone cannot tell them apart. The words
 * around it can: an auxiliary verb right after "when" puts the verb before its subject, which is a
 * question; a subject keeps it a condition. A question is only ever answered, never run, so reading
 * a line as a question cannot make it execute. A line that is not clearly a question stays a
 * condition. Pure; the text is lower case with straight apostrophes and no greeting.
 */

/** Verbs that, right after "when", come before their subject: the clause asks. */
const AUXILIARIES =
  'was|were|is|are|am|did|does|do|will|would|can|could|should|shall|has|have|had|may|might';

/** A direct question: "when was X launched", "when will we arrive", "when's the next lane". */
const DIRECT = new RegExp(`^(when(?:'s|\\s+(?:${AUXILIARIES})\\b).*)$`);

/** Leads whose object is always a question ("do you know when X was launched"). */
const ASKING = new RegExp(
  '^(?:do you (?:happen to )?know|(?:i|we) (?:want|would like|need) to know' +
    "|i(?:'m| am| was)? wonder(?:ing)?|(?:do you have )?any idea" +
    '|(?:can|could|would|will) you (?:please )?(?:tell|say) me)\\s+(when\\b.*)$'
);

/** "tell me when X arrives" sets a trigger. It asks for a time only in the past or future tense. */
const TELLING = /^(?:please )?(?:tell|show|let) me (?:know )?(when\b.*)$/;
const PAST_OR_FUTURE = /\b(?:was|were|did|had|will)\b|'ll\b/;

/** A question word or past auxiliary that opens a question the timing word only places in time. */
const TIMING_REFERENCE =
  /^(?!how about\b)(?:what|where|who|whom|whose|which|how|why|did|was|were|has|have|had)\b.*\b(?:when|once|after)\b/;

const TIMING_WORDS = /\b(?:when|once|after)\b/g;

/**
 * What StarBot says to a timing question nothing answers. Every question it offers is answered by
 * the probe templates or the whole-line phrases, and a test keeps that true.
 */
export const TIME_QUESTION_UNANSWERED =
  "I can't answer that timing question yet. Try “when will we arrive?”, “when is my contract due?”, “when will I go bankrupt?” or, for a probe, “when was probe 1 launched?”, “when will probe 1 arrive?” or “when did probe 1 lose contact?”.";

export interface TimeQuestion {
  /**
   * The "when …" clause without any lead, for the question templates. Null when the timing word
   * only places another question in time ("what happened after the pirates hit us").
   */
  readonly when: string | null;
}

/**
 * The clause asked directly. After a lead the verb keeps its place ("when we arrive"); for "we" and
 * "I", which need no agreement, that is the direct "when do we arrive" and "when will we arrive".
 */
function canonicalWhen(clause: string): string {
  return clause
    .replace(/^when's\b/, 'when is')
    .replace(/^when (we|i)(?: will|'ll)\b/, 'when will $1')
    .replace(new RegExp(`^when (we|i) (?!(?:${AUXILIARIES})\\b)`), 'when do $1 ');
}

/** The timing question a line asks, or null when "when" (if present) joins a condition. */
export function readTimeQuestion(text: string): TimeQuestion | null {
  const direct = DIRECT.exec(text);
  if (direct) return { when: canonicalWhen(direct[1]) };
  const asking = ASKING.exec(text);
  if (asking) return { when: canonicalWhen(asking[1]) };
  const telling = TELLING.exec(text);
  if (telling && (DIRECT.test(telling[1]) || PAST_OR_FUTURE.test(telling[1]))) {
    return { when: canonicalWhen(telling[1]) };
  }
  return TIMING_REFERENCE.test(text) ? { when: null } : null;
}

/**
 * The line without the timing word the question itself uses, so the conditional check sees only
 * the rest: an "if" in the same line still makes it a condition.
 */
export function withoutQuestionTiming(text: string, question: TimeQuestion): string {
  return question.when === null ? text.replace(TIMING_WORDS, ' ') : text.replace(/\bwhen\b/, ' ');
}
