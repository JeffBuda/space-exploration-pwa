import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import { HACK_BREACH_COST_CREDITS, canAffordBreach, freightersHere } from '@/engine/hackBreach';
import type { HackBotTileProps } from '@/components/screens/SpaceportWelcomeScreen';

/** The Hack Bot tile of the spaceport hub: the first unhacked freighter docked at the ship's node, if any. */
export function buildHackBotTile(
  state: GameState,
  dispatch: GameDispatch
): HackBotTileProps | undefined {
  const target = freightersHere(state).find((bot) => !bot.hijacked);
  if (target === undefined) return undefined;
  return {
    botName: target.name,
    costCredits: HACK_BREACH_COST_CREDITS,
    affordable: canAffordBreach(state),
    retry: (target.breachAttempts ?? 0) > 0,
    onBreach: () => dispatch({ type: 'HACK_BOT_BREACH', payload: { botId: target.id } }),
  };
}
