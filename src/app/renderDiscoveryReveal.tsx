import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import { DiscoveryReveal } from '@/components/game/DiscoveryReveal';
import { buildRevealView } from '@/app/discoveryView';

/** The first-discovery takeover, shown for the pending `lastDiscovery` outside the victory screen. */
export function renderDiscoveryReveal(
  state: GameState,
  dispatch: GameDispatch,
  openCodex: () => void
): React.ReactNode {
  const card = state.gamePhase === 'CODEX_VICTORY' ? null : buildRevealView(state);
  if (!card) return null;
  const acknowledge = () => dispatch({ type: 'ACK_DISCOVERY' });
  return (
    <DiscoveryReveal
      card={card}
      onKeepMining={acknowledge}
      onViewCodex={() => {
        acknowledge();
        openCodex();
      }}
    />
  );
}
