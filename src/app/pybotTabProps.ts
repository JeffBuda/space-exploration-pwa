import type { GameState } from '@/engine/gameStateMachine';
import type { GameDispatch, PyBotJsonObject } from '@/engine/gameStateMachine.types';
import type { PyBotTabProps } from '@/components/layout/drawer/PyBotTab';
import { seedPyBotRng } from '@/lib/pybotRuntime';

/** Maps the PyBot drawer tab's controls onto the engine's PyBot actions. */
export function buildPyBotTabProps(
  state: GameState,
  dispatch?: GameDispatch
): Required<PyBotTabProps> {
  return {
    state,
    onActivate: (script) =>
      dispatch?.({
        type: 'PYBOT_ACTIVATE',
        payload: {
          scriptId: script.id,
          scriptName: script.name,
          source: script.source,
          languageVersion: script.languageVersion,
          initialMemory: script.initialMemory,
          rng: seedPyBotRng(state.originalSeed),
        },
      }),
    onPatchMemory: (patch: PyBotJsonObject) =>
      dispatch?.({ type: 'PYBOT_PATCH_MEMORY', payload: { patch } }),
    onDeactivate: () => dispatch?.({ type: 'PYBOT_DEACTIVATE' }),
    onPause: () => dispatch?.({ type: 'PYBOT_PAUSE' }),
    onResume: () => dispatch?.({ type: 'PYBOT_RESUME' }),
    onResetMemory: () => dispatch?.({ type: 'PYBOT_RESET_MEMORY' }),
  };
}
