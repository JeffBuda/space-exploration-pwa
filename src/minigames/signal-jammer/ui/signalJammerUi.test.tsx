import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { replay } from '@/engine/minigames/replay';
import { jammerConfigFor } from '../config';
import { SIGNAL_JAMMER_SIM } from '../sim';
import { SIGNAL_JAMMER_UI } from './signalJammerUi';
import { FRAME_MS, mountMinigameUi, submittedLog } from '@/test/minigameHarness';

const KEY = 'container::jammer::1';

describe('the Signal Jammer on the host', () => {
  it('shows the seeded carrier and the full window before the first frame', () => {
    mountMinigameUi(SIGNAL_JAMMER_UI, KEY, '', 'Safe');
    const { wave } = jammerConfigFor(KEY);
    expect(
      screen.getByText(`Red: ${wave.frequencyTenths / 10} Hz · ${wave.periodMs} ms`)
    ).toBeInTheDocument();
    expect(screen.getByText('10.0s')).toBeInTheDocument();
  });

  it('counts the window down from the run, one fixed step at a time', () => {
    const { play } = mountMinigameUi(SIGNAL_JAMMER_UI, KEY, '', 'Safe');
    play(60);
    expect(screen.getByText('9.0s')).toBeInTheDocument();
  });

  it('submits nothing while the run is live, then submits a losing log when time runs out', () => {
    const { dispatch, play } = mountMinigameUi(SIGNAL_JAMMER_UI, KEY, '', 'Safe');
    play(30);
    expect(dispatch).not.toHaveBeenCalled();
    play(700, 30 * FRAME_MS);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const verdict = replay(SIGNAL_JAMMER_SIM, jammerConfigFor(KEY), submittedLog(dispatch));
    expect(verdict.won).toBe(false);
  });

  it('tuning onto the carrier submits a winning log with the logged inputs', () => {
    const { dispatch, play } = mountMinigameUi(SIGNAL_JAMMER_UI, KEY, '', 'Safe');
    const { wave } = jammerConfigFor(KEY);
    play(2);
    const freq = screen.getByRole('slider', { name: 'Jammer frequency' });
    const period = screen.getByRole('slider', { name: 'Jammer period' });
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      setValue?.call(freq, String(wave.frequencyTenths / 10));
      fireEvent.input(freq);
    });
    act(() => {
      setValue?.call(period, String(wave.periodMs));
      fireEvent.input(period);
    });
    play(10, 2 * FRAME_MS);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const log = submittedLog(dispatch);
    // Both slider moves landed before the next step, so the last input at that step wins.
    expect(log.events).toEqual([{ step: 2, input: [wave.frequencyTenths, wave.periodMs] }]);
    expect(replay(SIGNAL_JAMMER_SIM, jammerConfigFor(KEY), log).won).toBe(true);
  });
});
