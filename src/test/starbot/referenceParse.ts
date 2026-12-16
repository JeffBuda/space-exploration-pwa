import { INTENTS, type SemanticIntentId } from '@/lib/copilotIntentCatalog';
import type { ReferenceScenario } from './referenceStates';
import type { ReferenceEntry, ReferenceGroup, ReferencePolicy } from './referenceTypes';

/**
 * The reference fixtures live in pipe-separated text rows, one per entry, so a table of 88
 * near-identical entries is data rather than 88 copies of the same object shape. Columns, in order:
 * group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
 * An empty field means "absent" (an empty `expects` is a chat-only line, `null`). `engine` actions are
 * comma-separated, `inputs` phrases are semicolon-separated, and `expects` is a JSON object.
 */
const COLUMN_COUNT = 11;

const GROUPS: readonly ReferenceGroup[] = [
  'Ship and chat',
  'Lists',
  'Map and route',
  'Flight',
  'Surface and mining',
  'Port and trading',
  'Probes',
  'AutoBot',
  'Contracts',
  'Inspection',
  'Questions and advice',
  'Conversation',
];

const POLICIES: readonly ReferencePolicy[] = [
  'read-only',
  'execute-without-confirmation',
  'requires-confirmation',
  'chat-only',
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
  'endgame_victory',
  'saved_route',
  'ambush_run',
  'drained',
  'unscanned',
  'landing',
  'held_result',
  'flying',
  'travelled',
  'hawking',
  'autobot_active',
  'autobot_paused',
  'bank',
  'borrowed',
];

function oneOf<T extends string>(
  value: string,
  allowed: readonly T[],
  field: string,
  lineNumber: number
): T {
  const found = allowed.find((candidate) => candidate === value);
  if (found === undefined) {
    throw new Error(`reference line ${lineNumber}: unknown ${field} "${value}"`);
  }
  return found;
}

function expectsOf(text: string, lineNumber: number): Readonly<Record<string, unknown>> | null {
  if (text === '') return null;
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`reference line ${lineNumber}: expects must be a JSON object or empty`);
  }
  return Object.fromEntries(Object.entries(parsed));
}

function intentIdOf(text: string, lineNumber: number): SemanticIntentId | undefined {
  if (text === '') return undefined;
  const intent = INTENTS.find((candidate) => candidate.id === text);
  if (intent === undefined) {
    throw new Error(`reference line ${lineNumber}: unknown intentId "${text}"`);
  }
  return intent.id;
}

/** Parses one reference fixture table (see the column list above) into entries. Blank and `#` lines are skipped. */
export function parseReferenceTable(text: string): ReferenceEntry[] {
  return text.split(/\r?\n/).flatMap((rawLine, index) => {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) return [];
    const fields = line.split('|').map((field) => field.trim());
    if (fields.length !== COLUMN_COUNT) {
      throw new Error(
        `reference line ${index + 1}: expected ${COLUMN_COUNT} columns, found ${fields.length}`
      );
    }
    const [
      group,
      name,
      policy,
      scenario,
      intentId,
      engine,
      expects,
      after,
      replyIncludes,
      result,
      inputs,
    ] = fields;
    const intentIdValue = intentIdOf(intentId, index + 1);
    return [
      {
        group: oneOf(group, GROUPS, 'group', index + 1),
        name,
        result,
        expects: expectsOf(expects, index + 1),
        policy: oneOf(policy, POLICIES, 'policy', index + 1),
        ...(engine === '' ? {} : { engine: engine.split(',').map((action) => action.trim()) }),
        ...(intentIdValue === undefined ? {} : { intentId: intentIdValue }),
        replyIncludes,
        ...(after === '' ? {} : { after }),
        ...(scenario === '' ? {} : { scenario: oneOf(scenario, SCENARIOS, 'scenario', index + 1) }),
        inputs: inputs.split(';').map((input) => input.trim()),
      },
    ];
  });
}
