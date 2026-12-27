/** Reading the map tools: path, neighbors, check, map, and the one that changes the map, reveal. Systems are resolved here, so a misspelling is noted like any other. */
import { done, type FirstSegment, type Reader } from './parseContext';
import { numberAt, wordsText, type Word } from './tokens';
import { resolveSystem } from './systemRef';
import type { Parsed } from './types';
import { FILLER_WORDS, PLACE_MARKERS } from './vocabulary';

const fail = (error: string): Parsed<FirstSegment> => ({ ok: false, error });

const PATH_HELP = 'Path from where to where? Try "debug path sol to tesla" or "debug path tesla".';
const MAP_HELP = 'Map how far? Try "debug map", "debug map sol within 3 hops" (1 to 8 hops).';
const MAX_MAP_HOPS = 8;
const DEFAULT_MAP_HOPS = 2;

const JOINERS: ReadonlySet<string> = new Set(['to', 'and', '->', '>', 'towards', 'toward', 'into']);
const NAME_NOISE: ReadonlySet<string> = new Set([
  ...PLACE_MARKERS,
  'from',
  'between',
  'for',
  'system',
  'systems',
]);
const HOP_LEADS: ReadonlySet<string> = new Set(['within', 'depth', 'radius', 'range']);
const HOP_TRAILS: ReadonlySet<string> = new Set(['hop', 'hops', 'jump', 'jumps', 'deep', 'step']);
const SCAN_WORDS: ReadonlySet<string> = new Set([
  'scan',
  'scanned',
  'scanning',
  'charted',
  'full',
  'fully',
]);
const ALL_WORDS: ReadonlySet<string> = new Set([
  'all',
  'everything',
  'every',
  'sector',
  'everywhere',
  'whole',
]);

const cleaned = (words: readonly Word[]): readonly Word[] =>
  words.filter((word) => !FILLER_WORDS.has(word.low) && !NAME_NOISE.has(word.low));

/** The system a tool names, or the one the ship is in when the words name none. */
function systemOrHere(words: readonly Word[], ctx: Parameters<Reader>[1]): Parsed<string> {
  const text = wordsText(cleaned(words));
  return text === '' ? { ok: true, value: ctx.state.currentLocationId } : resolveSystem(text, ctx);
}

const parsePath: Reader = (rest, ctx) => {
  const words = cleaned(rest);
  const lead = words.at(0);
  const body = lead !== undefined && JOINERS.has(lead.low) ? words.slice(1) : words;
  const at = body.findIndex((word, index) => index > 0 && JOINERS.has(word.low));
  const toWords = at < 0 ? body : body.slice(at + 1);
  if (toWords.length === 0) return fail(PATH_HELP);
  const from = at < 0 ? systemOrHere([], ctx) : systemOrHere(body.slice(0, at), ctx);
  if (!from.ok) return from;
  const to = resolveSystem(wordsText(toWords), ctx);
  return to.ok ? done({ kind: 'path', from: from.value, to: to.value }) : to;
};

const parseNeighbors: Reader = (rest, ctx) => {
  const system = systemOrHere(rest, ctx);
  return system.ok ? done({ kind: 'neighbors', system: system.value }) : system;
};

const parseCheck: Reader = () => done({ kind: 'check' });

interface Hops {
  readonly hops: number | null;
  readonly rest: readonly Word[];
}

/** A number counts as the hop count when a hop word is beside it, or when it is the only thing said ("map 3"). */
function takeHops(words: readonly Word[]): Hops {
  for (const index of words.keys()) {
    const number = numberAt(words, index);
    if (number === null) continue;
    const lead = HOP_LEADS.has(words.at(index - 1)?.low ?? '') && index > 0 ? 1 : 0;
    const after = words.at(index + number.length)?.low ?? '';
    const trail = HOP_TRAILS.has(after) ? 1 : 0;
    if (lead + trail === 0 && words.length !== number.length) continue;
    return {
      hops: number.value,
      rest: [...words.slice(0, index - lead), ...words.slice(index + number.length + trail)],
    };
  }
  return { hops: null, rest: words };
}

const parseMap: Reader = (rest, ctx) => {
  const { hops, rest: others } = takeHops(rest);
  const reach = hops ?? DEFAULT_MAP_HOPS;
  if (reach < 1 || reach > MAX_MAP_HOPS) return fail(MAP_HELP);
  const center = systemOrHere(
    others.filter((word) => !HOP_LEADS.has(word.low) && !HOP_TRAILS.has(word.low)),
    ctx
  );
  return center.ok ? done({ kind: 'map', center: center.value, hops: reach }) : center;
};

const parseReveal: Reader = (rest, ctx) => {
  const scan = rest.some((word) => SCAN_WORDS.has(word.low));
  const everything = rest.some((word) => ALL_WORDS.has(word.low));
  if (everything) return done({ kind: 'write', write: { cmd: 'reveal', systemId: null, scan } });
  const named = rest.filter((word) => !SCAN_WORDS.has(word.low));
  const system = systemOrHere(named, ctx);
  return system.ok
    ? done({ kind: 'write', write: { cmd: 'reveal', systemId: system.value, scan } })
    : system;
};

/** The readers of the map tools, keyed by verb id. */
export const MAP_READERS: Readonly<Record<string, Reader>> = {
  path: parsePath,
  neighbors: parseNeighbors,
  check: parseCheck,
  map: parseMap,
  reveal: parseReveal,
};
