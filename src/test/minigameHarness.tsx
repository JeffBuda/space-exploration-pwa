import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameKind, MinigameLog } from '@/engine/minigames/minigame.types';
import type { MinigameUi } from '@/minigames/host/hostTypes';
import { createFakeFrames } from './fakeFrames';

/** Slightly over one 60 Hz step, so float rounding never costs a step. */
export const FRAME_MS = 17;

/** Renders a minigame's Container over a hand-driven frame clock. */
export function mountMinigameUi(
  ui: MinigameUi,
  runKey: string,
  bodyName: string,
  safety: 'Safe' | 'Unsafe',
  kind: MinigameKind = 'SIGNAL_JAMMER'
) {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <ui.Container
      kind={kind}
      runKey={runKey}
      dispatch={dispatch}
      frames={frames}
      bodyName={bodyName}
      safety={safety}
    />
  );
  const play = (count: number, from = 0) =>
    act(() => {
      for (let i = 0; i <= count; i += 1) frames.emit(from + i * FRAME_MS);
    });
  return { dispatch, play };
}

/** The log of the first submitted attempt, or throws when nothing was submitted. */
export function submittedLog(dispatch: ReturnType<typeof vi.fn<GameDispatch>>): MinigameLog {
  const [action] = dispatch.mock.calls[0];
  if (action.type !== 'MINIGAME_SUBMIT') throw new Error(`unexpected action ${action.type}`);
  return action.payload.log;
}
