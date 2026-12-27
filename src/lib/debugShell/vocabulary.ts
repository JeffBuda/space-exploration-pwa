/**
 * Every word the debug shell understands, in one place: nouns, verbs, stages, filter flags and
 * the filler a player may say around them. Keys are lower-case, one spelling per entry; the parser
 * adds typo and prefix matching on top.
 */
import type { FlagTest, NounId } from './types';

export type VerbId =
  | 'list'
  | 'find'
  | 'count'
  | 'cat'
  | 'move'
  | 'create'
  | 'remove'
  | 'set'
  | 'skip'
  | 'path'
  | 'neighbors'
  | 'check'
  | 'map'
  | 'reveal'
  | 'state'
  | 'diff'
  | 'log'
  | 'audit'
  | 'snapshot'
  | 'report'
  | 'device'
  | 'seed';

export type StageId =
  | 'head'
  | 'tail'
  | 'sort'
  | 'reverse'
  | 'count'
  | 'fields'
  | 'grep'
  | 'page'
  | 'more'
  | 'prev'
  | 'cat'
  | 'note'
  | 'copy'
  | 'move'
  | 'dock'
  | 'rm';

function wordsFor<T extends string>(id: T, words: string): readonly (readonly [string, T])[] {
  return words.split(' ').map((word) => [word, id] as const);
}

export const NOUN_WORDS: Readonly<Record<string, NounId>> = Object.fromEntries([
  ...wordsFor<NounId>('systems', 'systems system nodes node stars star'),
  ...wordsFor<NounId>('lanes', 'lanes lane edges edge hyperlanes hyperlane links link'),
  ...wordsFor<NounId>('bodies', 'bodies body planets planet moons moon worlds world'),
  ...wordsFor<NounId>('elements', 'elements element'),
  ...wordsFor<NounId>('ports', 'ports port markets market spaceports spaceport starports starport'),
  ...wordsFor<NounId>('colonies', 'colonies colony'),
  ...wordsFor<NounId>('contracts', 'contracts contract jobs job'),
  ...wordsFor<NounId>('probes', 'probes probe drones drone'),
  ...wordsFor<NounId>('freighters', 'freighters freighter bots bot haulers hauler'),
  ...wordsFor<NounId>('fleet', 'fleet fleets npcs npc'),
  ...wordsFor<NounId>('pirates', 'pirates pirate'),
  ...wordsFor<NounId>('notes', 'notes note'),
  ...wordsFor<NounId>('loans', 'loans loan'),
  ...wordsFor<NounId>('ledger', 'ledger transactions'),
  ...wordsFor<NounId>('goals', 'goals goal achievements achievement milestones'),
]);

/** `planets` and `moons` are the bodies noun with a kind already chosen. */
export const NOUN_IMPLIED_FLAG: Readonly<Record<string, FlagTest>> = {
  planets: { field: 'kind', value: 'planet' },
  planet: { field: 'kind', value: 'planet' },
  moons: { field: 'kind', value: 'moon' },
  moon: { field: 'kind', value: 'moon' },
};

export const VERB_WORDS: Readonly<Record<string, VerbId>> = Object.fromEntries([
  ...wordsFor<VerbId>('list', 'list ls show display print dump enumerate'),
  ...wordsFor<VerbId>('find', 'find search lookup locate'),
  ...wordsFor<VerbId>('count', 'count'),
  ...wordsFor<VerbId>('cat', 'cat get inspect info detail details describe view'),
  ...wordsFor<VerbId>('move', 'move tp teleport goto go jump'),
  ...wordsFor<VerbId>('create', 'new add spawn create make'),
  ...wordsFor<VerbId>('remove', 'rm remove delete del kill drop'),
  ...wordsFor<VerbId>('set', 'set'),
  ...wordsFor<VerbId>('skip', 'skip wait advance ff'),
  ...wordsFor<VerbId>('path', 'path route'),
  ...wordsFor<VerbId>('neighbors', 'neighbors neighbours neighbor neighbour adjacent adj'),
  ...wordsFor<VerbId>('check', 'check validate verify'),
  ...wordsFor<VerbId>('map', 'map chart'),
  ...wordsFor<VerbId>('reveal', 'reveal uncover unfog'),
  ...wordsFor<VerbId>('state', 'state peek'),
  ...wordsFor<VerbId>('diff', 'diff changes'),
  ...wordsFor<VerbId>('log', 'log logs'),
  ...wordsFor<VerbId>('audit', 'audit'),
  ...wordsFor<VerbId>('snapshot', 'snapshot snapshots snap'),
  ...wordsFor<VerbId>('report', 'report'),
  ...wordsFor<VerbId>('device', 'device viewport'),
  ...wordsFor<VerbId>('seed', 'seed'),
]);

/** The verbs that change the game: a typo in one of them is never run, only suggested. */
export const WRITE_VERBS: ReadonlySet<VerbId> = new Set([
  'create',
  'remove',
  'set',
  'skip',
  'reveal',
  'snapshot',
]);

/** Words that may come before an export stage: "to note", "new note", "save to clipboard". */
export const EXPORT_LEADS: ReadonlySet<string> = new Set(['to', 'new', 'save', 'into', 'as']);

