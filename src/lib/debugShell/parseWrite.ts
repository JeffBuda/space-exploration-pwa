/** Reading the lines that change the game: new, rm, set and skip. Places stay text here; the run resolves them against the sector. */
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import { lookup } from '../records';
import { parseDuration } from './duration';
import { matchWord } from './matchWord';
import { done, noteCorrection, type FirstSegment, type Reader } from './parseContext';
import { parseNewRun } from './parseTools';
import { numberAt, wordsText, type Word } from './tokens';
import type { Parsed, RemovalKind, RemovalTarget, SettingId, WriteCommand } from './types';
import { FILLER_WORDS, NOUN_WORDS, PLACE_MARKERS } from './vocabulary';

const write = (cmd: WriteCommand): Parsed<FirstSegment> => done({ kind: 'write', write: cmd });
const fail = (error: string): Parsed<FirstSegment> => ({ ok: false, error });

const CREATE_HELP =
  'Make what? Try "debug new colony <body>", "new freighter [at <port>] [to <port>] [hacked]", "new probe [N] [mk2] [at <system>] [N|NE|E|…]" or "new pirate [on <lane>]".';

const BEARINGS: Readonly<Record<string, ProbeDirection>> = {
  n: 'N',
  north: 'N',
  ne: 'NE',
  northeast: 'NE',
  e: 'E',
  east: 'E',
  se: 'SE',
  southeast: 'SE',
  s: 'S',
  south: 'S',
  sw: 'SW',
  southwest: 'SW',
  w: 'W',
  west: 'W',
  nw: 'NW',
  northwest: 'NW',
};

const TIERS: Readonly<Record<string, ProbeTierId>> = {
  mk1: 'recon_mk1',
  mk2: 'recon_mk2',
  mk3: 'recon_mk3',
  recon_mk1: 'recon_mk1',
  recon_mk2: 'recon_mk2',
  recon_mk3: 'recon_mk3',
};

const SHARE_GLUED = /^(\d+(?:\.\d+)?)(?:%|pct|percent)$/;
const SHARE_UNITS: ReadonlySet<string> = new Set(['%', 'pct', 'percent']);
const HACKED_WORDS: ReadonlySet<string> = new Set(['hacked', 'hijacked', 'cracked', 'rogue']);
const IGNORED_FREIGHTER_WORDS: ReadonlySet<string> = new Set(['neutral', 'plain', 'normal']);
const HOME_MARKERS: ReadonlySet<string> = new Set([...PLACE_MARKERS, 'from', 'home', 'between']);
const AWAY_MARKERS: ReadonlySet<string> = new Set([
  'to',
  'towards',
  'toward',
  'into',
  'and',
  'away',
]);

interface Share {
  readonly pct: number;
  readonly from: number;
  readonly length: number;
}

/** "5%", "5 percent" or "share 5" starting at `index`. */
function shareAt(words: readonly Word[], index: number): Share | null {
  const { low } = words[index];
  const glued = SHARE_GLUED.exec(low);
  if (glued !== null) return { pct: Number(glued[1]), from: index, length: 1 };
  const labelled = low === 'share' || low === 'profit';
  const start = labelled ? index + 1 : index;
  const amount = numberAt(words, start);
  if (amount === null) return null;
  const unit = SHARE_UNITS.has(words.at(start + amount.length)?.low ?? '');
  if (!labelled && !unit) return null;
  return {
    pct: amount.value,
    from: index,
    length: start - index + amount.length + (unit ? 1 : 0),
  };
}

function takeShare(words: readonly Word[]): {
  readonly pct: number | null;
  readonly rest: readonly Word[];
} {
  const found = words.map((_, index) => shareAt(words, index)).find((share) => share !== null);
  if (found === undefined) return { pct: null, rest: words };
  return {
    pct: found.pct,
    rest: [...words.slice(0, found.from), ...words.slice(found.from + found.length)],
  };
}

const withoutLeadMarkers = (words: readonly Word[]): readonly Word[] => {
  const start = words.findIndex((word) => !PLACE_MARKERS.has(word.low));
  return start < 0 ? [] : words.slice(start);
};

function colonyCommand(args: readonly Word[]): Parsed<FirstSegment> {
  const { pct, rest } = takeShare(args);
  return write({ cmd: 'colony', body: wordsText(withoutLeadMarkers(rest)), sharePct: pct });
}

