/**
 * Commands offered by the chat input's suggestion strip — the web-side stand-in for the
 * iOS keyboard accessory bar, which web content cannot populate.
 *
 * Suggestions are validated against the live state before they are offered, never merely
 * when tapped: each candidate is parsed and planned with the same parser/planner the chat
 * itself uses (`parseCopilotCommand` + `planCopilotCommand`), and a candidate whose plan
 * is blocked in the current phase is not shown. Placeholder candidates (`<system>`,
 * `<element>`, …) are validated by planning concrete probes built only from what the
 * player may know — charted systems, scanned bodies, held cargo, this port's prices — so
 * an undiscovered system or an unscanned body's elements can never be named or implied
 * (the same fog-of-war rule as `visibleObjective`). The phase exits from `copilotExits`
 * join the candidate pool, so the strip leads with what actually leaves this screen.
 *
 * A suggestion containing a `<placeholder>` is a *completion*: tapping it inserts the text
 * and pre-selects the placeholder for typing over. Any other suggestion is complete, so
 * tapping it sends immediately.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { exitsFor } from './copilotExits';
import { buildKnownMapView } from './knownMap';
import { marketAt } from '@/engine/portMarkets';
import { selectedBodyOf, systemNameOf } from './copilotPlanSupport';
import { planCopilotCommand } from './copilotPlanner';
import { lookup } from '@/lib/records';
import { parseCopilotCommand } from './shipCopilotParser';

export interface CopilotSuggestion {
  readonly text: string;
  /** True when `text` needs an argument filled in before it can be sent. */
  readonly completion: boolean;
}

export interface CopilotSuggestionContext {
  readonly draft: string;
  readonly pending: boolean;
}

/** One-tap starters for an empty draft: read-only reports plus the advice question. */
const STARTERS: readonly string[] = ['status', 'where', 'cargo', 'what should I do next', 'help'];

/** While a proposal awaits confirmation, yes/no are the only useful one-tap commands. */
const CONFIRM_REPLIES: readonly string[] = ['yes', 'no'];

/**
 * Canonical phrases (the same wording `help` lists) offered as the draft grows. A phrase is
 * suggested only while it still extends what has been typed, so the strip disappears — and
 * hands its height back to the chat feed — as soon as the player is typing a free argument
 * such as a system name.
 */
const COMPLETIONS: readonly string[] = [
  'select <system>',
  'sell 3 <element>',
  'deselect <system>',
  'save route',
  'clear route',
  'tell me about <system>',
  'status',
  'where',
  'cargo',
  'probes',
  'energy',
  'codex',
  'goals',
  'warp',
  'abort',
  'scan',
  'orbit <body>',
  'land',
  'takeoff',
  'mine <element>',
  "what's here",
  'what can I mine here',
  'what should I do next',
  'port',
  'market',
  'buy 3 <element>',
  'buy 2 recon probes',
  'buy 2 recon mk2 probes',
  'list contracts',
  'show my contracts',
  'sort contracts by payout',
  'accept contract 1',
  'complete delivery',
  'probe recon NE',
  'probe recon mk2 NE',
  'copy chat log',
  'export --file',
  'undo',
  'undock',
  'wait for energy',
  'help',
  'help navigation',
  'help mining',
  'help market',
  'help probes',
  'help contracts',
  'help all',
  'what can i say',
  'show examples',
  'how do i use starbot',
];

const MAX_SUGGESTIONS = 8;

function toSuggestion(text: string): CopilotSuggestion {
  return { text, completion: text.includes('<') };
}

/** Charted systems other than the current one, lane neighbours first: fog-safe probe names. */
function knownSystemNames(state: GameState): readonly string[] {
  const view = buildKnownMapView(state);
  const adjacent = new Set<string>();
  for (const edge of view.edges) {
    if (edge.sourceId === state.currentLocationId) adjacent.add(edge.targetId);
    if (edge.targetId === state.currentLocationId) adjacent.add(edge.sourceId);
  }
  const ids = Object.keys(view.nodes).filter((id) => id !== state.currentLocationId);
  const ordered = [
    ...ids.filter((id) => adjacent.has(id)),
    ...ids.filter((id) => !adjacent.has(id)),
  ];
  return ordered.slice(0, 8).map((id) => systemNameOf(state, id));
}

/** Bodies the player may name here: their system is scanned, or the body itself is. */
function knownBodyNames(state: GameState): readonly string[] {
  const bodies = lookup(state.universeBodies, state.currentLocationId) ?? [];
  const systemKnown = state.scannedSystemIds.includes(state.currentLocationId);
  return bodies
    .filter((body) => systemKnown || state.scannedBodyIds.includes(body.id))
    .map((body) => body.name);
}

