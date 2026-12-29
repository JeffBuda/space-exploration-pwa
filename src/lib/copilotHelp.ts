/**
 * Phase-scoped help for the Ship Co-Pilot. Every example shown comes from the
 * intent catalog (`INTENTS`): the overview lists only intents whose phase hints
 * include the current screen (plus always-available read-only questions), and a
 * drill-down ("help mining", "help contracts", …) lists one category of the
 * catalog. Nothing here is a second hardcoded command list, and the engine is
 * untouched — this only words replies the planner already returns.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { CONFIRMATION_POLICY_TEXT } from './copilotConfirmationText';
import { INTENTS, type IntentDefinition } from './copilotIntentCatalog';
import { frontierCandidateIds, phaseLabel, systemNameOf } from './copilotPlanSupport';
import type { CopilotCommand, HelpTopic } from './copilotTypes';

type HelpCategory = Exclude<HelpTopic, 'overview' | 'all'>;

interface HelpTopicDef {
  readonly id: HelpCategory;
  readonly label: string;
  /** The words after `help` that name this topic, first one is the chip text. */
  readonly words: readonly string[];
}

const TOPIC_DEFS: readonly HelpTopicDef[] = [
  {
    id: 'navigation',
    label: 'Navigation',
    words: [
      'navigation',
      'nav',
      'route',
      'routes',
      'plotting',
      'travel',
      'warp',
      'chart',
      'map',
      'system',
      'systems',
    ],
  },
  {
    id: 'scan-mine',
    label: 'Scanning & mining',
    words: [
      'mining',
      'scan',
      'scanning',
      'mine',
      'orbit',
      'land',
      'landing',
      'surface',
      'bodies',
      'planets',
      'moons',
      'colony',
      'colonies',
    ],
  },
  {
    id: 'market',
    label: 'Market',
    words: [
      'market',
      'trade',
      'trading',
      'buy',
      'sell',
      'prices',
      'price',
      'economy',
      'port',
      'spaceport',
    ],
  },
  {
    id: 'probes',
    label: 'Probes',
    words: ['probes', 'probe'],
  },
  {
    id: 'contracts',
    label: 'Contracts',
    words: ['contracts', 'contract', 'jobs', 'job'],
  },
  {
    id: 'ship',
    label: 'Ship & chat',
    words: ['ship', 'status', 'cargo', 'energy', 'credits', 'finances', 'codex', 'goals'],
  },
];

const WORD_TOPIC: ReadonlyMap<string, HelpTopic> = new Map(
  TOPIC_DEFS.flatMap((def) => def.words.map((word): [string, HelpTopic] => [word, def.id]))
);

/** Every command kind belongs to exactly one help category; anything else is ship & chat. */
const KIND_CATEGORY: Readonly<Partial<Record<CopilotCommand['kind'], HelpCategory>>> = {
  select: 'navigation',
  deselect: 'navigation',
  info: 'navigation',
  inspect: 'navigation',
  undo: 'navigation',
  save_route: 'navigation',
  load_route: 'navigation',
  play_cargo_snag: 'market',
  clear_route: 'navigation',
  route_list: 'navigation',
  chart: 'navigation',
  systems: 'navigation',
  nav: 'navigation',
  next_hops: 'navigation',
  lanes: 'navigation',
  new_course: 'navigation',
  warp: 'navigation',
  wait: 'navigation',
  scan: 'scan-mine',
  scan_frontier: 'scan-mine',
  orbit: 'scan-mine',
  land: 'scan-mine',
  takeoff: 'scan-mine',
  back: 'scan-mine',
  mine: 'scan-mine',
  minables_here: 'scan-mine',
  local_bodies: 'scan-mine',
  local_moons: 'scan-mine',
  body_info: 'scan-mine',
  colonies: 'scan-mine',
  colony_status: 'scan-mine',
  colony_establish: 'scan-mine',
  colony_finish: 'scan-mine',
  colony_remove: 'scan-mine',
  port: 'market',
  market: 'market',
  buy: 'market',
  sell: 'market',
  undock: 'market',
  buy_probe: 'probes',
  probe: 'probes',
  probes: 'probes',
  probe_detail: 'probes',
  probe_list: 'probes',
  contracts_available: 'contracts',
  contracts_active: 'contracts',
  contract_info: 'contracts',
  contract_accept: 'contracts',
  contract_complete: 'contracts',
  contract_accept_check: 'contracts',
  contract_complete_check: 'contracts',
};

