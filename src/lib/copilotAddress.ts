/**
 * Calling StarBot by name. A line that opens or closes with the co-pilot's name is the same
 * line without it: "Starbell, what should we do next?" asks "what should we do next?". Spoken
 * input addresses the bot far more than typed input does, so the name is dropped before any
 * other gate reads the line. Pure; the transcript still shows what the player said.
 */
import type { CopilotStep } from './copilotChatMessages';

/**
 * What speech recognition makes of "bot" after "star": Whisper wrote "Starbell" and Apple
 * dictation writes "Starbucks". Any short word that starts with b is taken (bot, bell, bucks,
 * bought, board, bolt, box…) because a line only loses it at its very start, or after a
 * closing comma, where a real command never puts one.
 */
const HEARD_AS_BOT = 'b[a-z]{1,5}';

const NAME = `(?:star[\\s-]?${HEARD_AS_BOT}|co[\\s-]?pilot)`;
/**
 * After "hey" the name may also lose its "b" to the "t" before it: Whisper wrote "Hey, start
 * about" for "Hey, StarBot". Without an opener that spelling is the order "start", so it is
 * only read as the name once an opener has called.
 */
const NAME_AFTER_OPENER = `(?:star[ts]?[\\s-]?a?${HEARD_AS_BOT}|co[\\s-]?pilot)`;
const OPENER_WORDS = '(?:hi|hey|hello|yo|ok|okay|so|um|uh)[\\s,]+';
const OPENERS = `(?:${OPENER_WORDS})*`;
const BREAK = '[\\s,:;.!?\\u2013\\u2014-]*';

const CALL = `(?:${OPENERS}${NAME}|(?:${OPENER_WORDS})+${NAME_AFTER_OPENER})\\b${BREAK}`;
const LEADING = new RegExp(`^${CALL}`, 'i');
/** A call that opens a later sentence: "Hey, oh no. Hey StarBot. What's our status?". */
const SENTENCE_CALL = new RegExp(`([.!?;]\\s+)${CALL}`, 'gi');
/** A closing call needs its comma: "what should we do next, Starbot?". */
const TRAILING = new RegExp(`,\\s*${NAME}[\\s.!?]*$`, 'i');

/** A line that is only the name is read as a hello, so calling StarBot gets an answer. */
const NAME_ALONE_READS_AS = 'hello';

export interface AddressedLine {
  /** The line to read: the input without the name that called StarBot. */
  readonly text: string;
  /** True when a name was found and removed. */
  readonly addressed: boolean;
}

export function readAddress(input: string): AddressedLine {
  const withoutCall = input
    .replace(LEADING, '')
    .replace(SENTENCE_CALL, '$1')
    .replace(TRAILING, '')
    .trim();
  if (withoutCall.length === input.length) return { text: input, addressed: false };
  return { text: withoutCall === '' ? NAME_ALONE_READS_AS : withoutCall, addressed: true };
}

/** The user message at `index` shows `typed`, so the transcript keeps the player's own words. */
export function withTypedText(step: CopilotStep, index: number, typed: string): CopilotStep {
  const { messages } = step.session;
  if (messages[index]?.role !== 'user') return step;
  const shown = messages.map((message, at) =>
    at === index ? { ...message, text: typed } : message
  );
  return { ...step, session: { ...step.session, messages: shown } };
}
