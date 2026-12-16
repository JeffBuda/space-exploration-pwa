/**
 * The phrases of AutoBot orders, as rules over the words that follow "autobot": launching a
 * charter ("survey 3 systems", "route to Vega and scan") and changing the standing orders ("keep 25
 * energy", "stop on safe"). A rule reads digit-folded lower-case words joined by single spaces and
 * either builds the command or says why it cannot. A system is resolved only among the revealed
 * ones, so an order can never name or reach a system the chart does not show. Pure.
 */
import { AUTOBOT_LIMITS, DEFAULT_TARGET_SYSTEM_COUNT } from '@/engine/autobotCharter';
import type {
  AutoBotLaunch,
  AutoBotStandingOrders,
  GameState,
} from '@/engine/gameStateMachine.types';
import type { Resolved } from './copilotResolution';
import { resolveTarget, SYSTEM_LABELS } from './copilotTargetReply';
import { systemCandidates, targetText } from './copilotTargetScope';
import type { AutobotCommand } from './copilotAutobotTypes';

/** A phrase pattern and what it means; a rule that cannot build a command returns a refusal. */
interface Rule {
  readonly pattern: RegExp;
  readonly build: (match: RegExpExecArray, state: GameState) => Resolved;
}

function ordered(command: AutobotCommand): Resolved {
  return { command, note: null };
}

function refusal(error: string): Resolved {
  return { error };
}

const launch = (launchOrder: AutoBotLaunch): Resolved =>
  ordered({ kind: 'autobot_launch', launch: launchOrder });

const orders = (change: Partial<AutoBotStandingOrders>): Resolved =>
  ordered({ kind: 'autobot_orders', orders: change });

/** A captured group, or the empty string when the pattern did not reach it. */
function group(match: RegExpExecArray, index: number): string {
  return match[index] ?? '';
}

/** The refusal `message` when `value` is outside `min`..`max`, or null when it is inside. */
function outOfRange(value: number, min: number, max: number, message: string): Resolved | null {
  return value >= min && value <= max ? null : refusal(message);
}

/** What follows the name of a route charter: "and scan", "then survey it", "to scan there". */
const THEN_SCAN = '(?: and then| and| then| to)? (?:scan|survey)(?: it| there| system)?';

const NO_SYSTEM_NAMED = refusal('Which system? Say “autobot route to <system> and scan”.');

const SCAN_SYSTEMS_AMBIGUOUS = refusal(
  'Say “autobot scan system” to scan this system now, or “autobot scan systems on” (or “off”) to change what a survey does.'
);

const ROUTE_WITHOUT_SCAN = refusal(
  'AutoBot routes only to scan. Say “autobot route to <system> and scan”, or plot the route yourself.'
);

const SURVEY_WORDS = '(?:survey|explore|map|chart|recon)';
const ROUTE_VERBS = '(?:route|go|fly|travel|head|navigate|warp|jump)';
const BODY_NOUNS = '(bodies|planets)';

function surveyRule(match: RegExpExecArray): Resolved {
  const count = group(match, 1) === '' ? DEFAULT_TARGET_SYSTEM_COUNT : Number(group(match, 1));
  const max = AUTOBOT_LIMITS.maxTargetSystems;
  return (
    outOfRange(count, 1, max, `AutoBot surveys 1 to ${String(max)} systems at a time.`) ??
    launch({ objective: 'SURVEY_SYSTEMS', targetSystemCount: count })
  );
}

function bodiesRule(match: RegExpExecArray): Resolved {
  const bodyFilter = group(match, 1) === 'planets' ? 'PLANETS_ONLY' : 'ALL';
  return launch({ objective: 'SCAN_LOCAL_BODIES', orders: { bodyFilter } });
}

function routeRule(match: RegExpExecArray, state: GameState): Resolved {
  const query = targetText(group(match, 1).split(' '));
  if (query === '') return NO_SYSTEM_NAMED;
  const target = resolveTarget(query, systemCandidates(state), SYSTEM_LABELS);
  if ('error' in target) return target;
  const command: AutobotCommand = {
    kind: 'autobot_launch',
    launch: { objective: 'ROUTE_AND_SCAN', targetSystemId: target.value },
  };
  return { command, note: target.note, resolvedVia: target.via };
}

function reserveRule(match: RegExpExecArray): Resolved {
  const reserve = Number(group(match, 1));
  const max = AUTOBOT_LIMITS.maxReserveEnergy;
  return (
    outOfRange(reserve, 0, max, `The Energy reserve can be 0 to ${String(max)} EN.`) ??
    orders({ minEnergyReserve: reserve })
  );
}

function hopsRule(match: RegExpExecArray): Resolved {
  const hops = Number(group(match, 1));
  const max = AUTOBOT_LIMITS.maxHops;
  return (
    outOfRange(hops, 1, max, `The hop limit can be 1 to ${String(max)}.`) ??
    orders({ maxHops: hops })
  );
}

