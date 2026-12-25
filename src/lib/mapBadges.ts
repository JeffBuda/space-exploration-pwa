import { bodyNameOf, bodySystemId, earnedProfitSharePct } from '@/engine/colony';
import { contractTitle } from '@/engine/contractEngine';
import { getDeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord, HackBotStatus } from '@/engine/hackBot.types';
import { hackBotsOf } from '@/engine/hackBotFleet';
import {
  HACK_BREACH_CHANCE_PERCENT,
  HACK_BREACH_COST_CREDITS,
  freightersHere,
} from '@/engine/hackBreach';
import { formatCredits, formatDuration } from '@/lib/game';
import { lookup } from '@/lib/records';

/** What a star carries that the player should see without opening anything. */
export type MapBadgeKind = 'delivery' | 'colony' | 'bot' | 'freighter';

export type MapBadgeTone = 'info' | 'success' | 'warning' | 'danger';

export interface MapBadge {
  readonly kind: MapBadgeKind;
  /** The most pressing tone among the items behind the badge. */
  readonly tone: MapBadgeTone;
  /** Items behind the badge: deliveries due, colonies, hacked bots, freighters. */
  readonly count: number;
  /** "2 deliveries due": the badge in words, for the star's accessible description. */
  readonly summary: string;
  /** One line per item, for the telemetry card. */
  readonly lines: readonly string[];
}

export type MapBadges = Readonly<Record<string, readonly MapBadge[]>>;

/** Badges in the order they sit on a star, left to right. */
export const MAP_BADGE_ORDER: readonly MapBadgeKind[] = ['delivery', 'colony', 'bot', 'freighter'];

/** What each kind is called in the map key and the telemetry card. */
export const MAP_BADGE_LABELS: Readonly<Record<MapBadgeKind, string>> = {
  delivery: 'Delivery due',
  colony: 'Mining colony',
  bot: 'Hacked bot',
  freighter: 'Freighter to breach',
};

const NOUNS: Readonly<Record<MapBadgeKind, readonly [string, string]>> = {
  delivery: ['delivery due', 'deliveries due'],
  colony: ['colony', 'colonies'],
  bot: ['hacked bot', 'hacked bots'],
  freighter: ['freighter to breach', 'freighters to breach'],
};

/** A timed contract with this long left reads as urgent. */
const URGENT_SECONDS = 600;

const TONE_RANK: Readonly<Record<MapBadgeTone, number>> = {
  info: 0,
  success: 1,
  warning: 2,
  danger: 3,
};

interface BadgeItem {
  readonly nodeId: string;
  readonly kind: MapBadgeKind;
  readonly tone: MapBadgeTone;
  readonly line: string;
}

function deliveryTone(state: GameState, contract: ActiveContract): MapBadgeTone {
  const left = contract.remainingSeconds;
  if (left !== null && left <= 0) return 'danger';
  if (getDeliveryBlocker(state, contract) === null) return 'success';
  return left !== null && left <= URGENT_SECONDS ? 'warning' : 'info';
}

function deliveryLine(state: GameState, contract: ActiveContract): string {
  const left = contract.remainingSeconds;
  const when =
    left === null ? 'no deadline' : `${formatDuration(Math.max(0, Math.ceil(left)))} left`;
  const ready = getDeliveryBlocker(state, contract) === null ? ' · ready to hand in' : '';
  return `Deliver ${contractTitle(contract)} · ${when}${ready}`;
}

function deliveryItems(state: GameState): readonly BadgeItem[] {
  return state.activeContracts.map((contract) => ({
    nodeId: contract.destinationSystemId,
    kind: 'delivery',
    tone: deliveryTone(state, contract),
    line: deliveryLine(state, contract),
  }));
}

function colonyItems(state: GameState): readonly BadgeItem[] {
  const active = state.colonies.flatMap((colony): BadgeItem[] => {
    const nodeId = bodySystemId(state, colony.bodyId);
    if (nodeId === undefined) return [];
    const earned = `${formatCredits(colony.totalProfitCr)} CR earned`;
    const line = `${bodyNameOf(state, colony.bodyId)} · ${colony.profitSharePct}% share · ${earned}`;
    return [{ nodeId, kind: 'colony', tone: 'success', line }];
  });
  const building = state.colonyEstablishments.flatMap((build): BadgeItem[] => {
    const nodeId = bodySystemId(state, build.bodyId);
    if (nodeId === undefined) return [];
    const share = earnedProfitSharePct(build.progressSeconds);
    const line = `${bodyNameOf(state, build.bodyId)} · building · ${share}% share so far`;
    return [{ nodeId, kind: 'colony', tone: 'warning', line }];
  });
  return [...active, ...building];
}

