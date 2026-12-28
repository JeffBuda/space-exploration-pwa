/**
 * Pure normalization and speech-act detection for Ship Co-Pilot input.
 *
 * Conversational framing ("could you please scan?", "I'd like to mine iron") is
 * reduced to the plain command text the existing parser understands. Every
 * utterance is also classified: questions, suggestions, negations and
 * conditionals are unsafe speech acts and are never handed to the parser as
 * commands, so they can never silently become executable mutations.
 *
 * The module is pure — no state, no randomness, no side effects — and it never
 * dispatches an action. It never removes a negation word as noise. The session
 * layer (`submitCopilotInput`) decides what each speech act does next.
 */

import { matchesWordsFuzzy } from './copilotMatch';
import { readTimeQuestion, withoutQuestionTiming } from './copilotTimeQuestion';
import { VERBS } from './copilotVocabulary';

export type SpeechAct =
  'COMMAND' | 'QUESTION' | 'SUGGESTION' | 'NEGATED_COMMAND' | 'CONDITIONAL' | 'UNKNOWN';

export interface NormalizedInput {
  /** The exact text the player typed. */
  readonly original: string;
  /** Lower-case text with polite framing removed, ready for `parseCopilotCommand`. */
  readonly normalized: string;
  readonly speechAct: SpeechAct;
  /** A negation word appears anywhere in the utterance. */
  readonly negated: boolean;
  /** A conditional word (`if`, `when`, `once`…) appears anywhere in the utterance, unless a timing question uses it. */
  readonly conditional: boolean;
  /** The first conditional word in the utterance, for replies that name it; null when none. */
  readonly conditionWord: string | null;
  /** A question word opens the utterance (not a request such as "can you"), it ends with "?", it embeds "whether", or it asks when. */
  readonly interrogative: boolean;
  /** The utterance asks about timing ("when was X launched?", "what happened after we left?"). */
  readonly timeQuestion: boolean;
}

/** Greetings and fillers before the real sentence. */
export const LEAD_IN = /^(?:(?:hi|hey|hello|ok|okay|so|um|uh|please)[\s,]+)*/;

/** Conversational wrappers around a command. Stripped from the front, repeatedly,
 *  and from anywhere they sit surrounded by spaces. */
const FRAMES: readonly string[] = [
  'could you',
  'can you',
  'would you',
  'will you',
  'could we',
  'can we',
  'would we',
  'will we',
  'should we',
  'may we',
  'might we',
  'please',
  'thank you',
  'thanks',
  'thx',
  'i want to',
  'i would like to',
  'i need to',
  'go ahead and',
  'just',
  'let us',
];

const MIDDLE_FRAME_RULES: readonly RegExp[] = FRAMES.map(
  (frame) => new RegExp(`(?<!\\bwhen) ${escapeRegExp(frame)} `, 'g')
);

/** Contractions are expanded so the negation stays visible ("don't" -> "do not")
 *  instead of vanishing into a noise token. */
const CONTRACTIONS: readonly [string, string][] = [
  ["i'd", 'i would'],
  ["i'll", 'i will'],
  ["i'm", 'i am'],
  ["don't", 'do not'],
  ["doesn't", 'does not'],
  ["can't", 'cannot'],
  ["won't", 'will not'],
  ["shouldn't", 'should not'],
  ["couldn't", 'could not'],
  ["didn't", 'did not'],
  ["let's", 'let us'],
  ["it's", 'it is'],
  ["that's", 'that is'],
];

/** Words that open a genuine question. Matched at the start of the text only. */
const INTERROGATIVE_STARTERS: readonly string[] = [
  'can',
  'could',
  'would',
  'will',
  'should',
  'may',
  'might',
  'do',
  'does',
  'did',
  'is',
  'are',
  'was',
  'were',
  'has',
  'have',
  'had',
  'am',
  'what',
  'where',
  'when',
  'why',
  'who',
  'whom',
  'whose',
  'which',
  'how',
];

/** Openers that ask for an action ("Can you scan?"). They are requests, not questions. */
const REQUEST_OPENERS: readonly string[] = ['can you', 'could you', 'would you', 'will you'];

