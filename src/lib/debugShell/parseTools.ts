/** Reading the playtest tools: state, diff, log, audit, snapshot, report, device and seed, and "new run seed". */
import { done, noteCorrection, type FirstSegment, type Reader } from './parseContext';
import { resolvePath } from './statePath';
import { wordsText, type Word } from './tokens';
import type { LogWhich, Parsed, WriteCommand } from './types';
import { MAX_DEBUG_SEED_LENGTH } from '@/engine/gameStateMachine.debugNewRun';
import { lookup } from '../records';

const fail = (error: string): Parsed<FirstSegment> => ({ ok: false, error });
const write = (cmd: WriteCommand): Parsed<FirstSegment> => done({ kind: 'write', write: cmd });

const parseState: Reader = (rest, ctx) => {
  const resolved = resolvePath(ctx.state, rest.map((word) => word.raw).join('.'));
  if (!resolved.ok) return resolved;
  resolved.value.notes.forEach(({ typed, meant }) => {
    noteCorrection(ctx, typed, meant);
  });
  return done({ kind: 'state', path: resolved.value.segments });
};

const LOGS: Readonly<Record<string, LogWhich>> = {
  all: 'all',
  voice: 'voice',
  speech: 'voice',
  ui: 'ui',
  starbot: 'starbot',
  chat: 'starbot',
  audit: 'starbot',
  other: 'other',
  actions: 'actions',
  action: 'actions',
  engine: 'actions',
};

const LOG_HELP =
  'Which log? Try "debug log", "debug log voice", "debug log ui", "debug log actions" or "debug audit".';

function logOf(words: readonly Word[], fallback: LogWhich): Parsed<FirstSegment> {
  const word = words.at(0);
  if (word === undefined) return done({ kind: 'log', which: fallback });
  const which = lookup(LOGS, word.low);
  return which === undefined
    ? fail(`“${word.raw}” is not a log. ${LOG_HELP}`)
    : done({ kind: 'log', which });
}

const parseLog: Reader = (rest) => logOf(rest, 'all');
const parseAudit: Reader = (rest) => logOf(rest, 'starbot');

const SNAPSHOT_HELP =
  'Say "debug snapshot" to list, or "debug snapshot save <name>", "debug snapshot load <name>", "debug snapshot rm <name>".';
const NAME_HELP =
  'A snapshot name is letters, digits, - or _ (up to 24), for example "before-spawn".';

const SNAPSHOT_OPS: Readonly<Record<string, 'save' | 'load' | 'rm'>> = {
  save: 'save',
  new: 'save',
  add: 'save',
  make: 'save',
  create: 'save',
  take: 'save',
  load: 'load',
  restore: 'load',
  open: 'load',
  revert: 'load',
  use: 'load',
  rm: 'rm',
  remove: 'rm',
  delete: 'rm',
  del: 'rm',
  drop: 'rm',
};

const LIST_WORDS: ReadonlySet<string> = new Set(['ls', 'list', 'show', 'all']);

const parseSnapshot: Reader = (rest) => {
  const first = rest.at(0);
  if (first === undefined || LIST_WORDS.has(first.low)) return done({ kind: 'snapshots' });
  const op = lookup(SNAPSHOT_OPS, first.low);
  if (op === undefined) return fail(`I do not know “${first.raw}”. ${SNAPSHOT_HELP}`);
  const name = rest
    .slice(1)
    .map((word) => word.low)
    .join('-');
  if (name === '') return fail(`Which snapshot? ${SNAPSHOT_HELP}`);
  return /^[a-z0-9][a-z0-9_-]{0,23}$/.test(name)
    ? write({ cmd: 'snapshot', op, name })
    : fail(`“${name}” is not a snapshot name. ${NAME_HELP}`);
};

const parseReport: Reader = () => done({ kind: 'report' });
const parseDevice: Reader = () => done({ kind: 'device' });
const parseDiff: Reader = () => done({ kind: 'diff' });

const parseSeed: Reader = (rest) => {
  const given = wordsText(rest);
  return given === ''
    ? done({ kind: 'seed' })
    : fail(
        `To start a run from that seed, say "debug new run seed ${given}". "debug seed" only shows the current one.`
      );
};

const SEED_NOISE: ReadonlySet<string> = new Set([
  'seed',
  'with',
  'on',
  'from',
  'using',
  'the',
  'a',
]);
const NEW_RUN_HELP =
  'Which seed? Try "debug new run seed bug-4711". See the current seed with "debug seed".';

/** "new run seed X": the words after `run`. The seed keeps its case. */
export function parseNewRun(rest: readonly Word[]): Parsed<FirstSegment> {
  const given = rest.filter((word) => !SEED_NOISE.has(word.low));
  if (given.length === 0) return fail(NEW_RUN_HELP);
  if (given.length > 1)
    return fail('A seed is one word, with no spaces. Try "debug new run seed bug-4711".');
  const { raw } = given[0];
  return raw.length > MAX_DEBUG_SEED_LENGTH
    ? fail(`A seed is at most ${String(MAX_DEBUG_SEED_LENGTH)} characters.`)
    : write({ cmd: 'newRun', seed: raw });
}

/** The readers of the playtest tools, keyed by verb id. */
export const TOOL_READERS: Readonly<Record<string, Reader>> = {
  state: parseState,
  diff: parseDiff,
  log: parseLog,
  audit: parseAudit,
  snapshot: parseSnapshot,
  report: parseReport,
  device: parseDevice,
  seed: parseSeed,
};
