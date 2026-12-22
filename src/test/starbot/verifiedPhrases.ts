/**
 * Verified variant phrases: the misspellings, dictated forms, spoken numbers, polite frames,
 * questions and refusals StarBot verifiably handles — beyond the canonical phrases in
 * `commandReference.ts` (rendered as `docs/starbot/COMMANDS.md`). Every entry here is run
 * through the real parser and, where it matters, the chat session by `verifiedPhrases.test.ts`,
 * and the same data renders `docs/starbot/VERIFIED_PHRASES.md`, so the list cannot drift.
 *
 * Rows are pipe-separated (see `referenceParse.ts` for the pattern): category | phrase |
 * scenario | command (JSON, empty = no command) | policy | rejectionIncludes | after |
 * sessionOutcome | replyIncludes | note. Drop or fix a row when behavior changes — never
 * weaken an expectation to match a regression.
 */
import type { ReferenceScenario } from '@/starbot/reference/referenceTypes';

export type VerifiedCategory =
  | 'Mistyped verbs'
  | 'Mistyped names and shorthand'
  | 'Dictation and spoken numbers'
  | 'Polite frames, case and noise'
  | 'Questions and advice'
  | 'Refusals and clarifications'
  | 'Confirmation answers';

export interface VerifiedPhrase {
  readonly phrase: string;
  readonly category: VerifiedCategory;
  /** Why this phrasing is interesting: the edge case it pins down. */
  readonly note: string;
  /** The situation the phrase is tried in. Defaults to `base`. */
  readonly scenario?: ReferenceScenario;
  /** The command the phrase must parse to (partial match), or `null` for no command. */
  readonly command: Readonly<Record<string, unknown>> | null;
  /** The action policy the proposal must carry, when it matters. */
  readonly policy?: 'read-only' | 'execute-without-confirmation' | 'requires-confirmation';
  /** Substring the refusal/clarification reply must contain (for `command: null` entries). */
  readonly rejectionIncludes?: string;
  /** A line sent first, so the phrase answers a pending proposal. Session-tested. */
  readonly after?: string;
  /** What the session must do with the phrase after `after`: run, drop, or keep waiting. */
  readonly sessionOutcome?: 'confirmed' | 'cancelled' | 'pending';
  /** Substring the copilot reply (after any `after` line) must contain. */
  readonly replyIncludes?: string;
}

export const VERIFIED_CATEGORIES: readonly VerifiedCategory[] = [
  'Mistyped verbs',
  'Mistyped names and shorthand',
  'Dictation and spoken numbers',
  'Polite frames, case and noise',
  'Questions and advice',
  'Refusals and clarifications',
  'Confirmation answers',
];

const SCENARIOS: readonly ReferenceScenario[] = [
  'base',
  'routed',
  'orbiting',
  'landed',
  'market',
  'port',
  'install',
  'pirate',
  'board',
  'delivery',
  'drained',
  'unscanned',
  'landing',
  'held_result',
  'flying',
  'hawking',
];

const POLICIES: readonly NonNullable<VerifiedPhrase['policy']>[] = [
  'read-only',
  'execute-without-confirmation',
  'requires-confirmation',
];

function oneOf<T extends string>(value: string, allowed: readonly T[], field: string): T {
  const found = allowed.find((candidate) => candidate === value);
  if (found === undefined) throw new Error(`verifiedPhrases: unknown ${field} "${value}"`);
  return found;
}

/** A phrase field may be quoted so punctuation-heavy surfaces stay intact in the table. */
function unquote(field: string): string {
  return field.startsWith('"') && field.endsWith('"') ? field.slice(1, -1) : field;
}

function commandOf(text: string): Readonly<Record<string, unknown>> | null {
  if (text === '') return null;
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`verifiedPhrases: command must be a JSON object, got: ${text}`);
  }
  return Object.fromEntries(Object.entries(parsed));
}

function parseRow(line: string): VerifiedPhrase {
  const fields = line.split('|').map((field) => field.trim());
  if (fields.length !== 10) {
    throw new Error(`verifiedPhrases: expected 10 columns, found ${fields.length} in: ${line}`);
  }
  const [category, rawPhrase, scenario, command, policy, rejection, after, outcome, reply, note] =
    fields;
  return {
    category: oneOf(category, VERIFIED_CATEGORIES, 'category'),
    phrase: unquote(rawPhrase),
    note,
    ...(scenario === '' ? {} : { scenario: oneOf(scenario, SCENARIOS, 'scenario') }),
    command: commandOf(command),
    ...(policy === '' ? {} : { policy: oneOf(policy, POLICIES, 'policy') }),
    ...(rejection === '' ? {} : { rejectionIncludes: rejection }),
    ...(after === '' ? {} : { after }),
    ...(outcome === ''
      ? {}
      : {
          sessionOutcome: oneOf(
            outcome,
            ['confirmed', 'cancelled', 'pending'] as const,
            'sessionOutcome'
          ),
        }),
    ...(reply === '' ? {} : { replyIncludes: reply }),
  };
}

