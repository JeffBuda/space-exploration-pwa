/**
 * AutoBot lines for the Ship Co-Pilot: "autobot survey 3 systems", "pause autobot", "is autobot
 * running?". The word "autobot" is unique to these lines, so this module claims every clause that
 * holds it before the verb scan runs, and no other sentence can be read differently because of it.
 * Orders are read from the words around the name (`copilotAutobotRules` has the phrases); a line
 * with the name that no rule reads is refused with the phrases that work. A negation, a
 * suggestion or a condition is never read as an order. This module only reads the line; the
 * planner decides what it does against the live state. Pure.
 */
import { DEFAULT_TARGET_SYSTEM_COUNT, isCharterOpen } from '@/engine/autobotCharter';
import type { GameState } from '@/engine/gameStateMachine.types';
import { resolveAutobotOrder } from './copilotAutobotRules';
import { normalizeCopilotInput } from './copilotNormalization';
import { questionText } from './copilotQuestionText';
import type { Resolved } from './copilotResolution';
import { parseSpokenNumber } from './copilotSpokenNumbers';
import { tokenize } from './copilotTokenize';
import type { AutobotCommand } from './copilotAutobotTypes';

/** "autobot", "auto bot" and "auto-bot" are one word. */
const NAME = /\bauto[\s-]?bot\b/i;
const EVERY_NAME = new RegExp(NAME.source, 'gi');

const UNSAFE_SPEECH_ACTS: ReadonlySet<string> = new Set([
  'NEGATED_COMMAND',
  'SUGGESTION',
  'CONDITIONAL',
]);

const PLAIN_ORDER_REPLY =
  'I only change AutoBot on a plain order. Say it directly, like “autobot pause”.';

const GUIDANCE_REPLY =
  "I didn't catch that AutoBot order. Try “autobot survey 3 systems”, “autobot scan system”, “autobot scan planets”, “autobot route to <system> and scan”, “autobot keep 25 energy”, “autobot pause”, “autobot resume”, “autobot stop” or “autobot status”.";

export function isAutobotLine(text: string): boolean {
  return NAME.test(text);
}

function unifyName(text: string): string {
  return text.toLowerCase().replace(EVERY_NAME, 'autobot');
}

const STATUS_NOUN = '(?:status|state|progress|report|update|summary|info)';
const ASK_FOR = '(?:(?:check|show|report|tell me|give me) )?(?:the )?';
const AUTOBOT_STATES =
  '(?:running|on|active|working|paused|holding|idle|done|finished|complete|busy|stuck|going|started|enabled|operating)';

const STATUS_PATTERNS: readonly RegExp[] = [
  /^autobot$/,
  new RegExp(`^${ASK_FOR}autobot ${STATUS_NOUN}$`),
  new RegExp(`^${ASK_FOR}${STATUS_NOUN} (?:of|for|on) autobot$`),
  new RegExp(`^(?:is|are) autobot ${AUTOBOT_STATES}$`),
  /^(?:what(?:'s| is)|how(?:'s| is)) autobot(?: doing| up to| going)?$/,
  new RegExp(`^(?:what(?:'s| is)|how(?:'s| is)) (?:the )?autobot ${STATUS_NOUN}$`),
  /^has autobot (?:finished|completed|stopped|paused|started)$/,
];

function isStatusQuestion(clause: string): boolean {
  const text = unifyName(questionText(clause));
  return STATUS_PATTERNS.some((pattern) => pattern.test(text));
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

type Control = 'pause' | 'hold' | 'resume' | 'stop';

/** The words that are a whole order to AutoBot: said after the name or before it ("pause autobot"). */
const CONTROL_PHRASES: ReadonlyMap<string, Control | 'start'> = new Map([
  ['pause', 'pause'],
  ['hold', 'hold'],
  ['resume', 'resume'],
  ['continue', 'resume'],
  ['unpause', 'resume'],
  ['stop', 'stop'],
  ['halt', 'stop'],
  ['abort', 'stop'],
  ['cancel', 'stop'],
  ['disable', 'stop'],
  ['off', 'stop'],
  ['turn off', 'stop'],
  ['switch off', 'stop'],
  ['shut down', 'stop'],
  ['start', 'start'],
  ['go', 'start'],
  ['on', 'start'],
  ['begin', 'start'],
  ['engage', 'start'],
  ['activate', 'start'],
  ['enable', 'start'],
  ['run', 'start'],
  ['launch', 'start'],
  ['turn on', 'start'],
  ['switch on', 'start'],
]);

/** Words before the name that only ask politely ("tell autobot to survey 3 systems", "can autobot pause?"). */
const POLITE_LEADS: ReadonlySet<string> = new Set([
  'tell',
  'ask',
  'let',
  'get',
  'order',
  'can',
  'could',
  'would',
  'will',
  'should',
  'may',
]);

/** Starting AutoBot with no objective resumes an open charter, or else surveys the default number of systems. */
function startCommand(state: GameState): AutobotCommand {
  return isCharterOpen(state.autobot)
    ? { kind: 'autobot_control', control: 'resume' }
    : {
        kind: 'autobot_launch',
        launch: { objective: 'SURVEY_SYSTEMS', targetSystemCount: DEFAULT_TARGET_SYSTEM_COUNT },
      };
}

function controlResolved(control: Control | 'start', state: GameState): Resolved {
  const command: AutobotCommand =
    control === 'start' ? startCommand(state) : { kind: 'autobot_control', control };
  return { command, note: null };
}

/** The order the words around the name make, or null when they make none. */
function resolveSpoken(words: readonly string[], state: GameState): Resolved | null {
  const at = words.indexOf('autobot');
  const before = words.slice(0, at).join(' ');
  const after = words.slice(at + 1).filter((word) => word !== 'now');
  const asked = before === '' || POLITE_LEADS.has(before);
  const rest = (asked && after[0] === 'to' ? after.slice(1) : after).join(' ');
  const lead = CONTROL_PHRASES.get(before);
  const own = CONTROL_PHRASES.get(rest);
  if (rest === '' && lead !== undefined) return controlResolved(lead, state);
  if (asked && own !== undefined) return controlResolved(own, state);
  if (before === 'send') return resolveAutobotOrder(`route ${rest}`, state);
  return asked || lead === 'start' ? resolveAutobotOrder(rest, state) : null;
}

/**
 * The AutoBot order or question a clause holds, a refusal that says what to try instead, or null
 * when the clause does not mention AutoBot. A negation, suggestion or condition is refused, never
 * read as an order.
 */
export function resolveAutobotLine(clause: string, state: GameState): Resolved | null {
  if (!isAutobotLine(clause)) return null;
  if (UNSAFE_SPEECH_ACTS.has(normalizeCopilotInput(clause).speechAct)) {
    return { error: PLAIN_ORDER_REPLY };
  }
  if (isStatusQuestion(clause)) return { command: { kind: 'autobot_status' }, note: null };
  const words = foldNumbers(tokenize(unifyName(clause).replace(/[?!.,;]+(?=\s|$)/g, ' ')));
  return resolveSpoken(words, state) ?? { error: GUIDANCE_REPLY };
}
