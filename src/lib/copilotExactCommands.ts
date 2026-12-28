/**
 * Whole-line commands for the Ship Co-Pilot: short, common words ("time", "route", "clear",
 * "ls cargo") that are a command only when they are the entire line. They never reach the verb
 * list or the intent classifier, so a word such as "time" or "route" cannot change how any other
 * sentence is read ("advance time", "route to Kepler" and "is there a route?" stay as they were).
 *
 * Each entry gives its phrases as typed. A phrase is compared after lower-casing and dropping
 * apostrophes, punctuation and the words in `DROPPED_WORDS`, so "What's the time?" and "whats
 * time" are the same phrase.
 *
 * An entry either names a new command (`command`) or rewrites the line to the phrase that an
 * existing command already answers to (`rewrite`), so "list cargo" is exactly "cargo".
 */
import type { IntentDefinition, SemanticIntentId } from './copilotIntentCatalogContracts';
import type { CopilotCommand } from './copilotTypes';
import { COLONY_EXACT_COMMANDS } from './copilotColonyExactCommands';
import { BANKRUPTCY_QUESTIONS, TIME_EXACT_REWRITES } from './copilotTimeExactCommands';
import { HACK_EXACT_COMMANDS } from './copilotHackExactCommands';

/** Words that never change which command a whole line names. */
const DROPPED_WORDS: ReadonlySet<string> = new Set([
  'the',
  'my',
  'our',
  'a',
  'an',
  'please',
  'pls',
]);

/** A command that only a whole-line phrase reaches. It is also an `exactOnly` catalog intent. */
export interface ExactCommand {
  readonly inputs: readonly string[];
  readonly id: SemanticIntentId;
  readonly command: CopilotCommand;
  /** False when the command changes something, so a question or a negation must never run it. */
  readonly readOnly: boolean;
}

/** A phrase that stands for another line, which the normal pipeline then reads. */
export interface ExactRewrite {
  readonly inputs: readonly string[];
  readonly id: string;
  readonly rewrite: string;
}

export type ExactMatch =
  | { readonly kind: 'command'; readonly command: CopilotCommand }
  | { readonly kind: 'rewrite'; readonly text: string };

/** What `list` can name, in the order the bare `list` reply shows them. */
export const LIST_TOPICS: readonly string[] = [
  'commands',
  'route',
  'systems',
  'moons',
  'cargo',
  'contracts',
  'energy',
  'credits',
  'expenses',
  'income',
  'finances',
  'goals',
  'loans',
  'codex',
  'colonies',
  'mine',
  'probes',
];