function categoryOf(intent: IntentDefinition): HelpCategory {
  return KIND_CATEGORY[intent.commandKind] ?? 'ship';
}

/** Placeholder values for catalog slots (`{destination}` → `<system>`, `{quantity}` → `3`). */
const SLOT_VALUES: Readonly<Record<string, string>> = {
  destination: '<system>',
  location: '<system>',
  system: '<system>',
  body: '<body>',
  element: '<element>',
  quantity: '3',
  tier: 'recon',
  direction: 'NE',
  probe: '1',
  seconds: '30',
  minutes: '2',
};

function formatExample(example: string): string {
  return example.replace(/\{(\w+)\}/g, (_match, slot: string) => SLOT_VALUES[slot] ?? `<${slot}>`);
}

/** The example a help line shows: the template form for slotted intents, else the first phrase. */
function displayExample(intent: IntentDefinition): string {
  const slotted = intent.examples.find((example) => example.includes('{'));
  const chosen =
    intent.requiredSlots !== undefined && intent.requiredSlots.length > 0 && slotted !== undefined
      ? slotted
      : (intent.examples[0] ?? intent.id);
  return formatExample(chosen);
}

interface OverviewEntry {
  readonly intent: IntentDefinition;
  readonly example: string;
}

/**
 * The intents worth naming on the current screen: those hinted for this phase
 * first (in catalog order), then the read-only questions that fit everywhere.
 * One example per command kind, so a kind is never listed twice.
 */
function overviewEntries(state: GameState): readonly OverviewEntry[] {
  const phase = state.gamePhase;
  const hinted = INTENTS.filter((intent) => intent.phaseHints?.includes(phase) ?? false);
  const always = INTENTS.filter(
    (intent) => intent.readOnly && intent.phaseHints === undefined && intent.commandKind !== 'help'
  );
  const seenKinds = new Set<string>();
  const seenExamples = new Set<string>();
  const entries: OverviewEntry[] = [];
  for (const intent of [...hinted, ...always]) {
    if (intent.commandKind === 'help' || seenKinds.has(intent.commandKind)) continue;
    const example = displayExample(intent);
    if (seenExamples.has(example)) continue;
    seenKinds.add(intent.commandKind);
    seenExamples.add(example);
    entries.push({ intent, example });
  }
  return entries.slice(0, 4);
}

function categoryExamples(category: HelpCategory): readonly string[] {
  const seen = new Set<string>();
  const examples: string[] = [];
  for (const intent of INTENTS) {
    if (categoryOf(intent) !== category) continue;
    const example = displayExample(intent);
    if (seen.has(example)) continue;
    seen.add(example);
    examples.push(example);
  }
  return examples;
}

/** Words after `help` that never name a topic ("help me", "help us with…"). */
const TOPIC_STOPWORDS: ReadonlySet<string> = new Set([
  'me',
  'us',
  'with',
  'please',
  'to',
  'on',
  'the',
]);

/** The topic a word names, or `undefined` when it names none. `all` names everything. */
export function helpTopicForWord(word: string): HelpTopic | undefined {
  if (word === 'all' || word === 'everything') return 'all';
  return WORD_TOPIC.get(word);
}

/**
 * The help command a tokenized clause names, or `null` when it is not a help
 * ask. A plain `help` / `help me` is the overview; `help <topic>` drills down;
 * an unknown topic word is kept so the reply can say so instead of guessing.
 */
export function helpCommandForTokens(tokens: readonly string[]): CopilotCommand | null {
  if (
    tokens.includes('all') &&
    tokens.includes('commands') &&
    (tokens[0] === 'list' || tokens[0] === 'all')
  ) {
    return { kind: 'help', topic: 'all' };
  }
  const helpAt = tokens.indexOf('help');
  if (helpAt < 0) return null;
  const rest = tokens.slice(helpAt + 1).filter((word) => !TOPIC_STOPWORDS.has(word));
  if (rest.length === 0) return { kind: 'help' };
  const topic = rest.map(helpTopicForWord).find((value) => value !== undefined);
  if (topic !== undefined) return { kind: 'help', topic };
  return { kind: 'help', unknownTopic: rest[0] };
}

