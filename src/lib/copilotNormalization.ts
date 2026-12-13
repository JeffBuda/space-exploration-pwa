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
  /** A conditional word (`if`, `when`, `once`…) appears anywhere in the utterance. */
  readonly conditional: boolean;
  /** A question word opens the utterance (not a request such as "can you"), it ends with "?", or it embeds "whether". */
  readonly interrogative: boolean;
}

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

/** Whole-word match anywhere in the text. Punctuation around a word still counts. */
function containsAnyWord(text: string, words: readonly string[]): boolean {
  return words.some((word) => new RegExp(`\\b${escapeRegExp(word)}\\b`).test(text));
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
  interrogative: boolean
): SpeechAct {
  if (conditional) return 'CONDITIONAL';
  if (negated) return 'NEGATED_COMMAND';
  if (interrogative) return 'QUESTION';
  return containsAnyWord(text, SUGGESTION_WORDS) ? 'SUGGESTION' : 'COMMAND';
}

function expandContractions(text: string): string {
  let result = text;
  for (const [from, to] of CONTRACTIONS) {
    result = result.replace(new RegExp(`\\b${escapeRegExp(from)}\\b`, 'g'), to);
  }
  return result;
}

/**
 * iOS dictation dashes (`–`, `—`, …) mark the joins inside an identifier
 * ("Hawking C – one"), so every Unicode dash becomes a plain hyphen before
 * tokenizing. Shared with the parser's tokenizer, which reads raw clauses.
 */
export function normalizeUnicodeDashes(text: string): string {
  return text.replace(/[\u2010-\u2015]/g, '-');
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
  let padded = ` ${result} `;
  for (const frame of FRAMES) {
    padded = padded.split(` ${frame} `).join(' ');
  }
  result = padded.trim();

  // iOS dictation separates verb and target with a comma ("orbit, Hawking …"):
  // a comma is a delimiter inside one command, never a clause break here.
  result = result.replace(/,/g, ' ').replace(/\s+/g, ' ');
  // A spaced hyphen between two words joins an identifier ("c - one" → "c-one").
  result = result.replace(/(\w)\s+-\s+(\w)/g, '$1-$2');

  // Drop trailing sentence punctuation the parser would otherwise treat as part of the last word.
  return result.replace(/[.!?]+$/, '').trim();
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

  const conditional = containsAnyWord(text, CONDITIONAL_WORDS);
  // "No deadline" describes a contract; it does not negate the command.
  const negationText = text.replace(/\bno[-\s](?:deadline|time limit)\b/g, 'untimed');
  // "mine No" names the element Nobelium: there, "no" is the verb's object, not a negation.
  const noAsObject = /\b(?:mine|buy|sell|extract|purchase)(?:\s+\d+)?\s+no\b/.test(negationText);
  const negated =
    containsAnyWord(
      negationText,
      NEGATION_WORDS.filter((word) => word !== 'no')
    ) ||
    (containsAnyWord(negationText, ['no']) && !noAsObject);
  const interrogative = isInterrogative(text) || containsAnyWord(text, EMBEDDED_QUESTION_WORDS);

  return {
    original,
    normalized: normalizeText(text),
    speechAct: classifySpeechAct(text, conditional, negated, interrogative),
    negated,
    conditional,
    interrogative,
  };
}