/** Words that make an utterance a question wherever they sit ("I want to know whether…"). */
const EMBEDDED_QUESTION_WORDS: readonly string[] = ['whether'];

/** Negation words, in the forms players actually type. Never stripped as noise. */
const NEGATION_WORDS: readonly string[] = [
  'not',
  "don't",
  'dont',
  'do not',
  'never',
  'no',
  "can't",
  'cant',
  'cannot',
  "won't",
  'wont',
  'will not',
  "shouldn't",
  'shouldnt',
  'should not',
  "couldn't",
  'couldnt',
  'could not',
  "doesn't",
  'doesnt',
  'does not',
  "didn't",
  'didnt',
  'did not',
];

/**
 * Cessation and avoidance lead-ins ("stop mining iron", "avoid landing"): the player is
 * refusing the action, not ordering it, so the utterance is negated. Standalone `abort`
 * and `cancel` are not listed — they stay explicit commands.
 */
const CESSATION_LEAD_INS: ReadonlySet<string> = new Set([
  'stop',
  'quit',
  'cease',
  'halt',
  'avoid',
  'skip',
]);

/** "stop autopylot" / "quit autobot" / "halt pybot" is an order to AutoPylot, not a refusal of an action. */
const STOPS_AUTOPYLOT = /^(?:stop|halt|quit) (?:auto[\s-]?pylot|auto[\s-]?bot|py[\s-]?bot)\b/;

/** Phrases anywhere in the line that refuse the action ("don't bother mining"). */
const AVOIDANCE_PHRASES: readonly string[] = ['do not bother', 'never mind', 'nevermind'];

/** Conditional words. An utterance built on one is never executed. */
const CONDITIONAL_WORDS: readonly string[] = [
  'if',
  'unless',
  'provided',
  'as long as',
  'when',
  'once',
  'after',
];

/** Suggestion words. Advice at most; the player must ask explicitly to act. */
const SUGGESTION_WORDS: readonly string[] = [
  'maybe',
  'perhaps',
  'we should',
  'we could',
  'how about',
  'you might want to',
  'i suggest',
  'would be nice',
  'good time to',
  'may be wise',
];

/**
 * Drops the possessive of a name ("Tesla's" → "Tesla"), so it is not read as a word. A pronoun
 * contraction such as "it's" keeps its apostrophe-s, so its meaning is unchanged.
 */
