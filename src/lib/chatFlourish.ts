/** Chat-only replies. They are not ledger intents, so they never produce an engine action. */

export type FlourishKind = 'picture' | 'bad_robot' | 'echo';

const PICTURE_EMOJI: readonly string[] = [
  '🌟',
  '🚀',
  '🪐',
  '🛸',
  '👽',
  '🌙',
  '🦊',
  '🐙',
  '🍕',
  '🎨',
];

const PICTURE_REQUEST =
  /^(?:(?:can|could|would) you |please )*(?:give|make|generate) (?:me )?a picture(?: of .+)?(?: please)?$/;
const BAD_ROBOT = /^bad(?: robot)?$/;
/** The player's words, spoken back unchanged: `echo <text>`, `repeat <text>`, `say again <text>`, `say <text>`. */
const ECHO = /^(?:echo|repeat|say again|say)\b\s+(.+)$/i;
/** Reserved commands spoken with nothing to repeat stay out of the echo flourish. */
const BARE_RESERVED = /^(?:repeat|say again)$/i;

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function matchFlourish(input: string): FlourishKind | null {
  const text = normalize(input);
  if (BAD_ROBOT.test(text)) return 'bad_robot';
  if (PICTURE_REQUEST.test(text)) return 'picture';
  if (BARE_RESERVED.test(text)) return null;
  if (ECHO.test(text)) return 'echo';
  return null;
}

/** `random` is in [0, 1). `input` is the raw trimmed player line. */
export function flourishReply(kind: FlourishKind, random: number, input: string): string {
  if (kind === 'bad_robot') return '💩';
  if (kind === 'echo') return echoOf(input);
  const index = Math.min(Math.floor(random * PICTURE_EMOJI.length), PICTURE_EMOJI.length - 1);
  return `Sure! Here it is ${PICTURE_EMOJI[index]}`;
}

function echoOf(input: string): string {
  return (ECHO.exec(input)?.[1] ?? '').trim();
}