function freighterCommand(args: readonly Word[]): Parsed<FirstSegment> {
  const places: Record<'home' | 'away', Word[]> = { home: [], away: [] };
  let mode: 'home' | 'away' = 'home';
  let hacked = false;
  for (const word of args) {
    if (HACKED_WORDS.has(word.low)) hacked = true;
    else if (HOME_MARKERS.has(word.low)) mode = 'home';
    else if (AWAY_MARKERS.has(word.low)) mode = 'away';
    else if (!IGNORED_FREIGHTER_WORDS.has(word.low)) places[mode].push(word);
  }
  return write({
    cmd: 'freighter',
    home: wordsText(places.home),
    away: wordsText(places.away),
    hacked,
  });
}

interface ProbeTerms {
  readonly count: number | null;
  readonly tier: ProbeTierId;
  readonly bearing: ProbeDirection | null;
}

function probeTerms(words: readonly Word[]): Parsed<ProbeTerms> {
  let terms: ProbeTerms = { count: null, tier: 'recon_mk1', bearing: null };
  for (let at = 0; at < words.length; at++) {
    const { low, raw } = words[at];
    const tier = lookup(TIERS, low);
    const bearing = lookup(BEARINGS, low);
    const count = numberAt(words, at);
    if (tier !== undefined) terms = { ...terms, tier };
    else if (bearing !== undefined) terms = { ...terms, bearing };
    else if (count !== null) {
      terms = { ...terms, count: count.value };
      at += count.length - 1;
    } else if (!/^probes?$|^drones?$/.test(low)) {
      return {
        ok: false,
        error: `“${raw}” is not a probe tier (mk1, mk2, mk3), a bearing (N, NE, E, SE, S, SW, W, NW) or a count.`,
      };
    }
  }
  return { ok: true, value: terms };
}

function probeCommand(args: readonly Word[]): Parsed<FirstSegment> {
  const marker = args.findIndex((word) => PLACE_MARKERS.has(word.low));
  const after = marker < 0 ? [] : args.slice(marker + 1);
  const last = after.at(-1);
  const trailing = after.length > 1 && last !== undefined ? lookup(BEARINGS, last.low) : undefined;
  const system = trailing === undefined ? after : after.slice(0, -1);
  const terms = probeTerms(marker < 0 ? args : args.slice(0, marker));
  if (!terms.ok) return terms;
  const bearing = terms.value.bearing ?? trailing ?? null;
  const count = terms.value.count ?? 1;
  if (bearing !== null && count !== 1) {
    return fail(
      'A probe in flight is launched one at a time. To stock the hold with several, leave the bearing off: "debug new probe 3".'
    );
  }
  if (bearing === null && system.length > 0) {
    return fail(
      'A probe launched from a system needs a bearing, for example "debug new probe at kepler NE". Without one it goes into the hold.'
    );
  }
  return write({
    cmd: 'probe',
    count,
    tier: terms.value.tier,
    system: wordsText(system),
    bearing,
  });
}

function pirateCommand(args: readonly Word[]): Parsed<FirstSegment> {
  const lead = withoutLeadMarkers(args);
  const lane = lead.at(0) !== undefined && lookup(NOUN_WORDS, lead[0].low) === 'lanes';
  return write({ cmd: 'pirate', lane: wordsText(lane ? lead.slice(1) : lead) });
}

const CREATORS: Readonly<Record<string, (args: readonly Word[]) => Parsed<FirstSegment>>> = {
  colonies: colonyCommand,
  freighters: freighterCommand,
  probes: probeCommand,
  pirates: pirateCommand,
  contracts: () =>
    fail(
      'Contracts are not made here, so a run stays reproducible from its seed. Find one with "debug ls contracts top 1 then move".'
    ),
  fleet: () => fail('Say which: "debug new probe" or "debug new freighter".'),
};

const parseCreate: Reader = (rest, ctx) => {
  const words = rest.filter((word) => !FILLER_WORDS.has(word.low));
  if (words.at(0)?.low === 'run') return parseNewRun(words.slice(1));
  const exact = words.findIndex((word) => lookup(NOUN_WORDS, word.low) !== undefined);
  const at = Math.max(exact, 0);
  const named = words.at(at);
  if (named === undefined) return fail(CREATE_HELP);
  const hit = matchWord(named.low, NOUN_WORDS);
  if (hit === null) return fail(`I cannot make “${named.raw}”. ${CREATE_HELP}`);
  if (hit.meant !== null) noteCorrection(ctx, named.raw, hit.meant);
  const creator = lookup(CREATORS, hit.value);
  return creator === undefined
    ? fail(CREATE_HELP)
    : creator(words.filter((_, index) => index !== at));
};