const POSSESSIVE =
  /\b(?!(?:it|that|what|there|here|where|who|let|he|she|how)['’]s\b)([a-z0-9-]+)['’]s\b/g;

export function stripPossessives(text: string): string {
  return text.replace(POSSESSIVE, '$1');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const WORD_PATTERNS = new Map<string, RegExp>();

/** The word lists are fixed, so each word's pattern is compiled once. */
function wordPattern(word: string): RegExp {
  const known = WORD_PATTERNS.get(word);
  if (known) return known;
  const created = new RegExp(`\\b${escapeRegExp(word)}\\b`);
  WORD_PATTERNS.set(word, created);
  return created;
}

/** Whole-word match anywhere in the text. Punctuation around a word still counts. */
function containsAnyWord(text: string, words: readonly string[]): boolean {
  return words.some((word) => wordPattern(word).test(text));
}

/** The word of the list that appears first in the text, or null when none appears. */
function firstWord(text: string, words: readonly string[]): string | null {
  let found: { readonly word: string; readonly index: number } | null = null;
  for (const word of words) {
    const index = wordPattern(word).exec(text)?.index;
    if (index !== undefined && (found === null || index < found.index)) found = { word, index };
  }
  return found?.word ?? null;
}

function startsWithWord(text: string, word: string): boolean {
  return text === word || text.startsWith(`${word} `);
}

function isInterrogative(text: string): boolean {
  if (REQUEST_OPENERS.some((opener) => startsWithWord(text, opener))) return false;
  if (text.endsWith('?')) return true;
  return INTERROGATIVE_STARTERS.some((word) => startsWithWord(text, word));
}

function classifySpeechAct(
  text: string,
  conditional: boolean,
  negated: boolean,
  interrogative: boolean,
  explicitCommand: boolean
): SpeechAct {
  if (conditional) return 'CONDITIONAL';
  if (negated) return 'NEGATED_COMMAND';
  if (interrogative) return 'QUESTION';
  if (containsAnyWord(text, SUGGESTION_WORDS)) return 'SUGGESTION';
  // Fail closed: only a line that opens with a known command verb is a COMMAND.
  // Anything else is UNKNOWN — the parser may still act on a clear verb hit found
  // later in the line, but unrecognized phrasing never defaults to a mutation.
  return explicitCommand ? 'COMMAND' : 'UNKNOWN';
}

/**
 * True when the normalized line carries a known command verb phrase, exactly or through
 * the bounded typo budget — wherever it sits ("check my cargo", "stauts"). A line with
 * no verb phrase at all ("iron", "banana hammock") has no explicit command pattern.
 */
function hasExplicitCommandVerb(normalized: string): boolean {
  const tokens = normalized.split(' ').filter((token) => token !== '');
  return VERBS.some((verb) => matchesWordsFuzzy(verb.tokens, tokens));
}

const CONTRACTION_RULES: readonly { readonly pattern: RegExp; readonly to: string }[] =
  CONTRACTIONS.map(([from, to]) => ({
    pattern: new RegExp(`\\b${escapeRegExp(from)}\\b`, 'g'),
    to,
  }));

function expandContractions(text: string): string {
  return CONTRACTION_RULES.reduce((result, rule) => result.replace(rule.pattern, rule.to), text);
}

/**
 * iOS dictation dashes (`–`, `—`, …) mark the joins inside an identifier
 * ("Hawking C – one"), so every Unicode dash becomes a plain hyphen before
 * tokenizing. Shared with the parser's tokenizer, which reads raw clauses.
 */
export function normalizeUnicodeDashes(text: string): string {
  return text.replace(/[\u2010-\u2015]/g, '-');
}

/** Drops a trailing run of the given punctuation characters. */
export function stripTrailingPunctuation(text: string, punctuation: string): string {
  let end = text.length;
  while (end > 0 && punctuation.includes(text.charAt(end - 1))) end--;
  return text.slice(0, end);
}

/** The two halves of a "head at|in tail" subject, split on the preposition. */
export interface ScopedSubject {
  readonly head: string;
  readonly tail: string;
}

const SCOPED_PREPOSITIONS: readonly string[] = ['at', 'in'];

/** Where the tail starts when the preposition separator opens at `headEnd`, or -1. */
function scopedTailStart(text: string, headEnd: number): number {
  let i = headEnd;
  if (i >= text.length || !/\s/.test(text.charAt(i))) return -1;
  while (i < text.length && /\s/.test(text.charAt(i))) i++;
  const preposition = SCOPED_PREPOSITIONS.find((word) => text.startsWith(word, i));
  if (preposition === undefined) return -1;
  i += preposition.length;
  const spacesStart = i;
  if (i >= text.length || !/\s/.test(text.charAt(i))) return -1;
  while (i < text.length && /\s/.test(text.charAt(i))) i++;
  if (i < text.length) return i;
  // Trailing spaces only: the tail is the final character, as a greedy `\s+` left it.
  return text.length - spacesStart >= 2 ? text.length - 1 : -1;
}

/** Split on the first "at|in" separator (with a non-empty head), or null. */
export function firstScopedSubject(text: string): ScopedSubject | null {
  for (let headEnd = 1; headEnd < text.length; headEnd++) {
    const tailStart = scopedTailStart(text, headEnd);
    if (tailStart !== -1) return { head: text.slice(0, headEnd), tail: text.slice(tailStart) };
  }
  return null;
}

/** Split on the last "at|in" separator, or null. */
export function lastScopedSubject(text: string): ScopedSubject | null {
  for (let headEnd = text.length - 1; headEnd >= 0; headEnd--) {
    const tailStart = scopedTailStart(text, headEnd);
    if (tailStart !== -1) return { head: text.slice(0, headEnd), tail: text.slice(tailStart) };
  }
  return null;
}

function normalizeText(text: string): string {
  let result = expandContractions(text);

  // Remove conversational wrappers from the front, repeatedly ("could you please ").
  let changed = true;
  while (changed) {
    changed = false;
    for (const frame of FRAMES) {
      if (startsWithWord(result, frame)) {
        result = result.slice(frame.length).trimStart();
        changed = true;
        break;
      }
    }
  }

  // Remove the same wrappers anywhere they sit surrounded by spaces ("select kepler, please").
  // Right after "when" they are the question itself ("when will we arrive"), so they stay.
  const padded = MIDDLE_FRAME_RULES.reduce(
    (text, pattern) => text.replace(pattern, ' '),
    ` ${result} `
  );
  result = padded.trim();

  // iOS dictation separates verb and target with a comma ("orbit, Hawking …"):
  // a comma is a delimiter inside one command, never a clause break here.
  result = result.replace(/,/g, ' ').replace(/\s+/g, ' ');
  // A spaced hyphen between two words joins an identifier ("c - one" → "c-one").
  result = result.replace(/(\w)\s+-\s+(\w)/g, '$1-$2');

  // Drop trailing sentence punctuation the parser would otherwise treat as part of the last word.
  return stripTrailingPunctuation(result, '.!?').trim();
}

/** Openers that ask whether the player may do something. Removed only from questions, which never run. */
const QUESTION_LEADS: readonly string[] = [
  'can i',
  'could i',
  'should i',
  'shall i',
  'may i',
  'would i',
];

/**
 * "Can you mine iron?" asks whether the ship can do it. Without "please" it is an ability
 * question, which the session answers rather than runs. "Can you please ..." is a request.
 */
export function isAbilityQuestion(input: string): boolean {
  const text = input.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  return startsWithWord(text, 'can you') && !containsAnyWord(text, ['please']);
}

/** The command a question asks about: "can i mine iron" is read as "mine iron". */
export function questionSubject(normalized: string): string {
  const lead = QUESTION_LEADS.find((candidate) => startsWithWord(normalized, candidate));
  return lead === undefined ? normalized : normalized.slice(lead.length).trimStart();
}

/**
 * Normalize one player utterance. Pure: the original text is kept alongside the
 * normalized text, and the speech act is classified before anything is stripped
 * so a negation can never be removed as noise and then missed.
 */
export function normalizeCopilotInput(input: string): NormalizedInput {
  const original = input;
  const text = normalizeUnicodeDashes(original)
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
    .replace(/\s+/g, ' ');

  const timeQuestion = readTimeQuestion(text.replace(LEAD_IN, ''));
  const conditionWord = firstWord(
    timeQuestion === null ? text : withoutQuestionTiming(text, timeQuestion),
    CONDITIONAL_WORDS
  );
  const conditional = conditionWord !== null;
  // "No deadline" describes a contract; it does not negate the command.
  const negationText = text.replace(/\bno[-\s](?:deadline|time limit)\b/g, 'untimed');
  // "mine No" names the element Nobelium: there, "no" is the verb's object, not a negation.
  const noAsObject = /\b(?:mine|buy|sell|extract|purchase)(?:\s+\d+)?\s+no\b/.test(negationText);
  const normalized = normalizeText(text);
  const firstToken = normalized.split(' ')[0] ?? '';
  const negated =
    containsAnyWord(
      negationText,
      NEGATION_WORDS.filter((word) => word !== 'no')
    ) ||
    (containsAnyWord(negationText, ['no']) && !noAsObject) ||
    // A cessation/avoidance lead-in on the normalized line ("stop mining iron")
    // refuses the action even though no negation word is present.
    (CESSATION_LEAD_INS.has(firstToken) && !STOPS_AUTOPYLOT.test(normalized)) ||
    AVOIDANCE_PHRASES.some((phrase) => containsAnyWord(normalized, [phrase]));
  const interrogative =
    timeQuestion !== null ||
    isInterrogative(text) ||
    containsAnyWord(text, EMBEDDED_QUESTION_WORDS);

  return {
    original,
    normalized,
    speechAct: classifySpeechAct(
      text,
      conditional,
      negated,
      interrogative,
      hasExplicitCommandVerb(normalized)
    ),
    negated,
    conditional,
    conditionWord,
    interrogative,
    timeQuestion: timeQuestion !== null,
  };
}