export const STAGE_WORDS: Readonly<Record<string, StageId>> = Object.fromEntries([
  ...wordsFor<StageId>('head', 'head top first limit'),
  ...wordsFor<StageId>('tail', 'tail last bottom'),
  ...wordsFor<StageId>('sort', 'sort order orderby'),
  ...wordsFor<StageId>('reverse', 'reverse rev'),
  ...wordsFor<StageId>('count', 'count wc'),
  ...wordsFor<StageId>('fields', 'fields cols columns'),
  ...wordsFor<StageId>('grep', 'grep filter match'),
  ...wordsFor<StageId>('page', 'page pg'),
  ...wordsFor<StageId>('more', 'more next'),
  ...wordsFor<StageId>('prev', 'prev previous back'),
  ...wordsFor<StageId>('cat', 'cat expand full'),
  ...wordsFor<StageId>('note', 'note'),
  ...wordsFor<StageId>('copy', 'copy clip clipboard buffer pasteboard'),
  ...wordsFor<StageId>('move', 'move tp teleport goto go jump'),
  ...wordsFor<StageId>('dock', 'dock'),
  ...wordsFor<StageId>('rm', 'rm remove delete del kill drop'),
]);

/** Stage words that are also a noun or a verb: they open a stage only after the subject is named. */
export const SHARED_STAGE_WORDS: ReadonlySet<string> = new Set([
  'count',
  'cat',
  'note',
  'move',
  'tp',
  'teleport',
  'goto',
  'go',
  'jump',
  'rm',
  'remove',
  'delete',
  'del',
  'kill',
  'drop',
]);

export const HELP_WORDS: ReadonlySet<string> = new Set(['help', 'commands', 'usage', 'syntax']);

/** Words around a command that carry no meaning: "show me all the colonies". */
export const FILLER_WORDS: ReadonlySet<string> = new Set([
  'a',
  'all',
  'an',
  'any',
  'are',
  'every',
  'give',
  'has',
  'have',
  'having',
  'is',
  'me',
  'my',
  'please',
  'tell',
  'that',
  'the',
  'there',
  'what',
  'which',
  'whole',
  'by',
  'as',
]);

export const PLACE_MARKERS: ReadonlySet<string> = new Set([
  'in',
  'at',
  'on',
  'of',
  'near',
  'around',
  'inside',
]);
export const WITH_MARKERS: ReadonlySet<string> = new Set([
  'with',
  'holding',
  'containing',
  'contain',
  'carrying',
]);
export const NAME_MARKERS: ReadonlySet<string> = new Set(['named', 'called', 'matching', 'like']);

/** `from X` and `to X` test the `from` and `to` fields: where a lane, a contract or a flight starts and ends. */
export const ENDPOINT_MARKERS: Readonly<Record<string, 'from' | 'to'>> = {
  from: 'from',
  to: 'to',
  into: 'to',
  towards: 'to',
};

const yes = (field: string): FlagTest => ({ field, value: 'yes' });
const no = (field: string): FlagTest => ({ field, value: 'no' });

/** Filter words. A word with several tests uses the first one whose field the rows have. */
export const FLAG_WORDS: Readonly<Record<string, readonly FlagTest[]>> = {
  scanned: [yes('scanned')],
  unscanned: [no('scanned')],
  revealed: [yes('revealed'), yes('visible')],
  unrevealed: [no('revealed'), no('visible')],
  hidden: [no('revealed'), no('visible')],
  fogged: [no('revealed'), no('visible')],
  visible: [yes('visible'), yes('revealed')],
  invisible: [no('visible'), no('revealed')],
  visited: [yes('visited')],
  unvisited: [no('visited')],
  landed: [yes('landed')],
  frontier: [yes('frontier')],
  pirated: [yes('pirates')],
  charted: [yes('charted')],
  uncharted: [no('charted')],
  hacked: [yes('hacked')],
  unhacked: [no('hacked')],
  neutral: [no('hacked')],
  docked: [{ field: 'state', value: 'docked' }],
  flying: [{ field: 'state', value: 'flying' }],
  faulted: [{ field: 'status', value: 'faulted' }],
  building: [{ field: 'state', value: 'building' }],
  active: [
    { field: 'state', value: 'active' },
    { field: 'status', value: 'active' },
  ],
  listed: [{ field: 'status', value: 'listed' }],
  accepted: [{ field: 'status', value: 'active' }],
  discovered: [yes('discovered')],
  undiscovered: [no('discovered')],
  unlocked: [yes('unlocked')],
  locked: [no('unlocked')],
  passenger: [{ field: 'kind', value: 'passenger' }],
  supply: [{ field: 'kind', value: 'supply' }],
};

/** Short names for fields, so "dist" and "distance" both mean `ly`. */
export const FIELD_ALIASES: Readonly<Record<string, string>> = {
  dist: 'ly',
  distance: 'ly',
  length: 'ly',
  len: 'ly',
  reward: 'pay',
  bid: 'pay',
  payout: 'pay',
  credits: 'pay',
  money: 'balance',
  sys: 'system',
  planet: 'body',
  elem: 'element',
};

export const COMPARE_PATTERN = /^([a-z][a-z0-9_]*)(>=|<=|!=|=|>|<|~)(.+)$/;

export const PAGE_SIZE = 15;
