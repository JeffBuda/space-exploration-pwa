import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameLog } from '@/engine/minigames/minigame.types';
import { replay } from '@/engine/minigames/replay';
import { jammerConfigFor } from '../config';
import { SIGNAL_JAMMER_SIM } from '../sim';
import { createFakeFrames } from '@/test/fakeFrames';
import { SIGNAL_JAMMER_UI } from './signalJammerUi';

const KEY = 'container::jammer::1';
/** Slightly over one 60 Hz step, so float rounding never costs a step. */
const FRAME_MS = 17;

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <SIGNAL_JAMMER_UI.Container
      kind="SIGNAL_JAMMER"
      runKey={KEY}
      dispatch={dispatch}
      frames={frames}
      bodyName=""
      safety="Safe"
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

describe('the Signal Jammer on the host', () => {
  it('shows the seeded carrier and the full window before the first frame', () => {
    setup();
    const { wave } = jammerConfigFor(KEY);
    expect(
      screen.getByText(`Red: ${wave.frequencyTenths / 10} Hz · ${wave.amplitudePercent}% amplitude`)
    ).toBeInTheDocument();
    expect(screen.getByText('10.0s')).toBeInTheDocument();
  });

  it('counts the window down from the run, one fixed step at a time', () => {
    const { play } = setup();
    play(60);
    expect(screen.getByText('9.0s')).toBeInTheDocument();
  });

  it('submits nothing while the run is live, then submits a losing log when time runs out', () => {
    const { dispatch, play } = setup();
    play(30);
    expect(dispatch).not.toHaveBeenCalled();
    play(700, 30 * FRAME_MS);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const verdict = replay(SIGNAL_JAMMER_SIM, jammerConfigFor(KEY), submittedLog(dispatch));
    expect(verdict.won).toBe(false);
  });

  it('tuning onto the carrier submits a winning log with the logged inputs', () => {
    const { dispatch, play } = setup();
    const { wave } = jammerConfigFor(KEY);
    play(2);
    const freq = screen.getByRole('slider', { name: 'Jammer frequency' });
    const amplitude = screen.getByRole('slider', { name: 'Jammer amplitude' });
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      setValue?.call(freq, String(wave.frequencyTenths / 10));
      fireEvent.input(freq);
    });
    act(() => {
      setValue?.call(amplitude, String(wave.amplitudePercent));
      fireEvent.input(amplitude);
    });
    play(10, 2 * FRAME_MS);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const log = submittedLog(dispatch);
    // Both slider moves landed before the next step, so the last input at that step wins.
    expect(log.events).toEqual([{ step: 2, input: [wave.frequencyTenths, wave.amplitudePercent] }]);
    expect(replay(SIGNAL_JAMMER_SIM, jammerConfigFor(KEY), log).won).toBe(true);
  });
});
