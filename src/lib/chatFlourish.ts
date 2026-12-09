/** Chat-only replies. They are not ledger intents, so they never produce an engine action. */

export type FlourishKind = 'picture' | 'bad_robot';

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
  return null;
}

/** `random` is in [0, 1). */
export function flourishReply(kind: FlourishKind, random: number): string {
  if (kind === 'bad_robot') return '💩';
  const index = Math.min(Math.floor(random * PICTURE_EMOJI.length), PICTURE_EMOJI.length - 1);
  return `Sure! Here it is ${PICTURE_EMOJI[index]}`;
}
