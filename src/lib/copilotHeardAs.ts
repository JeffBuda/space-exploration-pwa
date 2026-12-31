/**
 * Sound-alike matching for a short spoken order that the parser could not read. Speech
 * recognition writes the wrong word for a short command far more often than a typist makes a
 * typo: "port" comes back as "court", "scan" as "scam". The typo matcher cannot see those (the
 * first letter differs), so a word is reduced to the consonants it is heard by and compared
 * with the few phrases that would run on this screen right now.
 *
 * Pure and deterministic. It only ever picks one of the phrases it is given, so it can never
 * invent a command; the session still asks before it runs anything that changes the game.
 */
import { lookup } from './records';

/** Spelling shortcuts that sound like one letter, applied in order to a lower-case word. */
const SOUND_REWRITES: readonly (readonly [RegExp, string])[] = [
  [/^kn/, 'n'],
  [/^wr/, 'r'],
  [/^wh/, 'w'],
  [/ph/g, 'f'],
  [/(?:sh|ch|tch)/g, 's'],
  [/th/g, 't'],
  [/ck/g, 'k'],
  [/qu/g, 'kw'],
  [/gh/g, ''],
  [/c(?=[eiy])/g, 's'],
  [/[cq]/g, 'k'],
  [/x/g, 'ks'],
];

/** Consonants that recognition swaps for each other collapse to one letter; vowels drop out. */
const SOUND_CLASS: Readonly<Record<string, string>> = {
  b: 'P',
  p: 'P',
  d: 'T',
  t: 'T',
  g: 'K',
  k: 'K',
  f: 'F',
  v: 'F',
  s: 'S',
  z: 'S',
  j: 'S',
  m: 'N',
  n: 'N',
  l: 'L',
  r: 'R',
  w: 'W',
};

const VOWELS = 'aeiouy';

/** Two different sounds made the same way, or in the same place, that a recogniser confuses. */
const NEAR_SOUNDS: readonly ReadonlySet<string>[] = [
  new Set(['P', 'T', 'K']),
  new Set(['F', 'S']),
  new Set(['P', 'F']),
];

const NEAR_COST = 0.5;
/** Fewer consonants than this say too little about a word to match it by sound. */
const MIN_SKELETON = 3;
/** A longer word has room for one whole wrong sound; a short one for a near sound only. */
const WHOLE_EDIT_MIN_SKELETON = 4;

/** A plural or verb "s" is not heard as a word of its own, so "ports" sounds like "port". */
function withoutFinalS(skeleton: string): string {
  return skeleton.length > MIN_SKELETON && skeleton.endsWith('S')
    ? skeleton.slice(0, -1)
    : skeleton;
}

/** The consonants a word is heard by, vowels dropped: "court" → "KRT", "port" → "PRT". */
export function soundSkeleton(word: string): string {
  const spelled = SOUND_REWRITES.reduce(
    (text, [pattern, sound]) => text.replace(pattern, sound),
    word.toLowerCase().replace(/[^a-z]/g, '')
  );
  const sounds = Array.from(spelled).map((letter, index) => {
    if (VOWELS.includes(letter)) return index === 0 ? 'A' : '';
    if (letter === 'h') return index === 0 ? 'H' : '';
    return lookup(SOUND_CLASS, letter) ?? '';
  });
  return withoutFinalS(
    sounds.filter((sound, index) => sound !== '' && sound !== sounds[index - 1]).join('')
  );
}

function substitutionCost(a: string, b: string): number {
  if (a === b) return 0;
  return NEAR_SOUNDS.some((group) => group.has(a) && group.has(b)) ? NEAR_COST : 1;
}

/** Edit distance between two skeletons, where swapping near sounds costs half an edit. */
export function skeletonDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, column) => column);
  for (let row = 1; row <= a.length; row++) {
    const current = [row];
    for (let column = 1; column <= b.length; column++) {
      current.push(
        Math.min(
          previous[column] + 1,
          current[column - 1] + 1,
          previous[column - 1] + substitutionCost(a.charAt(row - 1), b.charAt(column - 1))
        )
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/** How far the heard word is from the phrase word by sound, or Infinity when it says too little. */
function wordDistance(heard: string, phrase: string): number {
  const a = soundSkeleton(heard);
  const b = soundSkeleton(phrase);
  const distance = skeletonDistance(a, b);
  if (Math.min(a.length, b.length) < MIN_SKELETON) return distance === 0 ? 0 : Infinity;
  return distance;
}

function isCloseEnough(distance: number, shortest: number): boolean {
  return distance <= NEAR_COST || (distance <= 1 && shortest >= WHOLE_EDIT_MIN_SKELETON);
}

/** The distance of a whole phrase: its words must pair up one for one. Infinity when they do not. */
function phraseDistance(heard: readonly string[], phrase: readonly string[]): number {
  if (heard.length !== phrase.length) return Infinity;
  const distances = heard.map((word, index) => wordDistance(word, phrase[index]));
  const shortest = Math.min(
    ...heard.map((word, index) =>
      Math.min(soundSkeleton(word).length, soundSkeleton(phrase[index]).length)
    )
  );
  const total = distances.reduce((sum, distance) => sum + distance, 0);
  return isCloseEnough(total, shortest) ? total : Infinity;
}

/**
 * The candidate that `heard` most likely was meant to be, or null when none sounds close. The
 * candidates come in priority order; of those equally close, the first wins. A line that is
 * already a candidate word for word is never a mishearing.
 */
export function closestBySound(heard: string, candidates: readonly string[]): string | null {
  const words = heard.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length === 0 || words.length > 2 || candidates.includes(words.join(' '))) return null;
  const scored = candidates.map((candidate) => ({
    candidate,
    distance: phraseDistance(words, candidate.toLowerCase().split(' ')),
  }));
  const best = Math.min(...scored.map((entry) => entry.distance));
  return Number.isFinite(best)
    ? (scored.find((entry) => entry.distance === best)?.candidate ?? null)
    : null;
}