const CORE_EXACT_COMMANDS: readonly ExactCommand[] = [
  {
    id: 'clear_chat',
    command: { kind: 'clear_chat' },
    readOnly: false,
    inputs: ['clear', 'clear chat', 'clear screen', 'clear history', 'cls'],
  },
  {
    id: 'check_time',
    command: { kind: 'time' },
    readOnly: true,
    inputs: [
      'time',
      'time now',
      'clock',
      'current time',
      'what time is it',
      "what's the time",
      'what is the time',
    ],
  },
  {
    id: 'check_date',
    command: { kind: 'date' },
    readOnly: true,
    inputs: [
      'date',
      'today',
      'current date',
      "today's date",
      "what's the date",
      'what is the date',
      'what day is it',
    ],
  },
  {
    id: 'chart_nearby',
    command: { kind: 'chart' },
    readOnly: true,
    inputs: ['chart', 'list chart', 'ls chart', 'nearby', 'nearby systems', 'list nearby'],
  },
  {
    id: 'list_systems',
    command: { kind: 'systems' },
    readOnly: true,
    inputs: ['systems', 'list systems', 'ls systems', 'known systems', 'all systems'],
  },
  {
    id: 'list_route',
    command: { kind: 'route_list' },
    readOnly: true,
    inputs: ['route', 'routes', 'list route', 'ls route', 'show route', 'current route'],
  },
  {
    id: 'open_nav',
    command: { kind: 'nav' },
    readOnly: true,
    inputs: [
      'nav',
      'navigation',
      'open nav',
      'open navigation',
      'open nav panel',
      'nav panel',
      'star map',
      'open map',
      'open star map',
      'show map',
      'map',
      'plan route',
      'plan a new route',
      'plan a course',
      "let's plan a new route",
      "let's plan a course",
      'chart a course',
    ],
  },
  {
    id: 'list_next_hops',
    command: { kind: 'next_hops' },
    readOnly: true,
    inputs: ['next', 'next hop', 'next hops', 'next stops', 'list next', 'ls next'],
  },
  {
    id: 'list_lanes',
    command: { kind: 'lanes' },
    readOnly: true,
    inputs: ['lanes', 'list lanes', 'ls lanes', 'hyperlanes', 'list hyperlanes', 'show lanes'],
  },
  {
    id: 'new_course',
    command: { kind: 'new_course' },
    readOnly: false,
    inputs: [
      'new course',
      'new route',
      'start a new course',
      'start a new route',
      "let's start a new course",
      "let's start a new route",
      'plot a new course',
      'plot a new route',
      'begin a new course',
    ],
  },
  {
    id: 'check_credits',
    command: { kind: 'credits' },
    readOnly: true,
    inputs: ['credits', 'balance', 'how many credits', 'how many credits do i have'],
  },
  {
    id: 'list_credits_log',
    command: { kind: 'credits_log' },
    readOnly: true,
    inputs: ['list credits', 'ls credits', 'recent credits', 'show credits'],
  },
  {
    id: 'list_energy_log',
    command: { kind: 'energy_log' },
    readOnly: true,
    inputs: ['list energy', 'ls energy', 'recent energy'],
  },
  {
    // Bare "leave" steps one level back, whatever that is here; the planner decides.
    id: 'leave_here',
    command: { kind: 'leave' },
    readOnly: false,
    inputs: ['leave', 'leave here'],
  },
  {
    id: 'list_expenses',
    command: { kind: 'expenses' },
    readOnly: true,
    inputs: ['expenses', 'ls expenses', 'list expenses', 'show expenses', 'recent expenses'],
  },
  {
    id: 'list_income',
    command: { kind: 'income' },
    readOnly: true,
    inputs: ['income', 'ls income', 'list income', 'show income', 'recent income'],
  },
  {
    id: 'check_finances',
    command: { kind: 'finances' },
    readOnly: true,
    inputs: [
      'finances',
      'financials',
      'maintenance',
      'runway',
      'show finances',
      'ls finances',
      'list finances',
      'show maintenance',
      'list maintenance',
      'ls maintenance',
      ...BANKRUPTCY_QUESTIONS,
    ],
  },
  {
    id: 'list_loans',
    command: { kind: 'loans' },
    readOnly: true,
    inputs: [
      'loans',
      'debt',
      'bank',
      'loan status',
      'interest',
      'ls loans',
      'list loans',
      'show loans',
      'loan offers',
    ],
  },
  {
    id: 'list_moons',
    command: { kind: 'local_moons' },
    readOnly: true,
    inputs: ['moons', 'list moons', 'ls moons'],
  },
  {
    id: 'list_menu',
    command: { kind: 'list_menu' },
    readOnly: true,
    inputs: ['list', 'ls'],
  },
  {
    id: 'check_exits',
    command: { kind: 'exits' },
    readOnly: true,
    inputs: ['exits', 'where can i go', 'what are my options', 'options'],
  },
  {
    id: 'continue_endless',
    command: { kind: 'continue_endless' },
    readOnly: false,
    inputs: ['continue endless', 'keep playing', 'continue in endless mode', 'endless mode'],
  },
  {
    id: 'new_run',
    command: { kind: 'new_run' },
    readOnly: false,
    inputs: ['new run', 'start over', 'restart run'],
  },
  {
    // Bare "bank" is the loan report (`list_loans`); opening the screen needs a verb.
    id: 'open_bank',
    command: { kind: 'bank_open' },
    readOnly: false,
    inputs: ['open bank', 'enter bank', 'go to bank', 'visit bank'],
  },
  {
    id: 'leave_bank',
    command: { kind: 'bank_leave' },
    readOnly: false,
    inputs: ['leave bank', 'exit bank', 'close bank'],
  },
  {
    id: 'play_cargo_snag',
    command: { kind: 'play_cargo_snag' },
    readOnly: false,
    inputs: ['play cargo snag', 'cargo snag'],
  },
  {
    // The player's own acknowledgement of a held minigame result (their OK press, in words).
    // Bare "ok"/"acknowledge" stay with the pirate-loss "continue" command, so they are not here.
    id: 'acknowledge_result',
    command: { kind: 'acknowledge_result' },
    readOnly: false,
    inputs: ['acknowledge result', 'apply result', 'accept result'],
  },
];

