import type { GameState } from '@/engine/gameStateMachine';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { autopylotHudView, type AutoPylotHudModel } from '@/lib/autopylotHud';

/**
 * The AutoPylot HUD row's model for this state, or undefined when no run is active. Its buttons
 * dispatch the engine's pause, resume and deactivate actions; the row never changes state itself.
 */
export function buildAutopylotHud(
  state: Readonly<GameState>,
  dispatch: GameDispatch | undefined,
  openPyBotTab?: () => void
): AutoPylotHudModel | undefined {
  const view = autopylotHudView(state.pybot);
  if (view === null) return undefined;
  return {
    view,
    onPause: () => dispatch?.({ type: 'PYBOT_PAUSE' }),
    onResume: () => dispatch?.({ type: 'PYBOT_RESUME' }),
    onQuit: () => dispatch?.({ type: 'PYBOT_DEACTIVATE' }),
    onOpenPyBotTab: openPyBotTab,
  };
}
