/**
 * PyBot lines for the Ship Co-Pilot: "pybot status", "pybot activate Starter Miner",
 * "pybot deactivate", "pybot test", "pybot reset memory", "pybot list scripts", and "pybot log".
 * The word "pybot" is unique to these lines, so this module claims every clause that holds it
 * before the verb scan runs, and no other sentence can be read differently because of it.
 * A negation, a suggestion or a condition is refused, never read as an order.
 * Pure: no browser globals, no effects, no mutations.
 */
import { normalizeCopilotInput } from './copilotNormalization';
import { questionText } from './copilotQuestionText';
import type { Resolved } from './copilotResolution';
import type { PybotCommand } from './copilotPybotTypes';

/** "pybot", "py bot" and "py-bot" are one word. */
const NAME = /\bpy[\s-]?bot\b/i;
const EVERY_NAME = new RegExp(NAME.source, 'gi');

const UNSAFE_SPEECH_ACTS: ReadonlySet<string> = new Set([
  'NEGATED_COMMAND',
  'SUGGESTION',
  'CONDITIONAL',
]);

const PLAIN_ORDER_REPLY =
  'I only change PyBot on a plain order. Say it directly, like “pybot deactivate”.';

const MISSING_SCRIPT_REPLY =
  'Which PyBot script should I activate? Try “pybot activate Starter Miner” or “pybot list scripts”.';

const GUIDANCE_REPLY =
  "I didn't catch that PyBot command. Try “pybot status”, “pybot activate <name>”, “pybot deactivate”, “pybot test”, “pybot reset memory”, “pybot list scripts” or “pybot log”.";

export function isPybotLine(text: string): boolean {
  return NAME.test(text);
}

function unifyName(text: string): string {
  return text.toLowerCase().replace(EVERY_NAME, 'pybot');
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

const STATUS_NOUN = '(?:status|state|report|update|summary|info)';
const ASK_FOR = '(?:(?:check|show|report|tell me|give me) )?(?:the )?';
const PYBOT_STATES = '(?:running|on|active|paused|idle|faulted|error|enabled|operating|stopped)';

const STATUS_PATTERNS: readonly RegExp[] = [
  /^pybot$/,
  new RegExp(`^${ASK_FOR}pybot ${STATUS_NOUN}$`),
  new RegExp(`^${ASK_FOR}${STATUS_NOUN} (?:of|for|on) pybot$`),
  new RegExp(`^(?:is|are) pybot ${PYBOT_STATES}$`),
  /^(?:what(?:'s| is)|how(?:'s| is)) pybot(?: doing| going)?$/,
  new RegExp(`^(?:what(?:'s| is)|how(?:'s| is)) (?:the )?pybot ${STATUS_NOUN}$`),
];

function isStatusQuestion(clause: string): boolean {
  const text = unifyName(questionText(clause));
  return STATUS_PATTERNS.some((pattern) => pattern.test(text));
}

const DEACTIVATE_PHRASES: ReadonlySet<string> = new Set([
  'pybot deactivate',
  'deactivate pybot',
  'pybot stop',
  'stop pybot',
  'pybot disable',
  'disable pybot',
  'pybot off',
  'turn off pybot',
  'pybot shutdown',
  'pybot shut down',
]);

const TEST_PHRASES: ReadonlySet<string> = new Set([
  'pybot test',
  'test pybot',
  'pybot trial',
  'pybot dry run',
  'pybot check',
  'check pybot',
  'run pybot test',
]);

const RESET_MEMORY_PHRASES: ReadonlySet<string> = new Set([
  'pybot reset memory',
  'pybot clear memory',
  'reset pybot memory',
  'clear pybot memory',
]);

const LIST_SCRIPTS_PHRASES: ReadonlySet<string> = new Set([
  'pybot list scripts',
  'pybot list',
  'pybot scripts',
  'list pybot scripts',
  'show pybot scripts',
  'show pybot script list',
]);

const LOG_PHRASES: ReadonlySet<string> = new Set([
  'pybot log',
  'pybot logs',
  'pybot console',
  'show pybot log',
  'show pybot logs',
  'show pybot console',
  'pybot show log',
  'pybot show console',
]);

/** Match `pybot activate <name>` (preserving the original name casing for lookup/display). */
function extractActivateName(clause: string): { readonly matched: boolean; readonly name: string } {
  const trimmed = clause
    .trim()
    .replace(/[?!.,;]+$/g, '')
    .trim();
  const patterns: readonly RegExp[] = [
    /^py[\s-]?bot\s+(?:activate|run|start|load)(?:\s+script)?(?:\s+(.*))?$/i,
    /^(?:activate|run|start|load)\s+py[\s-]?bot(?:\s+script)?(?:\s+(.*))?$/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(trimmed);
    if (match !== null) {
      return { matched: true, name: stripOuterQuotes(match.at(1) ?? '') };
    }
  }
  return { matched: false, name: '' };
}

function resolveSimpleCommand(normalized: string): PybotCommand | null {
  if (DEACTIVATE_PHRASES.has(normalized)) return { kind: 'pybot_deactivate' };
  if (TEST_PHRASES.has(normalized)) return { kind: 'pybot_test' };
  if (RESET_MEMORY_PHRASES.has(normalized)) return { kind: 'pybot_reset_memory' };
  if (LIST_SCRIPTS_PHRASES.has(normalized)) return { kind: 'pybot_list_scripts' };
  if (LOG_PHRASES.has(normalized)) return { kind: 'pybot_log' };
  return null;
}

/**
 * The PyBot order or question a clause holds, a refusal that says what to try instead, or null
 * when the clause does not mention PyBot. A negation, suggestion or condition is refused, never
 * read as an order.
 */
export function resolvePybotLine(clause: string): Resolved | null {
  if (!isPybotLine(clause)) return null;
  if (UNSAFE_SPEECH_ACTS.has(normalizeCopilotInput(clause).speechAct)) {
    return { error: PLAIN_ORDER_REPLY };
  }
  if (isStatusQuestion(clause)) return { command: { kind: 'pybot_status' }, note: null };

  const simple = resolveSimpleCommand(cleanText(clause));
  if (simple !== null) return { command: simple, note: null };

  const activate = extractActivateName(clause);
  if (activate.matched) {
    if (activate.name === '') return { error: MISSING_SCRIPT_REPLY };
    return { command: { kind: 'pybot_activate', scriptName: activate.name }, note: null };
  }

  return { error: GUIDANCE_REPLY };
}
