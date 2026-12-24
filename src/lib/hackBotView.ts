/**
 * How the Hacked Bots tab and StarBot word a hacked freighter. Ports are named only once the ship
 * has revealed them, so no view leaks a system the star map does not show.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord, HackBotSettlement } from '@/engine/hackBot.types';
import { systemNameOf } from './copilotPlanSupport';

export const UNMAPPED_PORT = 'a port you have not mapped';

/** What each settlement means to the player, as its control shows it. */
export const HACK_SETTLEMENT_LABELS: Readonly<Record<HackBotSettlement, string>> = {
  dummy: 'Bot keeps it',
  skim: 'Skim profit',
  player: 'My account',
};

/** A port's name once the ship has revealed it, otherwise a phrase that names nothing. */
export function hackBotPlaceLabel(state: GameState, nodeId: string): string {
  return state.revealedNodeIds.includes(nodeId) ? systemNameOf(state, nodeId) : UNMAPPED_PORT;
}

/** Where a freighter is: docked at a port, or flying to the next one. */
export function hackBotWhereText(
  bot: Pick<HackBotRecord, 'nodeId' | 'leg'>,
  placeLabel: (nodeId: string) => string
): string {
  return bot.leg === null
    ? `Docked at ${placeLabel(bot.nodeId)}`
    : `Flying to ${placeLabel(bot.leg.toNodeId)}`;
}

/** What the hold carries. */
export function hackBotHoldText(bot: Pick<HackBotRecord, 'cargo'>): string {
  return bot.cargo === null ? 'Empty hold' : `${String(bot.cargo.qty)} ${bot.cargo.symbol} aboard`;
}

/** The hacked freighters stopped on a fault, which the Hacked Bots tab counts in its badge. */
export function faultedHackBotCount(
  bots: readonly Pick<HackBotRecord, 'hijacked' | 'status'>[]
): number {
  return bots.filter((bot) => bot.hijacked && bot.status === 'FAULT').length;
}