function stopRuleRule(match: RegExpExecArray): Resolved {
  const on = group(match, 2) !== 'off';
  return orders(group(match, 1) === 'safe' ? { stopOnSafeBody: on } : { stopOnUnsafeBody: on });
}

function toggleRule(match: RegExpExecArray): Resolved {
  const on = group(match, 2) === 'on';
  return orders(group(match, 1) === 'systems' ? { scanSystems: on } : { scanBodies: on });
}

/** Both d100 rules match the same phrase head; only the optional "on|off" tail differs. */
const D100_PHRASE = /^(?:(?:assist|rule|minigame) )?d100(?: (?:assist|rule))?/;

function d100Rule(match: RegExpExecArray): Resolved {
  return orders({ allowMinigameD100: group(match, 1) === 'on' });
}

/** Asking for the d100 rule alone reads the status, which shows its setting. */
const D100_STATUS_RULE = (): Resolved => ordered({ kind: 'autobot_status' });

const LAUNCH_RULES: readonly Rule[] = [
  {
    pattern: new RegExp(`^${SURVEY_WORDS}(?: (\\d+))?(?: (?:more |new )?(?:systems?|stars?))?$`),
    build: surveyRule,
  },
  {
    pattern: /^scan (?:(?:this |current |local )?system|here|this)$/,
    build: () => launch({ objective: 'SCAN_CURRENT_SYSTEM' }),
  },
  {
    pattern: new RegExp(`^scan (?:local |all |nearby )?${BODY_NOUNS}(?: here| only)?$`),
    build: bodiesRule,
  },
  {
    pattern: new RegExp(`^${ROUTE_VERBS}(?: to| toward| towards)?${THEN_SCAN}$`),
    build: () => NO_SYSTEM_NAMED,
  },
  {
    pattern: new RegExp(`^${ROUTE_VERBS} (?:to |toward |towards )(.+?)${THEN_SCAN}$`),
    build: routeRule,
  },
  {
    pattern: new RegExp(`^${ROUTE_VERBS} (?:to |toward |towards )(.+)$`),
    build: () => ROUTE_WITHOUT_SCAN,
  },
  { pattern: /^scan systems$/, build: () => SCAN_SYSTEMS_AMBIGUOUS },
];

const ORDER_RULES: readonly Rule[] = [
  {
    pattern:
      /^(?:keep|reserve|maintain|save|leave|hold back) (\d+)(?: (?:en|energy))?(?: (?:in )?(?:reserve|spare|back))?$/,
    build: reserveRule,
  },
  {
    pattern: /^(?:energy )?reserve (?:of |at |to |is )?(\d+)(?: (?:en|energy))?$/,
    build: reserveRule,
  },
  {
    pattern:
      /^(?:stop|pause|halt) (?:on|at|for) (safe|unsafe)(?: (?:bodies|body|planets?|worlds?))?(?: (on|off))?$/,
    build: stopRuleRule,
  },
  {
    pattern:
      /^(?:bodies|body filter|filter|scan filter) (?:to |is )?(planets(?: only)?|all|everything|any)$/,
    build: (match) =>
      orders({ bodyFilter: group(match, 1).startsWith('planets') ? 'PLANETS_ONLY' : 'ALL' }),
  },
  {
    pattern: /^(?:planets only|only planets)$/,
    build: () => orders({ bodyFilter: 'PLANETS_ONLY' }),
  },
  { pattern: /^(?:all bodies|every body)$/, build: () => orders({ bodyFilter: 'ALL' }) },
  { pattern: /^scan (systems|bodies) (on|off)$/, build: toggleRule },
  {
    pattern: new RegExp(`${D100_PHRASE.source} (on|off)$`),
    build: d100Rule,
  },
  {
    pattern: new RegExp(`${D100_PHRASE.source}$`),
    build: D100_STATUS_RULE,
  },
  {
    pattern: /^skip (?:system scans?|system scanning)$/,
    build: () => orders({ scanSystems: false }),
  },
  {
    pattern: /^skip (?:body scans?|body scanning|bodies)$/,
    build: () => orders({ scanBodies: false }),
  },
  { pattern: /^(?:max|maximum|limit) hops? (?:to )?(\d+)$/, build: hopsRule },
  { pattern: /^(?:max|maximum|limit) (\d+) hops?$/, build: hopsRule },
  { pattern: /^hop limit (?:to |of )?(\d+)$/, build: hopsRule },
];

/** The launch or standing order the words (after "autobot") ask for, or null when they ask for neither. */
export function resolveAutobotOrder(words: string, state: GameState): Resolved | null {
  for (const { pattern, build } of [...LAUNCH_RULES, ...ORDER_RULES]) {
    const match = pattern.exec(words);
    if (match) return build(match, state);
  }
  return null;
}
