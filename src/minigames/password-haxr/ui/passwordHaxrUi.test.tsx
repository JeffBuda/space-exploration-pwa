import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameLog } from '@/engine/minigames/minigame.types';
import { replay } from '@/engine/minigames/replay';
import { createFakeFrames } from '@/test/fakeFrames';
import { haxrConfigFor } from '../config';
import { PASSWORD_HAXR_SIM } from '../sim';
import { letterOf } from './haxrView';
import { PASSWORD_HAXR_UI } from './passwordHaxrUi';

const KEY = 'container::password-haxr::1';
/** Slightly over one 60 Hz step, so float rounding never costs a step. */
const FRAME_MS = 17;
const CODE = haxrConfigFor(KEY).code;

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <PASSWORD_HAXR_UI.Container
      kind="PASSWORD_HAXR"
      runKey={KEY}
      dispatch={dispatch}
      frames={frames}
      bodyName=""
      safety="Safe"
    />
  );
  const play = (count: number) =>
    act(() => {
      for (let i = 0; i <= count; i += 1) frames.emit(i * FRAME_MS);
    });
  return { dispatch, play };
}

const guess = (char: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Guess ${char}` }));
};

function submittedLog(dispatch: ReturnType<typeof vi.fn<GameDispatch>>): MinigameLog {
  const [action] = dispatch.mock.calls[0];
  if (action.type !== 'MINIGAME_SUBMIT') throw new Error(`unexpected action ${action.type}`);
  return action.payload.log;
}

describe('Password Haxr on the host', () => {
  it('plays at mount with no briefing overlay; the TTL countdown runs', () => {
    const { play } = setup();
    expect(screen.queryByRole('button', { name: 'Start Breach' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guess A' })).toBeEnabled();
    play(60);
    expect(screen.getByText('TTL 39.0s')).toBeInTheDocument();
  });

  it('locks a keypad hit into the active slot and says so', () => {
    const { play } = setup();
    play(1);
    guess(letterOf(CODE[0]));
    play(8);
    expect(screen.getByText(/^Locked .* in slot 1\. 5 to go\.$/)).toBeInTheDocument();
    expect(screen.getByText('Slots cracked (1/6)')).toBeInTheDocument();
  });

  it('rules out a miss, keeps the slot, and disables its key', () => {
    const { play } = setup();
    const miss = letterOf((CODE[0] + 1) % 26);
    play(1);
    guess(miss);
    play(8);
    expect(screen.getByRole('button', { name: `${miss}, ruled out` })).toBeDisabled();
    expect(screen.getByText('Misses 1')).toBeInTheDocument();
    expect(screen.getByText('Active slot 1 of 6')).toBeInTheDocument();
  });

  it('takes typed letters too', () => {
    const { play } = setup();
    play(1);
    fireEvent.keyDown(window, { key: letterOf(CODE[0]).toLowerCase() });
    play(8);
    expect(screen.getByText('Active slot 2 of 6')).toBeInTheDocument();
  });

  it('submits a log the reducer judges as a win when the whole code is cracked', () => {
    const { dispatch, play } = setup();
    play(1);
    CODE.forEach((letter, slot) => {
      guess(letterOf(letter));
      play(slot + 3);
    });
    expect(dispatch).toHaveBeenCalledTimes(1);
    const verdict = replay(PASSWORD_HAXR_SIM, haxrConfigFor(KEY), submittedLog(dispatch));
    expect(verdict).toMatchObject({ won: true, finalMode: 'BREACHED' });
  });

  it('submits a losing log when the cipher expires, and reveals the code', () => {
    const { dispatch, play } = setup();
    play(2500);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'MINIGAME_SUBMIT' }));
    expect(replay(PASSWORD_HAXR_SIM, haxrConfigFor(KEY), submittedLog(dispatch)).won).toBe(false);
    expect(screen.getByText('EXPIRED')).toBeInTheDocument();
    expect(screen.getByText(`Slot 1 of 6: it was ${letterOf(CODE[0])}`)).toBeInTheDocument();
  });

  it('offers Flip a Quark in its dock', () => {
    render(<PASSWORD_HAXR_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Flip a Quark/ })).toBeInTheDocument();
  });

  it('supplies the shared stage shell its instructions and result summary', () => {
    const descriptor = PASSWORD_HAXR_UI.useInstructionsFor({
      runKey: KEY,
      bodyName: '',
      safety: 'Safe',
      stakes: '',
    });
    expect(descriptor?.title).toBe('Password Haxr');
    expect(descriptor?.stakes).toBe('Fail, and you stay docked.');
    expect(descriptor?.body.join(' ')).toContain('40 s');
    const lines = PASSWORD_HAXR_UI.summarizeHeld({
      result: { kind: 'PASSWORD_HAXR', context: '', won: true, finalMode: 'BREACHED' },
      outcome: { finalState: { cursor: 6 } },
    });
    expect(lines).toEqual(['Slots cracked: 6 of 6.']);
  });
});