/** Elements a `<element>` probe may name for this verb, cheapest / held first. */
function elementOptions(text: string, state: GameState): readonly string[] {
  const verb = text.split(' ')[0] ?? '';
  if (verb === 'mine') return selectedBodyOf(state)?.minableElements ?? [];
  if (verb === 'buy') {
    return Object.values(marketAt(state.portMarkets, state.currentLocationId).prices)
      .sort((a, b) => a.ask - b.ask)
      .slice(0, 8)
      .map((price) => price.symbol);
  }
  return Object.entries(state.cargo)
    .filter(([, quantity]) => quantity > 0)
    .map(([symbol]) => symbol);
}

function placeholderOptions(token: string, text: string, state: GameState): readonly string[] {
  switch (token) {
    case 'system':
      return knownSystemNames(state);
    case 'body':
      return knownBodyNames(state);
    case 'element':
      return elementOptions(text, state);
    case 'quantity':
      return ['1'];
    case 'number':
      return ['1', '2', '3', '4', '5'];
    default:
      return [];
  }
}

/**
 * Concrete lines that stand in for a candidate: the candidate itself when it has no
 * placeholder, else every combination of fog-safe probe values. Trade probes use a
 * quantity of one, so holding or affording a single unit keeps the completion on offer
 * even when the suggested quantity would not yet go through.
 */
function probeTexts(text: string, state: GameState): readonly string[] {
  const tokens = [...text.matchAll(/<(\w+)>/g)].map((match) => match.at(1) ?? '');
  if (tokens.length === 0) return [text];
  let probes = [text.replace(/^(buy|sell) \d+ /, '$1 1 ')];
  for (const token of tokens) {
    const options = placeholderOptions(token, text, state);
    probes = probes.flatMap((probe) =>
      options.map((option) => probe.replace(`<${token}>`, option))
    );
    if (probes.length === 0) return [];
  }
  return probes;
}

/** True when the real parser plans this candidate without a blocker in `state`. */
function isValidSuggestion(text: string, state: GameState): boolean {
  for (const probe of probeTexts(text, state)) {
    const command = parseCopilotCommand(probe, state)?.command;
    if (!command) continue;
    if (planCopilotCommand(command, state).blocked === null) return true;
  }
  return false;
}

function deduped(texts: readonly string[]): readonly string[] {
  return [...new Set(texts)];
}

/** `sell 3 <element>` and the exits form `sell <quantity> <element>` are one suggestion. */
function shapeKey(text: string): string {
  return text.replace(/<quantity>|<number>|\d+/g, '#');
}

function dedupedByShape(texts: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  return texts.filter((text) => {
    const key = shapeKey(text);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Empty-draft starters with a state: this screen's exits first, then the universal reads. */
function stateStarters(state: GameState): readonly string[] {
  const exits = exitsFor(state)
    .map((exit) => exit.say)
    .filter((say) => !say.includes('<'));
  return deduped([...exits, ...STARTERS])
    .filter((text) => isValidSuggestion(text, state))
    .slice(0, MAX_SUGGESTIONS);
}

/**
 * Suggestions for the current draft and ship state. Without a state (standalone stories)
 * only the universally valid reads can be offered, since nothing can be validated.
 */
export function getSuggestedActions(
  state: GameState | undefined,
  context: CopilotSuggestionContext
): readonly CopilotSuggestion[] {
  const prefix = context.draft.trim().toLowerCase();
  if (context.pending) {
    return CONFIRM_REPLIES.filter((reply) => reply.startsWith(prefix) && reply !== prefix).map(
      toSuggestion
    );
  }
  if (state === undefined) {
    if (prefix === '') return STARTERS.map(toSuggestion);
    const universal = deduped([
      ...STARTERS,
      'probes',
      'energy',
      'codex',
      'goals',
      'help all',
      'what can i say',
      'show examples',
      'how do i use starbot',
    ]);
    return universal
      .filter((text) => text.startsWith(prefix) && text !== prefix)
      .map(toSuggestion)
      .slice(0, MAX_SUGGESTIONS);
  }
  if (prefix === '') return stateStarters(state).map(toSuggestion);
  const pool = dedupedByShape([...COMPLETIONS, ...exitsFor(state).map((exit) => exit.say)]);
  return pool
    .filter((text) => {
      const lowered = text.toLowerCase();
      return lowered.startsWith(prefix) && lowered !== prefix;
    })
    .filter((text) => isValidSuggestion(text, state))
    .sort((a, b) => a.length - b.length)
    .slice(0, MAX_SUGGESTIONS)
    .map(toSuggestion);
}