/** category | phrase | scenario | command JSON (empty = none) | policy | rejectionIncludes | after | sessionOutcome | replyIncludes | note */
const TABLE = `
Mistyped verbs | stauts | | {"kind":"status"} | read-only | | | | | Transposed letters in status.
Mistyped verbs | crago | | {"kind":"cargo"} | read-only | | | | | Transposition in cargo.
Mistyped verbs | cargoo | | {"kind":"cargo"} | | | | | | Doubled letter in cargo.
Mistyped verbs | enrgy | | {"kind":"energy"} | | | | | | Dropped vowel in energy.
Mistyped verbs | prbes | | {"kind":"probes"} | | | | | | Dropped vowel in probes.
Mistyped verbs | helpp | | {"kind":"help"} | | | | | | Doubled letter in help.
Mistyped verbs | cdex | | {"kind":"codex"} | | | | | | Dropped vowel in codex.
Mistyped verbs | gaols | | {"kind":"goals"} | | | | | | Transposition in goals.
Mistyped verbs | landd | orbiting | {"kind":"land"} | requires-confirmation | | | | | Doubled letter in land; a mutating typo read asks first.
Mistyped verbs | descnd | orbiting | {"kind":"land"} | | | | | | Dropped vowel in descend (land alias).
Mistyped verbs | orbti earth | | {"kind":"orbit","bodyId":"sol-earth"} | requires-confirmation | | | | | Transposition in orbit, target intact.
Mistyped verbs | orbt earth | | {"kind":"orbit","bodyId":"sol-earth"} | | | | | | Dropped vowel in orbit.
Mistyped verbs | scna the system | unscanned | {"kind":"scan"} | | | | | | Transposition in scan.
Mistyped verbs | scann | unscanned | {"kind":"scan"} | | | | | | Doubled letter in scan.
Mistyped verbs | dcok | | {"kind":"port"} | | | | | | Transposition in dock.
Mistyped verbs | dockk | | {"kind":"port"} | | | | | | Doubled letter in dock.
Mistyped verbs | undoo | routed | {"kind":"undo"} | | | | | | Doubled letter in undo.
Mistyped verbs | warpp | routed | {"kind":"warp"} | requires-confirmation | | | | | Doubled letter in warp; still asks before warping.
Mistyped verbs | wairp | routed | {"kind":"warp"} | | | | | | Inserted letter in warp.
Mistyped verbs | abrot | landing | {"kind":"abort"} | | | | | | Transposition in abort.
Mistyped verbs | mien iron | landed | {"kind":"mine","symbol":"Fe"} | requires-confirmation | | | | | Transposition in mine; a direct change read through a typo asks first.
Mistyped verbs | minning iron | landed | {"kind":"mine","symbol":"Fe"} | | | | | | Doubled letter in mining (mine alias).
Mistyped verbs | extrat iron | landed | {"kind":"mine","symbol":"Fe"} | | | | | | Dropped letter in extract (mine alias).
Mistyped verbs | selll 2 iron | market | {"kind":"sell","symbol":"Fe","quantity":2} | | | | | | Doubled letter in sell, quantity intact.
Mistyped verbs | mrket | | {"kind":"market"} | | | | | | Dropped vowel in market.
Mistyped verbs | exprot | | {"kind":"export"} | | | | | | Transposition in export.
Mistyped verbs | tkae me to tesla | | {"kind":"select","systemId":"tesla"} | | | | | | Transposition inside the multi-word phrase "take me to".
Mistyped verbs | taek off | landed | {"kind":"takeoff"} | | | | | | Transposition inside "take off".
Mistyped verbs | claer route | routed | {"kind":"clear_route"} | | | | | | Transposition in clear, inside "clear route".
Mistyped verbs | selct kepler-186 | | {"kind":"select","systemId":"kepler-186"} | | | | | | Dropped vowel in select.
Mistyped verbs | sleect tesla | | {"kind":"select","systemId":"tesla"} | | | | | | Transposition in select.
Mistyped names and shorthand | select keplr-186 | | {"kind":"select","systemId":"kepler-186"} | | | | | | Dropped vowel in a revealed system name.
Mistyped names and shorthand | select kep | | {"kind":"select","systemId":"kepler-186"} | | | | | | Unique three-letter prefix of a revealed system.
Mistyped names and shorthand | select kepler 186 | | {"kind":"select","systemId":"kepler-186"} | | | | | | Space in place of the hyphen.
Mistyped names and shorthand | select KEPLER186 | | {"kind":"select","systemId":"kepler-186"} | | | | | | Uppercase with the hyphen dropped.
Mistyped names and shorthand | select tesl | | {"kind":"select","systemId":"tesla"} | | | | | | Unique prefix of Tesla.
Mistyped names and shorthand | go to Kepleer-186 | | {"kind":"select","systemId":"kepler-186"} | | | | | | Doubled letter in a system name.
Mistyped names and shorthand | take me to tessla | | {"kind":"select","systemId":"tesla"} | | | | | | Doubled letter in Tesla.
Mistyped names and shorthand | tell me about tesal | | {"kind":"info","systemId":"tesla"} | | | | | | Transposed letters in the inspected system.
Mistyped names and shorthand | mine iorn | landed | {"kind":"mine","symbol":"Fe"} | | | | | | Transposition in the element name.
Mistyped names and shorthand | mine caron | landed | {"kind":"mine","symbol":"C"} | | | | | | Dropped letter in carbon.
Mistyped names and shorthand | mine nitrgen | landed | {"kind":"mine","symbol":"N"} | | | | | | Dropped vowel in nitrogen.
Mistyped names and shorthand | mine FE | landed | {"kind":"mine","symbol":"Fe"} | | | | | | Element symbol in uppercase (lowercase reads the same).
Mistyped names and shorthand | buy 2 irno | market | {"kind":"buy","symbol":"Fe","quantity":2} | | | | | | Transposition in the traded element.
Mistyped names and shorthand | orbit Eath | | {"kind":"orbit","bodyId":"sol-earth"} | | | | | | Dropped letter in Earth.
Mistyped names and shorthand | orbit Lunaa | | {"kind":"orbit","bodyId":"sol-luna"} | | | | | | Doubled letter in Luna.
Mistyped names and shorthand | orbit lun | | {"kind":"orbit","bodyId":"sol-luna"} | | | | | | Unique prefix of Luna.
Dictation and spoken numbers | orbit, Hawking C – one | hawking | {"kind":"orbit","bodyId":"hawking:p1:m0"} | | | | | | iOS dictation: comma after the verb, en-dash, spoken "one" reassembles Hawking c-1.
Dictation and spoken numbers | orbit hawking c 1 | hawking | {"kind":"orbit","bodyId":"hawking:p1:m0"} | | | | | | Digit designator split into separate tokens.
Dictation and spoken numbers | orbit, Earth | | {"kind":"orbit","bodyId":"sol-earth"} | | | | | | Comma between verb and target is a delimiter, not a clause break.
Dictation and spoken numbers | mine, iron | landed | {"kind":"mine","symbol":"Fe"} | | | | | | Comma after the mine verb.
Dictation and spoken numbers | buy one iron | market | {"kind":"buy","symbol":"Fe","quantity":1} | | | | | | Spoken quantity stays a quantity beside an element.
Dictation and spoken numbers | buy three iron | market | {"kind":"buy","symbol":"Fe","quantity":3} | | | | | | Spoken quantity three.
Dictation and spoken numbers | sell two iron | market | {"kind":"sell","symbol":"Fe","quantity":2} | | | | | | Spoken quantity in a sale.
Dictation and spoken numbers | buy two recon probes | market | {"kind":"buy_probe","tierId":"recon_mk1","quantity":2} | | | | | | Spoken quantity with a probe tier.
Dictation and spoken numbers | wait two hundred seconds | | {"kind":"wait","seconds":200} | | | | | | Spoken composite number for a duration.
Dictation and spoken numbers | wait three minutes | drained | {"kind":"wait","seconds":180} | | | | | | Spoken quantity with a minute unit.
Dictation and spoken numbers | wait five minutes | drained | {"kind":"wait","seconds":300} | | | | | | Spoken quantity five.
Polite frames, case and noise | "STATUS!!!" | | {"kind":"status"} | | | | | | Uppercase with trailing punctuation.
Polite frames, case and noise | Please scan. | unscanned | {"kind":"scan"} | | | | | | Polite please in front of a command.
Polite frames, case and noise | just scan | unscanned | {"kind":"scan"} | | | | | | "just" is filler and dropped.
Polite frames, case and noise | I want to mine iron | landed | {"kind":"mine","symbol":"Fe"} | | | | | | "I want to" frame stripped.
Polite frames, case and noise | "Hey there! Could you please select the Kepler-186 system for me? Thanks!" | | {"kind":"select","systemId":"kepler-186"} | | | | | | Greeting, polite frame, article and sign-off around one command.
Polite frames, case and noise | thanks, cargo | | {"kind":"cargo"} | | | | | | Sign-off before the command.
Questions and advice | what should i di next | | {"kind":"advice","ask":"next"} | read-only | | | | | One-letter typo in "do", anchored by four exact template words.
Questions and advice | What should I di next? | | {"kind":"advice","ask":"next"} | | | | | | Same typo with case and a question mark.
Questions and advice | what should i di now | | {"kind":"advice","ask":"next"} | | | | | | "now" variant of the typo'd advice ask.
Questions and advice | what do i di next | | {"kind":"advice","ask":"next"} | | | | | | "what do i" variant of the typo'd advice ask.
Questions and advice | what should i di to mine | | {"kind":"howto","topic":"mine"} | | | | | | Typo'd advice ask keeps its topic: mining guidance, not the next move.
Questions and advice | whats next | | {"kind":"advice","ask":"next"} | | | | | | Apostrophe dropped from "what's next".
Questions and advice | status? | | {"kind":"status"} | | | | | | A question about a read-only command is answered, not refused.
Questions and advice | cargo? | | {"kind":"cargo"} | | | | | | Question form of a read-only command.
Questions and advice | Do I have enough credits to buy probes? | | {"kind":"probes"} | | | | | | A question containing a buy verb stays a read-only probe report.
Refusals and clarifications | don't scan | unscanned | | | won't act on a question | | | | Negated scan must never run.
Refusals and clarifications | don't landd | orbiting | | | won't act on a question | | | | A typo'd verb cannot bypass a negation.
Refusals and clarifications | should i landd? | orbiting | | | won't act on a question | | | | A typo'd verb cannot turn a question into an order.
Refusals and clarifications | Can I scan? | | | | won't act on a question | | | | Ability question about a mutating command is refused, not run.
Mistyped verbs | orbit erath | | {"kind":"orbit","bodyId":"sol-earth"} | requires-confirmation | | | | | Typo in the target names a direct change: shown with its correction and confirmed first (US-CP-02).
Refusals and clarifications | stop mining iron | landed | | | | | | | A cessation lead-in refuses the mining order instead of starting it (US-CP-02): no command at all, and the session answers with its negation refusal.
Refusals and clarifications | avoid landing | orbiting | | | | | | | An avoidance lead-in refuses the landing order (US-CP-02).
Refusals and clarifications | never mine iron | landed | | | won't act on a question | | | | "never" negates the order.
Refusals and clarifications | Maybe we should scan | unscanned | | | won't act on a question | | | | A suggestion never runs an order.
Refusals and clarifications | If we scan, what happens? | | | | won't act on a question | | | | A conditional never runs.
Refusals and clarifications | undok | | | | “undo” or “undock” | | | | Typo tied between undo and undock: ask, never guess.
Refusals and clarifications | select Ghost | | | | isn't on my known charts | | | | Unrevealed systems stay hidden (fog of war).
Refusals and clarifications | tell me about Ghost | | | | | | | | An unrevealed system cannot be inspected.
Refusals and clarifications | bye 3 iron | market | | | | | | | Three-letter typo is under the fuzzy budget: no command.
Refusals and clarifications | sel tesla | | | | | | | | "sel" is under the fuzzy budget (and shadowed by Selenium): no command.
Refusals and clarifications | prt | | | | | | | | Three-letter typo of port: no command.
Refusals and clarifications | there | | | | | | | | "there" never fuzzy-reads for "where".
Refusals and clarifications | xyzzy frobnicate | | | | | | | | Gibberish produces no command.
Refusals and clarifications | hello there, nice weather | | | | | | | | Small talk with no verb produces no command.
Refusals and clarifications | status lol | | | | Unknown or unrevealed target "lol" | | | | Trailing unknown word on a subjectless command is a wrong-target attempt (US-CP-05), not chatter: refused instead of silently dropped.
Confirmation answers | yes | routed | | | | warp | confirmed | | Confirms the pending warp.
Confirmation answers | no | routed | | | | warp | cancelled | | Drops the pending warp without running it.
Confirmation answers | yep | landed | | | | mien iron | confirmed | | Confirms a typo-read mining order held for confirmation.
Confirmation answers | blah | routed | | | | warp | pending | | An unrelated reply leaves the proposal pending.
`;

export const VERIFIED_PHRASES: readonly VerifiedPhrase[] = TABLE.trim()
  .split('\n')
  .map((line) => parseRow(line));
