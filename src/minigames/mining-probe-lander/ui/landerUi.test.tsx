import { render, screen } from '@testing-library/react';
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

  it('plays at mount: no briefing overlay, no Start button, flight countdown showing', () => {
    mountMinigameUi(LANDER_UI, KEY, 'Landau c-1', 'Unsafe', 'MINING_PROBE_LANDER');
    expect(screen.queryByRole('button', { name: 'Start Landing' })).not.toBeInTheDocument();
    expect(screen.getByText('Flight time left')).toBeInTheDocument();
    expect(screen.getByText('120.0s')).toBeInTheDocument();
  });

  it('runs the clock from mount and submits the flight itself the moment it ends', () => {
    const { dispatch, play } = mountMinigameUi(
      LANDER_UI,
      KEY,
      'Landau c-1',
      'Unsafe',
      'MINING_PROBE_LANDER'
    );
    play(2000);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
    const verdict = replay(LANDER_SIM, landerConfigFor(KEY), submittedLog(dispatch));
    expect(verdict.won).toBe(false);
  });

  it('submits once, however many frames follow the finish', () => {
    const { dispatch, play } = mountMinigameUi(
      LANDER_UI,
      KEY,
      'Landau c-1',
      'Unsafe',
      'MINING_PROBE_LANDER'
    );
    play(2000);
    play(500, 2000 * FRAME_MS);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('offers Flip a Quark and no abort anywhere in its dock', () => {
    render(<LANDER_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Flip a Quark/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abort Landing' })).not.toBeInTheDocument();
  });

  it('supplies the shared stage shell its instructions and result summary', () => {
    const descriptor = LANDER_UI.useInstructionsFor({
      runKey: KEY,
      bodyName: 'Landau c-1',
      safety: 'Unsafe',
      stakes: '',
    });
    expect(descriptor?.title).toBe('Land on Landau c-1');
    expect(descriptor?.stakes).toContain('10 energy');
    expect(descriptor?.body.join(' ')).toMatch(/flat green pad/);
    const wonLines = LANDER_UI.summarizeHeld({
      result: { kind: 'MINING_PROBE_LANDER', context: '', won: true, finalMode: 'LANDED' },
      outcome: { finalState: { vx: 500, vy: 2000 } },
    });
    expect(wonLines).toEqual(['Touchdown at 2.0 m/s down, 0.5 m/s drift.']);
    const lostLines = LANDER_UI.summarizeHeld({
      result: { kind: 'MINING_PROBE_LANDER', context: '', won: false, finalMode: 'CRASHED_IMPACT' },
      outcome: {},
    });
    expect(lostLines).toEqual(['Vertical descent speed was too high on contact.']);
  });
});
