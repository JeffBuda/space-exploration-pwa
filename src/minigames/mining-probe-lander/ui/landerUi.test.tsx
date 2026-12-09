import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { replay } from '@/engine/minigames/replay';
import { landerConfigFor } from '../config';
import { LANDER_SIM } from '../sim';
import { LANDER_UI } from './landerUi';
import { FRAME_MS, mountMinigameUi, submittedLog } from '@/test/minigameHarness';

const KEY = 'lander-ui::MINING_PROBE_LANDER::b|Unsafe|moon::1';

describe('the Mining Probe Lander on the host', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  it('opens on the briefing, holds the clock, and starts it on Start Landing', async () => {
    const { dispatch, play } = mountMinigameUi(
      LANDER_UI,
      KEY,
      'Landau c-1',
      'Unsafe',
      'MINING_PROBE_LANDER'
    );
    expect(screen.getByRole('button', { name: 'Start Landing' })).toBeInTheDocument();
    play(2000);
    expect(dispatch).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Start Landing' }));
    expect(screen.queryByRole('button', { name: 'Start Landing' })).not.toBeInTheDocument();
  });

  it('submits the flight itself the moment it ends: no Continue tap stands between the crash and the reducer', async () => {
    const { dispatch, play } = mountMinigameUi(
      LANDER_UI,
      KEY,
      'Landau c-1',
      'Unsafe',
      'MINING_PROBE_LANDER'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start Landing' }));
    play(2000);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
    const verdict = replay(LANDER_SIM, landerConfigFor(KEY), submittedLog(dispatch));
    expect(verdict.won).toBe(false);
  });

  it('submits once, however many frames follow the finish', async () => {
    const { dispatch, play } = mountMinigameUi(
      LANDER_UI,
      KEY,
      'Landau c-1',
      'Unsafe',
      'MINING_PROBE_LANDER'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start Landing' }));
    play(2000);
    play(500, 2000 * FRAME_MS);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });
});