const REMOVAL_KINDS: Readonly<Record<string, RemovalKind>> = {
  colony: 'colony',
  freighter: 'freighter',
  probe: 'probe',
  pirate: 'pirate',
};

function typedTarget(word: Word): RemovalTarget | null {
  const split = word.raw.indexOf(':');
  const kind =
    split < 0 ? undefined : lookup(REMOVAL_KINDS, word.raw.slice(0, split).toLowerCase());
  return kind === undefined || split === word.raw.length - 1
    ? null
    : { kind, id: word.raw.slice(split + 1) };
}

const REMOVE_WHICH =
  'Remove which one? Name it, for example "debug rm colony <body>", or list some first: "debug ls colonies then rm".';

const parseRemove: Reader = (rest) => {
  if (rest.length === 0) return done({ kind: 'view' }, [{ op: 'rm' }]);
  const typed = rest.map(typedTarget);
  const targets = typed.filter((target) => target !== null);
  if (targets.length === rest.length) return write({ cmd: 'removeIds', targets });
  if (targets.length > 0) return fail('Say each piece as kind:id, or use plain words, not both.');
  const noun = lookup(NOUN_WORDS, rest[0].low) ?? null;
  const ref = wordsText(
    (noun === null ? rest : rest.slice(1)).filter((w) => !FILLER_WORDS.has(w.low))
  );
  return ref === '' ? fail(REMOVE_WHICH) : write({ cmd: 'remove', ref, noun });
};

const SETTINGS: Readonly<Record<string, SettingId>> = {
  credits: 'credits',
  credit: 'credits',
  cr: 'credits',
  money: 'credits',
  balance: 'credits',
  cash: 'credits',
  energy: 'energy',
  fuel: 'energy',
  charge: 'energy',
  bankruptcy: 'bankruptcy',
  bankrupt: 'bankruptcy',
  debt: 'bankruptcy',
  limit: 'bankruptcy',
  floor: 'bankruptcy',
};

const SET_NOISE: ReadonlySet<string> = new Set(['to', '=', 'at', 'is', 'be', 'limit', 'level']);
const MAX_WORDS: ReadonlySet<string> = new Set(['max', 'maximum', 'full', 'all']);
const SET_HELP =
  'Set what? Try "debug set credits 5000", "debug set energy max" or "debug set bankruptcy -250".';

function amountOf(word: Word): number | null {
  const found = /^(-?\d+(?:\.\d+)?)([km]?)$/.exec(word.low);
  if (found === null) return null;
  const scale = found[2] === 'k' ? 1000 : found[2] === 'm' ? 1_000_000 : 1;
  return Math.round(Number(found[1]) * scale);
}

const parseSet: Reader = (rest, ctx) => {
  const at = rest.findIndex((word) => matchWord(word.low, SETTINGS) !== null);
  if (at < 0) return fail(SET_HELP);
  const hit = matchWord(rest[at].low, SETTINGS);
  if (hit === null) return fail(SET_HELP);
  if (hit.meant !== null) noteCorrection(ctx, rest[at].raw, hit.meant);
  const values = rest.filter((word, index) => index !== at && !SET_NOISE.has(word.low));
  const first = values.at(0);
  if (first === undefined) return fail(`Set ${hit.value} to what? ${SET_HELP}`);
  if (MAX_WORDS.has(first.low) && hit.value === 'energy')
    return write({ cmd: 'set', setting: hit.value, value: 'max' });
  const value = amountOf(first) ?? numberAt(values, 0)?.value ?? null;
  return value === null
    ? fail(`“${first.raw}” is not a number. ${SET_HELP}`)
    : write({ cmd: 'set', setting: hit.value, value });
};

const parseSkip: Reader = (rest) => {
  const words = rest.filter((word) => !['ahead', 'forward', 'time', 'by'].includes(word.low));
  const seconds = parseDuration(words);
  return seconds === null
    ? fail('Skip how long? Try "debug skip 10m", "skip 2 hours" or "skip 1d". The most is 7 days.')
    : write({ cmd: 'skip', seconds });
};

/** The readers of the verbs that change the game, keyed by verb id. */
export const WRITE_READERS: Readonly<Record<string, Reader>> = {
  create: parseCreate,
  remove: parseRemove,
  set: parseSet,
  skip: parseSkip,
};