const OVERVIEW_TOPICS_LINE =
  'More topics: "help navigation", "help mining", "help market", "help probes", "help contracts", or "help all".';

function overviewText(state: GameState, unknownTopic: string | undefined): string {
  const bullets = overviewEntries(state).map((entry) => `• ${entry.example}`);
  const lines = [
    ...(unknownTopic === undefined
      ? []
      : [`I don't have a "${unknownTopic}" topic yet. Here's what fits right now:`]),
    `Here's what you can do on the ${phaseLabel(state)} screen (${systemNameOf(state, state.currentLocationId)}):`,
    ...bullets,
    OVERVIEW_TOPICS_LINE,
    CONFIRMATION_POLICY_TEXT,
  ];
  return lines.join('\n');
}

function categoryText(category: HelpCategory): string {
  const def = TOPIC_DEFS.find((topic) => topic.id === category);
  const bullets = categoryExamples(category).map((example) => `• ${example}`);
  return [
    `${def?.label ?? category}:`,
    ...bullets,
    'Say "help" for what fits right now, or "help all" for everything.',
  ].join('\n');
}

function allText(): string {
  const sections = TOPIC_DEFS.map(
    (def) =>
      `${def.label}\n${categoryExamples(def.id)
        .map((example) => `• ${example}`)
        .join('\n')}`
  );
  return `All commands I understand:\n\n${sections.join('\n\n')}`;
}

/**
 * The help reply text for one screen and topic. The overview is at most eight
 * lines and names only what the current screen can run; a category lists that
 * category from the catalog; `all` lists every category.
 */
export function helpText(
  state: GameState,
  topic: HelpTopic | undefined,
  unknownTopic: string | undefined
): string {
  if (topic === 'all') return allText();
  if (topic === undefined || topic === 'overview') return overviewText(state, unknownTopic);
  return categoryText(topic);
}

function drilldownPrompt(category: HelpCategory): string {
  const def = TOPIC_DEFS.find((topic) => topic.id === category);
  return `help ${def?.words[0] ?? category}`;
}

/** Screens a system or frontier scan can run from (mirrors the scan planner's phases). */
const SCAN_PHASES: ReadonlySet<GameState['gamePhase']> = new Set([
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
]);

/**
 * The scan phrase worth suggesting first, when one applies: scan the unscanned system
 * you are on, else set course for the frontier system on your chart (a system is only
 * scanned from inside it). Null where neither applies.
 */
function scanSuggestion(state: GameState): string | null {
  if (!SCAN_PHASES.has(state.gamePhase)) return null;
  if (!state.scannedSystemIds.includes(state.currentLocationId)) return 'scan';
  const frontier = frontierCandidateIds(state).at(0);
  return frontier === undefined ? null : `select ${systemNameOf(state, frontier)}`;
}

/**
 * Tappable phrases under a help reply: the top complete (placeholder-free)
 * actions for this screen plus a category drill-down, always three at most.
 * For a drill-down the chips step sideways to the next category and back out.
 */
export function helpQuickPrompts(
  state: GameState,
  topic: HelpTopic | undefined
): readonly string[] {
  if (topic !== undefined && topic !== 'overview' && topic !== 'all') {
    const at = TOPIC_DEFS.findIndex((def) => def.id === topic);
    const next = TOPIC_DEFS[(at + 1) % TOPIC_DEFS.length];
    return ['help', 'help all', drilldownPrompt(next.id)].slice(0, 3);
  }
  const entries = overviewEntries(state);
  const concrete = entries
    .map((entry) => entry.example)
    .filter((example) => !example.includes('<'))
    .slice(0, 2);
  const first = entries.at(0);
  const scan = scanSuggestion(state);
  const prompts = [
    ...(scan === null ? [] : [scan]),
    ...concrete.filter((example) => example !== scan).slice(0, scan === null ? 2 : 1),
    ...(first === undefined ? [] : [drilldownPrompt(categoryOf(first.intent))]),
  ];
  for (const filler of ['status', 'where', 'help all']) {
    if (prompts.length >= 3) break;
    if (!prompts.includes(filler)) prompts.push(filler);
  }
  return prompts.slice(0, 3);
}
