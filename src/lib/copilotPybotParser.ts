/**
 * AutoPylot (`autopylot` / `pybot` / `autobot`) lines for the Ship Co-Pilot:
 * - Charter launches: "survey 3 systems", "scan system", "scan planets", "route to Vega and scan"
 * - Standing orders: "keep 25 energy", "max hops 12", "scan systems on/off", "planets only",
 *   "stop on safe", "stop on unsafe", "d100 on/off"
 * - Lifecycle & inspection: status, memory dump, run/activate, script <name>, pause/hold,
 *   resume, abort/stop/deactivate, test (read-only trial), reset memory, list scripts, log.
 * A negation, suggestion, or condition is refused, never read as an order. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { normalizeCopilotInput } from './copilotNormalization';
import { questionText } from './copilotQuestionText';
import { resolvePybotOrderWords } from './copilotPybotRules';
import type { PybotCommand } from './copilotPybotTypes';
import type { Resolved } from './copilotResolution';
import { parseSpokenNumber } from './copilotSpokenNumbers';
import { tokenize } from './copilotTokenize';

/** "autopylot", "autobot", "pybot" (with optional space/hyphen) are one subject. */
const NAME = /\b(?:auto[\s-]?pylot|auto[\s-]?bot|py[\s-]?bot)\b/i;
const EVERY_NAME = new RegExp(NAME.source, 'gi');
const PREFIX = '(?:auto[\\s-]?pylot|auto[\\s-]?bot|py[\\s-]?bot)';

const UNSAFE_SPEECH_ACTS: ReadonlySet<string> = new Set([
  'NEGATED_COMMAND',
  'SUGGESTION',
  'CONDITIONAL',
]);

const PLAIN_ORDER_REPLY =
  'I only change AutoPylot on a plain order. Say it directly, like “autopylot pause” or “autopylot survey 3 systems”.';

const MISSING_SCRIPT_REPLY =
  'Which AutoPylot script should I load? Try “autopylot script AutoBot Survey Charter” or “autopylot scripts”.';

const GUIDANCE_REPLY =
  "I didn't catch that AutoPylot command. Try “autopylot survey 3 systems”, “autopylot scan system”, “autopylot scan planets”, “autopylot route to <system> and scan”, “autopylot keep 25 energy”, “autopylot status”, “autopylot run”, “autopylot script <name>”, “autopylot pause”, “autopylot resume”, “autopylot quit”, “autopylot help”, “autopylot edit”, “autopylot test”, or “autopylot scripts”.";

const POLITE_LEADS: ReadonlySet<string> = new Set([
  'tell',
  'ask',
  'let',
  'get',
  'order',
  'please',
  'can',
  'could',
  'would',
  'will',
  'should',
  'may',
]);

export function isPybotLine(text: string): boolean {
  return NAME.test(text);
}

function unifyName(text: string): string {
  return text.toLowerCase().replace(EVERY_NAME, 'autopylot');
}