/** Whole-line commands: the core table plus the mining colony orders. */
export const EXACT_COMMANDS: readonly ExactCommand[] = [
  ...CORE_EXACT_COMMANDS,
  ...COLONY_EXACT_COMMANDS,
  ...HACK_EXACT_COMMANDS,
];

export const EXACT_REWRITES: readonly ExactRewrite[] = [
  {
    id: 'list_commands',
    rewrite: 'help',
    inputs: ['command list', 'commands list', 'list commands', 'ls commands'],
  },
  {
    id: 'help_aliases',
    rewrite: 'help',
    inputs: ['what can i say', 'show examples', 'how do i use starbot'],
  },
  {
    id: 'list_cargo',
    rewrite: 'cargo',
    inputs: ['list cargo', 'ls cargo', 'list card', 'ls card'],
  },
  { id: 'list_goals', rewrite: 'goals', inputs: ['list goals', 'ls goals'] },
  { id: 'list_codex', rewrite: 'codex', inputs: ['list codex', 'ls codex'] },
  {
    id: 'list_probes',
    rewrite: 'probes',
    inputs: ['list probes', 'list probe', 'ls probes', 'ls probe'],
  },
  { id: 'list_mine', rewrite: 'what can i mine here', inputs: ['list mine', 'ls mine'] },
  {
    id: 'list_bodies',
    rewrite: 'list planets',
    inputs: ['list bodies', 'ls bodies', 'ls planets'],
  },
  { id: 'list_contracts', rewrite: 'list contracts', inputs: ['list contracts', 'ls contracts'] },
  ...TIME_EXACT_REWRITES,
];

/** A phrase in its comparable form: lower case, no apostrophes or punctuation, no dropped words. */
export function exactKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '' && !DROPPED_WORDS.has(word))
    .join(' ');
}

function indexInputs<T extends { readonly inputs: readonly string[] }>(
  entries: readonly T[],
  match: (entry: T) => ExactMatch
): ReadonlyMap<string, ExactMatch> {
  return new Map(
    entries.flatMap((entry) =>
      entry.inputs.map((input): [string, ExactMatch] => [exactKey(input), match(entry)])
    )
  );
}

const MATCHES: ReadonlyMap<string, ExactMatch> = new Map([
  ...indexInputs(EXACT_COMMANDS, (entry) => ({ kind: 'command', command: entry.command })),
  ...indexInputs(EXACT_REWRITES, (entry) => ({ kind: 'rewrite', text: entry.rewrite })),
]);

/** The command or rewrite a whole clause names, or `null` when it is anything else. */
export function matchExactCommand(clause: string): ExactMatch | null {
  return MATCHES.get(exactKey(clause)) ?? null;
}

/** The catalog intents of the whole-line commands. `exactOnly` keeps them out of the classifier. */
export const EXACT_INTENTS: readonly IntentDefinition[] = EXACT_COMMANDS.map((entry) => ({
  id: entry.id,
  examples: entry.inputs,
  aliases: [],
  readOnly: entry.readOnly,
  commandKind: entry.command.kind,
  exactOnly: true,
}));
