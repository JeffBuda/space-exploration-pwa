import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import { HACK_BREACH_COST_CREDITS, canAffordBreach, freightersHere } from '@/engine/hackBreach';
import type { HackBotEncounterBannerProps } from '@/components/screens/HackBotEncounterBanner';

/** The freighters docked at the ship's node, with the breach the player can make on each. */
export function buildHackEncounterProps(
  state: GameState,
  dispatch: GameDispatch
): HackBotEncounterBannerProps {
  return {
    bots: freightersHere(state),
    breach: { costCredits: HACK_BREACH_COST_CREDITS, affordable: canAffordBreach(state) },
    onBreach: (botId) => dispatch({ type: 'HACK_BOT_BREACH', payload: { botId } }),
  };
}
