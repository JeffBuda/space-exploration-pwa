/**
 * Phrase rules for AutoPylot / AutoBot charter launches and standing orders:
 * - Launches: "survey [N] systems", "scan system", "scan bodies/planets", "route to <system> and scan"
 * - Standing orders: "keep N energy", "max hops N", "scan systems on/off", "scan bodies on/off",
 *   "planets only" / "all bodies", "stop on safe [on/off]", "stop on unsafe [on/off]", "d100 [assist] on/off".
 * Target systems resolve strictly against revealed systems (fog of war). Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import {
  AUTOPYLOT_LIMITS,
  DEFAULT_TARGET_SYSTEM_COUNT,
  type AutoPylotCharterLaunch,
  type AutoPylotStandingOrders,
} from './pybotCharterConfig';
import type { PybotCommand } from './copilotPybotTypes';
import type { Resolved } from './copilotResolution';
import { resolveTarget, SYSTEM_LABELS } from './copilotTargetReply';
import { systemCandidates, targetText } from './copilotTargetScope';

interface Rule {
  readonly pattern: RegExp;
  readonly build: (match: RegExpExecArray, state: GameState) => Resolved;
}

const ordered = (command: PybotCommand): Resolved => ({ command, note: null });
const refusal = (error: string): Resolved => ({ error });
const launch = (launchOrder: AutoPylotCharterLaunch): Resolved =>
  ordered({ kind: 'pybot_launch_charter', launch: launchOrder });
const orders = (change: Partial<AutoPylotStandingOrders>): Resolved =>
  ordered({ kind: 'pybot_orders', orders: change });

function group(match: RegExpExecArray, index: number): string {
  return match[index] ?? '';
}

function outOfRange(value: number, min: number, max: number, message: string): Resolved | null {
  return value >= min && value <= max ? null : refusal(message);
}

const THEN_SCAN = '(?: and then| and| then| to)? (?:scan|survey)(?: it| there| system)?';
const NO_SYSTEM_NAMED = refusal('Which system? Say “autopylot route to <system> and scan”.');
const SCAN_SYSTEMS_AMBIGUOUS = refusal(
  'Say “autopylot scan system” to scan this system now, or “autopylot scan systems on” (or “off”) to change what a survey does.'
);
const ROUTE_WITHOUT_SCAN = refusal(
  'AutoPylot routes only to scan. Say “autopylot route to <system> and scan”, or plot the route yourself.'
);

const SURVEY_WORDS = '(?:survey|explore|map|chart|recon)';
const ROUTE_VERBS = '(?:route|go|fly|travel|head|navigate|warp|jump)';
const BODY_NOUNS = '(bodies|planets)';

function surveyRule(match: RegExpExecArray): Resolved {
  const raw = group(match, 1);
  const count = raw === '' ? DEFAULT_TARGET_SYSTEM_COUNT : Number(raw);
  const max = AUTOPYLOT_LIMITS.maxTargetSystems;
  return (
    outOfRange(count, 1, max, `AutoPylot surveys 1 to ${String(max)} systems at a time.`) ??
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
  const command: PybotCommand = {
    kind: 'pybot_launch_charter',
    launch: { objective: 'ROUTE_AND_SCAN', targetSystemId: target.value },
  };
  return { command, note: target.note, resolvedVia: target.via };
}

function reserveRule(match: RegExpExecArray): Resolved {
  const reserve = Number(group(match, 1));
  const max = AUTOPYLOT_LIMITS.maxReserveEnergy;
  return (
    outOfRange(reserve, 0, max, `The Energy reserve can be 0 to ${String(max)} EN.`) ??
    orders({ minEnergyReserve: reserve })
  );
}

function hopsRule(match: RegExpExecArray): Resolved {
  const hops = Number(group(match, 1));
  const max = AUTOPYLOT_LIMITS.maxHops;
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

function d100Rule(match: RegExpExecArray): Resolved {
  const on = group(match, 1) !== 'off';
  return orders({ allowMinigameD100: on });
}

const LAUNCH_RULES: readonly Rule[] = [
  { pattern: /^scan systems$/, build: () => SCAN_SYSTEMS_AMBIGUOUS },
  {
    pattern: new RegExp(`^${SURVEY_WORDS}(?: (\\d+))?(?: (?:more |new |nearby )?systems?)?$`),
    build: (match) => surveyRule(match),
  },
  {
    pattern: /^(?:scan|survey)(?: this| the| current)? system$/,
    build: () => launch({ objective: 'SCAN_CURRENT_SYSTEM' }),
  },
  {
    pattern: new RegExp(`^(?:scan|survey)(?: all| local| this system s)? ${BODY_NOUNS}(?: here)?$`),
    build: (match) => bodiesRule(match),
  },
  {
    pattern: new RegExp(`^${ROUTE_VERBS}(?: to)? (.+?)${THEN_SCAN}$`),
    build: (match, state) => routeRule(match, state),
  },
  {
    pattern: new RegExp(`^${ROUTE_VERBS}(?: to)?(?: .*)?$`),
    build: () => ROUTE_WITHOUT_SCAN,
  },
];

const ORDER_RULES: readonly Rule[] = [
  {
    pattern:
      /^(?:keep|reserve|hold|min energy|energy reserve|set energy reserve(?: to)?) (\d+)(?: en| energy)?$/,
    build: (match) => reserveRule(match),
  },
  {
    pattern: /^(?:max hops|hop limit|limit hops(?: to)?|set max hops(?: to)?) (\d+)(?: hops?)?$/,
    build: (match) => hopsRule(match),
  },
  {
    pattern: /^scan (systems|bodies) (on|off)$/,
    build: (match) => toggleRule(match),
  },
  {
    pattern: /^(?:planets only|body filter planets(?: only)?|only planets)$/,
    build: () => orders({ bodyFilter: 'PLANETS_ONLY' }),
  },
  {
    pattern: /^(?:all bodies|body filter all|planets and moons)$/,
    build: () => orders({ bodyFilter: 'ALL' }),
  },
  {
    pattern: /^stop on (safe|unsafe)(?: body| bodies| planet| planets)?(?: (on|off))?$/,
    build: (match) => stopRuleRule(match),
  },
  {
    pattern: /^(?:allow )?(?:minigame )?(?:d100|assist)(?: assist| minigames?)?(?: (on|off))?$/,
    build: (match) => d100Rule(match),
  },
];

/** Match one charter launch or standing-order phrase from normalized post-prefix words. */
export function resolvePybotOrderWords(words: string, state: GameState): Resolved | null {
  for (const { pattern, build } of [...LAUNCH_RULES, ...ORDER_RULES]) {
    const match = pattern.exec(words);
    if (match) return build(match, state);
  }
  return null;
}
