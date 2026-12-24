import type { HackBotAccountId, HackBotFaultDump, HackBotRecord } from './hackBot.types';
import { defaultScriptOf } from './hackBotTemplates';

export type HackBotScriptCheck =
  { readonly ok: true } | { readonly ok: false; readonly reason: string };

export type HackBotArmResult =
  | { readonly ok: true; readonly bot: HackBotRecord }
  | { readonly ok: false; readonly reason: string };

/** The only commands a hacked script may call. `if` and `elif` are control flow, not commands. */
const ALLOWED_CALLS: ReadonlySet<string> = new Set(['buy', 'sell', 'warp_toward', 'if', 'elif']);
/** Commands whose last argument names the account that settles the trade. */
const SETTLEMENT_CALLS: ReadonlySet<string> = new Set(['buy', 'sell']);

const ON_TICK_DEF = /^\s*def\s+on_tick\s*\(/m;
const ANY_DEF_NAME = /\bdef\s+(\w+)/g;
const DEF_HEADER = /\bdef\s+\w+\s*\(/g;
const CALL = /([A-Za-z_]\w*)\s*\(/g;

/**
 * Maps a typed account to the closed set of settlement accounts. `NPC_DUMMY` (or the bot's own
 * dummy label) is the Hacked Bots' account; `PLAYER_PRIMARY` (or `PLAYER_ACCT`) is the player's.
 * Anything else is `null`, so an arbitrary string can never mint Credits.
 */
export function resolveSettlementAccount(
  account: string,
  dummyAccountLabel?: string
): HackBotAccountId | null {
  if (account === '') return null;
  if (account === 'NPC_DUMMY' || account === dummyAccountLabel) return 'NPC_DUMMY';
  if (account === 'PLAYER_PRIMARY' || account === 'PLAYER_ACCT') return 'PLAYER_PRIMARY';
  return null;
}

/** The settlement token a retargeted script pays to: the player's own account. */
export const PLAYER_SETTLEMENT_TOKEN = 'PLAYER_ACCT';

/**
 * Replaces every mention of the NPC's account (its dummy label or `NPC_DUMMY`) with the player's
 * account token. The result is still checked by `validateHackBotScript` before it can arm.
 */
export function retargetSettlementAccount(source: string, dummyAccountLabel: string): string {
  return ['NPC_DUMMY', dummyAccountLabel]
    .filter((npcAccount) => npcAccount !== '')
    .reduce((text, npcAccount) => text.split(npcAccount).join(PLAYER_SETTLEMENT_TOKEN), source);
}

/**
 * Checks a script before it may arm: it must be non-empty, define `on_tick`, call only allowed
 * commands, define no other function, and settle every buy and sell to a known account.
 */
export function validateHackBotScript(
  source: string,
  dummyAccountLabel?: string
): HackBotScriptCheck {
  if (source.trim() === '') return rejected('The script is empty.');
  if (!ON_TICK_DEF.test(source))
    return rejected('The script needs a `def on_tick(ctx, mem):` function.');

  const code = stripComments(source);
  const otherDef = [...code.matchAll(ANY_DEF_NAME)]
    .map((match) => match[1])
    .find((name) => name !== 'on_tick');
  if (otherDef !== undefined) return rejected(`Only on_tick may be defined, not ${otherDef}.`);

  const body = code.replace(DEF_HEADER, '');
  for (const match of body.matchAll(CALL)) {
    const verb = match[1];
    if (!ALLOWED_CALLS.has(verb)) return rejected(`Unknown command: ${verb}().`);
    if (SETTLEMENT_CALLS.has(verb)) {
      const openParen = match.index + match[0].length - 1;
      const problem = settlementProblem(body, openParen, verb, dummyAccountLabel);
      if (problem !== null) return rejected(problem);
    }
  }
  return { ok: true };
}

/** Arms `source` on the bot only when it validates. A rejected script leaves the bot untouched. */
export function armHackBotScript(bot: HackBotRecord, source: string): HackBotArmResult {
  const check = validateHackBotScript(source, bot.dummyAccountLabel);
  if (!check.ok) return check;
  return { ok: true, bot: withArmedScript(bot, source) };
}

/** The script a bot runs: the player's override, else its generated default. */
export function armedScriptOf(bot: HackBotRecord): string {
  return bot.armedScriptSource ?? defaultScriptOf(bot);
}

/** Stores `source` only when it differs from the generated default, so unarmed bots add nothing to the save. */
function withArmedScript(bot: HackBotRecord, source: string): HackBotRecord {
  return { ...bot, armedScriptSource: source === defaultScriptOf(bot) ? undefined : source };
}

/** Re-arms the bot's default script and clears its run state; `hijacked` is the caller's choice. */
export function commitRestoredDefault(bot: HackBotRecord, hijacked = false): HackBotRecord {
  return {
    ...withArmedScript(bot, defaultScriptOf(bot)),
    memory: {},
    lastFaultDump: undefined,
    status: 'ACTIVE',
    hijacked,
  };
}

/** Isolates a fault to this bot: it goes FAULT and keeps its node, while the raw dump is attached. */
export function applyHackBotFault(bot: HackBotRecord, dump: HackBotFaultDump): HackBotRecord {
  return { ...bot, status: 'FAULT', lastFaultDump: dump };
}

/**
 * The raw source text, with its Python API system ids, for inspection and export. It reads the bot
 * only, so no map-visibility state (revealed nodes, scanned systems, universe edges) can change.
 */
export function readHackBotSource(bot: HackBotRecord): string {
  return armedScriptOf(bot);
}

function rejected(reason: string): HackBotScriptCheck {
  return { ok: false, reason };
}

function stripComments(source: string): string {
  return source
    .split('\n')
    .map((line) => line.replace(/#.*$/, ''))
    .join('\n');
}

/** Why a buy or sell is not settled to a known account, or `null` when it is. */
function settlementProblem(
  code: string,
  openParen: number,
  verb: string,
  dummyAccountLabel: string | undefined
): string | null {
  const args = topLevelArguments(code, openParen);
  const account = settlementAccountToken(code, args[args.length - 1] ?? '');
  if (account === null) return `${verb}() needs a settlement account.`;
  if (resolveSettlementAccount(account, dummyAccountLabel) === null) {
    return `${verb}() settles to an unknown account.`;
  }
  return null;
}

/** The account text: a string literal, or a name whose last assignment is a string literal. */
function settlementAccountToken(code: string, token: string): string | null {
  const literal = quotedValue(token);
  if (literal !== null) return literal;
  if (!/^[A-Za-z_]\w*$/.test(token)) return null;
  const assignments = [...code.matchAll(new RegExp(`^\\s*${token}\\s*=\\s*(["'])(.*)\\1`, 'gm'))];
  const last = assignments.at(-1);
  return last === undefined ? null : last[2];
}

function quotedValue(token: string): string | null {
  const match = /^(["'])(.*)\1$/.exec(token);
  return match === null ? null : match[2];
}

interface ArgumentScan {
  readonly depth: number;
  readonly closed: boolean;
  readonly args: readonly string[];
  readonly current: string;
}

const EMPTY_ARGUMENT_SCAN: ArgumentScan = { depth: 0, closed: false, args: [], current: '' };

function scanArgumentChar(scan: ArgumentScan, ch: string): ArgumentScan {
  if (scan.closed) return scan;
  if (ch === ')' && scan.depth === 0) return { ...scan, closed: true };
  if (ch === ',' && scan.depth === 0) {
    return { ...scan, args: [...scan.args, scan.current.trim()], current: '' };
  }
  const opened = '([{'.includes(ch) ? 1 : 0;
  const closed = ')]}'.includes(ch) ? 1 : 0;
  return { ...scan, depth: scan.depth + opened - closed, current: scan.current + ch };
}

/** Splits a call's arguments at its top-level commas, so nested calls stay in one argument. */
function topLevelArguments(code: string, openParen: number): string[] {
  const scan = Array.from(code.slice(openParen + 1)).reduce(scanArgumentChar, EMPTY_ARGUMENT_SCAN);
  return [...scan.args, scan.current.trim()];
}