function cleanText(text: string): string {
  return unifyName(text)
    .replace(/[?!.,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    const paired =
      (first === '"' && last === '"') ||
      (first === "'" && last === "'") ||
      (first === '“' && last === '”');
    if (paired) return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/** Spoken numbers become digits ("keep twenty five energy" reads as "keep 25 energy"). */
function foldNumbers(tokens: readonly string[]): string[] {
  const folded: string[] = [];
  for (let i = 0; i < tokens.length;) {
    const spoken = parseSpokenNumber(tokens, i);
    folded.push(spoken === undefined ? tokens[i] : String(spoken.value));
    i += spoken === undefined ? 1 : spoken.length;
  }
  return folded;
}

const STATUS_NOUN = '(?:status|state|progress|report|update|summary|info)';
const ASK_FOR = '(?:(?:check|show|report|tell me|give me) )?(?:the )?';
const PYBOT_STATES =
  '(?:running|on|active|working|paused|holding|idle|done|finished|complete|faulted|error|enabled|operating|stopped)';

const STATUS_PATTERNS: readonly RegExp[] = [
  /^autopylot$/,
  new RegExp(`^${ASK_FOR}autopylot ${STATUS_NOUN}$`),
  new RegExp(`^${ASK_FOR}${STATUS_NOUN} (?:of|for|on) autopylot$`),
  new RegExp(`^(?:is|are) autopylot ${PYBOT_STATES}$`),
  /^(?:what(?:'s| is)|how(?:'s| is)) autopylot(?: doing| up to| going)?$/,
  new RegExp(`^(?:what(?:'s| is)|how(?:'s| is)) (?:the )?autopylot ${STATUS_NOUN}$`),
  /^has autopylot (?:finished|completed|stopped|paused|started)$/,
];

function isStatusQuestion(clause: string): boolean {
  const text = unifyName(questionText(clause));
  return STATUS_PATTERNS.some((pattern) => pattern.test(text));
}

const DUMP_PHRASES: ReadonlySet<string> = new Set([
  'autopylot dump',
  'dump autopylot',
  'autopylot dump memory',
  'dump autopylot memory',
  'autopylot memory',
  'show autopylot memory',
  'autopylot show memory',
]);

const PAUSE_PHRASES: ReadonlySet<string> = new Set([
  'autopylot pause',
  'pause autopylot',
  'autopylot hold',
  'hold autopylot',
]);

const RESUME_PHRASES: ReadonlySet<string> = new Set([
  'autopylot resume',
  'resume autopylot',
  'autopylot continue',
  'continue autopylot',
  'autopylot unpause',
  'unpause autopylot',
]);

const DEACTIVATE_PHRASES: ReadonlySet<string> = new Set([
  'autopylot quit',
  'quit autopylot',
  'autopylot abort',
  'abort autopylot',
  'autopylot deactivate',
  'deactivate autopylot',
  'autopylot stop',
  'stop autopylot',
  'autopylot halt',
  'halt autopylot',
  'autopylot cancel',
  'cancel autopylot',
  'autopylot disable',
  'disable autopylot',
  'autopylot off',
  'turn off autopylot',
  'switch off autopylot',
  'autopylot shutdown',
  'autopylot shut down',
  'shut down autopylot',
]);

const TEST_PHRASES: ReadonlySet<string> = new Set([
  'autopylot test',
  'test autopylot',
  'autopylot trial',
  'autopylot dry run',
  'autopylot check',
  'check autopylot',
  'run autopylot test',
]);

const RESET_MEMORY_PHRASES: ReadonlySet<string> = new Set([
  'autopylot reset memory',
  'autopylot clear memory',
  'reset autopylot memory',
  'clear autopylot memory',
]);

const LIST_SCRIPTS_PHRASES: ReadonlySet<string> = new Set([
  'autopylot list scripts',
  'autopylot list',
  'autopylot scripts',
  'list autopylot scripts',
  'show autopylot scripts',
  'show autopylot script list',
]);

const HELP_PHRASES: ReadonlySet<string> = new Set([
  'autopylot help',
  'help autopylot',
  'autopylot guide',
  'how do i use autopylot',
  'how does autopylot work',
]);

const OPEN_PHRASES: ReadonlySet<string> = new Set([
  'autopylot edit',
  'edit autopylot',
  'open autopylot',
  'autopylot open',
  'open autopylot tab',
  'show autopylot tab',
]);

const LOG_PHRASES: ReadonlySet<string> = new Set([
  'autopylot log',
  'autopylot logs',
  'autopylot console',
  'show autopylot log',
  'show autopylot logs',
  'show autopylot console',
  'autopylot show log',
  'autopylot show console',
]);

interface ActivateMatch {
  readonly matched: boolean;
  readonly requiresName: boolean;
  readonly name: string;
}

/** Match `autopylot run [<name>]`, `autopylot script <name>`, `pybot activate [<name>]`, etc. */
function extractActivateName(clause: string): ActivateMatch {
  const trimmed = clause
    .trim()
    .replace(/[?!.,;]+$/g, '')
    .trim();

  const scriptOnly = new RegExp(`^${PREFIX}\\s+script(?:\\s+(.*))?$`, 'i').exec(trimmed);
  if (scriptOnly !== null) {
    return { matched: true, requiresName: true, name: stripOuterQuotes(scriptOnly.at(1) ?? '') };
  }

  const patterns: readonly RegExp[] = [
    new RegExp(`^${PREFIX}\\s+(?:activate|run|start|load)(?:\\s+script)?(?:\\s+(.*))?$`, 'i'),
    new RegExp(`^(?:activate|run|start|load)\\s+${PREFIX}(?:\\s+script)?(?:\\s+(.*))?$`, 'i'),
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(trimmed);
    if (match !== null) {
      return { matched: true, requiresName: false, name: stripOuterQuotes(match.at(1) ?? '') };
    }
  }
  return { matched: false, requiresName: false, name: '' };
}

function resolveSimpleCommand(normalized: string): PybotCommand | null {
  if (DUMP_PHRASES.has(normalized)) return { kind: 'pybot_dump' };
  if (PAUSE_PHRASES.has(normalized)) return { kind: 'pybot_pause' };
  if (RESUME_PHRASES.has(normalized)) return { kind: 'pybot_resume' };
  if (DEACTIVATE_PHRASES.has(normalized)) return { kind: 'pybot_deactivate' };
  if (TEST_PHRASES.has(normalized)) return { kind: 'pybot_test' };
  if (RESET_MEMORY_PHRASES.has(normalized)) return { kind: 'pybot_reset_memory' };
  if (LIST_SCRIPTS_PHRASES.has(normalized)) return { kind: 'pybot_list_scripts' };
  if (LOG_PHRASES.has(normalized)) return { kind: 'pybot_log' };
  if (HELP_PHRASES.has(normalized)) return { kind: 'pybot_help' };
  if (OPEN_PHRASES.has(normalized)) return { kind: 'pybot_open' };
  return null;
}

/** Extract normalized post-name words for charter & standing-order rules ("tell autobot to keep 25 energy"). */
function extractOrderWords(clause: string): string | null {
  const tokens = foldNumbers(tokenize(unifyName(clause)));
  const nameIdx = tokens.indexOf('autopylot');
  if (nameIdx < 0) return null;
  const before = tokens.slice(0, nameIdx);
  if (before.some((token) => !POLITE_LEADS.has(token))) return null;
  const after = tokens.slice(nameIdx + 1);
  const trimmed = after[0] === 'to' ? after.slice(1) : after;
  return trimmed.length > 0 ? trimmed.join(' ') : null;
}

/**
 * The AutoPylot / AutoBot order or question a clause holds, a refusal that says what to try instead,
 * or null when the clause does not mention AutoPylot / AutoBot / PyBot. A negation, suggestion or
 * condition is refused, never read as an order.
 */
export function resolvePybotLine(clause: string, state?: GameState): Resolved | null {
  if (!isPybotLine(clause)) return null;
  if (UNSAFE_SPEECH_ACTS.has(normalizeCopilotInput(clause).speechAct)) {
    return { error: PLAIN_ORDER_REPLY };
  }
  if (isStatusQuestion(clause)) return { command: { kind: 'pybot_status' }, note: null };

  const simple = resolveSimpleCommand(cleanText(clause));
  if (simple !== null) return { command: simple, note: null };

  const activate = extractActivateName(clause);
  if (activate.matched) {
    if (activate.name === '') {
      if (activate.requiresName) return { error: MISSING_SCRIPT_REPLY };
      return { command: { kind: 'pybot_activate' }, note: null };
    }
    return { command: { kind: 'pybot_activate', scriptName: activate.name }, note: null };
  }

  if (state !== undefined) {
    const orderWords = extractOrderWords(clause);
    if (orderWords !== null) {
      const matched = resolvePybotOrderWords(orderWords, state);
      if (matched !== null) return matched;
    }
  }

  return { error: GUIDANCE_REPLY };
}