const BOT_TONE: Readonly<Record<HackBotStatus, MapBadgeTone>> = {
  ACTIVE: 'success',
  IDLE: 'warning',
  FAULT: 'danger',
};

const BOT_STATUS_WORDS: Readonly<Record<HackBotStatus, string>> = {
  ACTIVE: 'running',
  IDLE: 'idle',
  FAULT: 'stopped on a fault',
};

function botLine(bot: HackBotRecord): string {
  const where = bot.leg === null ? 'docked' : 'flying in';
  const hold = bot.cargo === null ? 'empty hold' : `${bot.cargo.qty} ${bot.cargo.symbol} aboard`;
  return `${bot.name} · ${BOT_STATUS_WORDS[bot.status]} · ${where} · ${hold}`;
}

/** A hacked freighter sits at the port it is docked at, or at the port it is flying to. */
function botItems(state: GameState): readonly BadgeItem[] {
  return hackBotsOf(state)
    .filter((bot) => bot.hijacked)
    .map((bot) => ({
      nodeId: bot.leg === null ? bot.nodeId : bot.leg.toNodeId,
      kind: 'bot',
      tone: BOT_TONE[bot.status],
      line: botLine(bot),
    }));
}

/** Only a freighter docked where the ship is can be seen, so only the ship's own star shows one. */
function freighterItems(state: GameState): readonly BadgeItem[] {
  return freightersHere(state)
    .filter((bot) => !bot.hijacked)
    .map((bot) => ({
      nodeId: state.currentLocationId,
      kind: 'freighter',
      tone: 'warning',
      line: `${(bot.breachAttempts ?? 0) > 0 ? 'The breach failed; a' : 'A'} freighter is drifting here · breach ${formatCredits(HACK_BREACH_COST_CREDITS)} CR, ${HACK_BREACH_CHANCE_PERCENT}% to succeed`,
    }));
}

function worstTone(items: readonly BadgeItem[]): MapBadgeTone {
  return items.reduce<MapBadgeTone>(
    (worst, item) => (TONE_RANK[item.tone] > TONE_RANK[worst] ? item.tone : worst),
    'info'
  );
}

function badgeOf(kind: MapBadgeKind, items: readonly BadgeItem[]): MapBadge {
  const [one, many] = NOUNS[kind];
  return {
    kind,
    tone: worstTone(items),
    count: items.length,
    summary: `${items.length} ${items.length === 1 ? one : many}`,
    lines: items.map((item) => item.line),
  };
}

/**
 * The badges to draw on the stars the map shows: contract deliveries due, mining colonies (built
 * or being built), hacked freighters, and an unhacked freighter drifting at the ship's own star.
 * An item at a star the map does not show is left out, so no badge names a system the player has
 * not charted.
 */
export function buildMapBadges(
  state: GameState,
  shown: Readonly<Record<string, unknown>>
): MapBadges {
  const items = [
    ...deliveryItems(state),
    ...colonyItems(state),
    ...botItems(state),
    ...freighterItems(state),
  ].filter((item) => lookup(shown, item.nodeId) !== undefined);
  const nodeIds = [...new Set(items.map((item) => item.nodeId))];
  return Object.fromEntries(
    nodeIds.map((nodeId) => [
      nodeId,
      MAP_BADGE_ORDER.flatMap((kind) => {
        const here = items.filter((item) => item.nodeId === nodeId && item.kind === kind);
        return here.length > 0 ? [badgeOf(kind, here)] : [];
      }),
    ])
  );
}

/** Which kinds appear anywhere on the map, in key order. */
export function badgeKindsOf(badges: MapBadges): readonly MapBadgeKind[] {
  const present = new Set(Object.values(badges).flatMap((list) => list.map((badge) => badge.kind)));
  return MAP_BADGE_ORDER.filter((kind) => present.has(kind));
}

/** A star's badges as one phrase, for its accessible description. */
export function badgeSummaryOf(badges: readonly MapBadge[] | undefined): string {
  return badges?.map((badge) => badge.summary).join(', ') ?? '';
}
