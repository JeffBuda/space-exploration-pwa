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
  ['start mining', 'mine'],
  ['finish install', 'start'],
  ['complete install', 'start'],
  ['start run', 'start'],
  ['start game', 'start'],
  ['new game', 'start'],
  ['start', 'start'],
  ['begin', 'start'],
  ['leave spaceport', 'undock'],
  ['depart spaceport', 'undock'],
  ['exit spaceport', 'undock'],
  ['leave port', 'undock'],
  ['undock', 'undock'],
  ['back to system', 'back'],
  ['return to system', 'back'],
  ['leave orbit', 'back'],
  ['exit orbit', 'back'],
  ['back', 'back'],
  ['continue', 'continue'],
  ['acknowledge', 'continue'],
  ['resume', 'continue'],
  ['okay', 'continue'],
  ['ok', 'continue'],
  ['wait for energy', 'wait'],
  ['wait for recharge', 'wait'],
  ['advance time', 'wait'],
  ['fast forward', 'wait'],
  ['accelerate', 'wait'],
  ['recharge', 'wait'],
  ['wait', 'wait'],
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

export const PROBE_TIERS: ReadonlySet<string> = new Set<ProbeTierId>(['recon', 'survey']);

/** Words that mark a purchase as unmanned probes rather than an element. */
export const PROBE_WORDS: ReadonlySet<string> = new Set(['probe', 'probes']);

export const MAX_TRADE_QUANTITY = 9999;

/** Unit token after a wait duration ("wait 3 minutes") → seconds. */
export const WAIT_UNIT_SECONDS: Readonly<Record<string, number>> = {
  s: 1,
  sec: 1,
  secs: 1,
  second: 1,
  seconds: 1,
  m: 60,
  min: 60,
  mins: 60,
  minute: 60,
  minutes: 60,
};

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
