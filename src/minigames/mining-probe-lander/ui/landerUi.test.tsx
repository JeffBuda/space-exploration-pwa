import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameLog } from '@/engine/minigames/minigame.types';
import { replay } from '@/engine/minigames/replay';
import { createFakeFrames } from '@/test/fakeFrames';
import { landerConfigFor } from '../config';
import { LANDER_SIM } from '../sim';
import { LANDER_UI } from './landerUi';

const KEY = 'lander-ui::MINING_PROBE_LANDER::b|Unsafe|moon::1';
/** Slightly over one 60 Hz step, so float rounding never costs a step. */
const FRAME_MS = 17;

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <LANDER_UI.Container
      kind="MINING_PROBE_LANDER"
      runKey={KEY}
      dispatch={dispatch}
      frames={frames}
      bodyName="Landau c-1"
      safety="Unsafe"
    />
  );
  const play = (count: number, from = 0) =>
    act(() => {
      for (let i = 0; i <= count; i += 1) frames.emit(from + i * FRAME_MS);
    });
  return { dispatch, play };
}

function submittedLog(dispatch: ReturnType<typeof vi.fn<GameDispatch>>): MinigameLog {
  const [action] = dispatch.mock.calls[0];
  if (action.type !== 'MINIGAME_SUBMIT') throw new Error(`unexpected action ${action.type}`);
  return action.payload.log;
}

describe('the Mining Probe Lander on the host', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  it('opens on the briefing, holds the clock, and starts it on Start Landing', async () => {
    const { dispatch, play } = setup();
    expect(screen.getByRole('button', { name: 'Start Landing' })).toBeInTheDocument();
    play(2000);
    expect(dispatch).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Start Landing' }));
    expect(screen.queryByRole('button', { name: 'Start Landing' })).not.toBeInTheDocument();
  });

  it('submits the flight itself the moment it ends: no Continue tap stands between the crash and the reducer', async () => {
    const { dispatch, play } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Start Landing' }));
    play(2000);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
    const verdict = replay(LANDER_SIM, landerConfigFor(KEY), submittedLog(dispatch));
    expect(verdict.won).toBe(false);
  });

  it('submits once, however many frames follow the finish', async () => {
    const { dispatch, play } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Start Landing' }));
    play(2000);
    play(500, 2000 * FRAME_MS);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });
});
