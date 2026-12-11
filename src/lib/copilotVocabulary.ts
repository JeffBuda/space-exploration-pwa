/**
 * Fixed vocabulary of the Ship Co-Pilot parser: noise words, verb aliases, headings and
 * confirmation words. Plain data — extend a list here to teach the Co-Pilot a new phrase.
 */
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import type { CopilotCommand } from './copilotTypes';

type VerbKind = CopilotCommand['kind'];

export const FILLER_PHRASES: readonly string[] = [
  'thank you',
  'can you',
  'could you',
  'would you',
  'will you',
  'for me',
  'i want to',
  'i would like to',
  'go ahead and',
];

/** Greetings, polite filler and English articles: dropped everywhere in a clause. */
export const NOISE_TOKENS: ReadonlySet<string> = new Set([
  'hi',
  'hello',
  'hey',
  'yo',
  'greetings',
  'sup',
  'please',
  'pls',
  'just',
  'thanks',
  'thx',
  'a',
  'an',
  'the',
  'my',
  'our',
  'actually',
  'instead',
]);

/** Words that may sit between a verb and its target without being part of it. */
export const ARGUMENT_NOISE: ReadonlySet<string> = new Set([
  'system',
  'star',
  'planet',
  'moon',
  'body',
  'to',
  'toward',
  'towards',
  'about',
  'on',
  'at',
  'of',
  'from',
  'in',
  'into',
  'route',
  'stop',
  'me',
  'unit',
  'units',
  'x',
  'some',
  'element',
]);

export const VERB_PHRASES: readonly (readonly [string, VerbKind])[] = [
  ['select', 'select'],
  ['route', 'select'],
  ['plot route', 'select'],
  ['plot', 'select'],
  ['navigate', 'select'],
  ['take me to', 'select'],
  ['go to', 'select'],
  ['head to', 'select'],
  ['add', 'select'],
  ['how far away is', 'info'],
  ['how far is', 'info'],
  ['deselect', 'deselect'],
  ['unselect', 'deselect'],
  ['remove last', 'undo'],
  ['remove', 'deselect'],
  ['undo', 'undo'],
  ['save route', 'save_route'],
  ['store route', 'save_route'],
  ['clear route', 'clear_route'],
  ['reset route', 'clear_route'],
  ['tell me about', 'info'],
  ['info', 'info'],
  ['inspect', 'info'],
  ['telemetry', 'info'],
  ['status', 'status'],
  ['where am i', 'where'],
  ['where', 'where'],
  ['location', 'where'],
  ['cargo', 'cargo'],
  ['inventory', 'cargo'],
  ['probe inventory', 'probes'],
  ['probe count', 'probes'],
  ['probe counts', 'probes'],
  ['probes', 'probes'],
  ['energy', 'energy'],
  ['fuel', 'energy'],
  ['codex', 'codex'],
  ['goals', 'goals'],
  ['goal', 'goals'],
  ['achievements', 'goals'],
  ['help', 'help'],
  ['commands', 'help'],
  ['warp', 'warp'],
  ['engage', 'warp'],
  ['depart', 'warp'],
  ['abort', 'abort'],
  ['scan', 'scan'],
  ['orbit', 'orbit'],
  ['land', 'land'],
  ['descend', 'land'],
  ['takeoff', 'takeoff'],
  ['take off', 'takeoff'],
  ['lift off', 'takeoff'],
  ['mine', 'mine'],
  ['mining', 'mine'],
  ['start mining', 'mine'],
  ['extract', 'mine'],
  ['port', 'port'],
  ['spaceport', 'port'],
  ['dock', 'port'],
  ['market', 'market'],
  ['buy', 'buy'],
  ['purchase', 'buy'],
  ['sell', 'sell'],
  ['launch probe', 'probe'],
  ['probe', 'probe'],
  ['export', 'export'],
  ['copy', 'export'],
  ['download', 'export_file'],
  ['save', 'export_file'],
];

/** Longest phrase first, so `save route` beats `save` at the same position. */
export const VERBS = VERB_PHRASES.map(([phrase, kind]) => ({
  tokens: phrase.split(' '),
  kind,
})).sort((a, b) => b.tokens.length - a.tokens.length);

export const FILE_FLAGS: ReadonlySet<string> = new Set(['--file', 'file', '--save']);

/** Words that may follow "save" or "download" when they mean the chat log. Any other object is refused. */
export const FILE_SAVE_WORDS: ReadonlySet<string> = new Set([
  ...FILE_FLAGS,
  'transcript',
  'log',
  'chat',
  'session',
  'text',
  'it',
  'this',
  'as',
  'to',
  'on',
  'in',
]);

export const DIRECTION_WORDS: Readonly<Record<string, ProbeDirection>> = {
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

/** Spoken number words ("buy five iron" → 5), shared by the entity extractor and compound planner. */
export const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

export const PROBE_TIERS: ReadonlySet<string> = new Set<ProbeTierId>(['recon', 'survey']);

/** Words that mark a purchase as unmanned probes rather than an element. */
export const PROBE_WORDS: ReadonlySet<string> = new Set(['probe', 'probes']);

export const MAX_TRADE_QUANTITY = 9999;

export const CONFIRM_WORDS: ReadonlySet<string> = new Set([
  'yes',
  'y',
  'confirm',
  'ok',
  'okay',
  'yep',
  'yeah',
  'sure',
  'proceed',
  'go ahead',
  'do it',
]);

export const CANCEL_WORDS: ReadonlySet<string> = new Set([
  'no',
  'n',
  'cancel',
  'abort',
  'nope',
  'nevermind',
  'never mind',
]);
