import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { createFakeFrames } from '@/test/fakeFrames';
import { CORE_IGNITION_MAX_STEPS } from '../sim';
import { CORE_IGNITION_UI } from './coreIgnitionUi';

const FRAME_MS = 17;

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <CORE_IGNITION_UI.Container
      kind="CORE_IGNITION"
      runKey="container::core-ignition::1"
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

describe('Core Ignition on the host', () => {
  it('plays at mount with no briefing overlay, window countdown showing', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Start Ignition' })).not.toBeInTheDocument();
    expect(screen.getByText('MK-IV Tokamak')).toBeInTheDocument();
    expect(screen.getByText('20.0s')).toBeInTheDocument();
  });

  it('moves the plasma gauge when the RF heater is pressed', () => {
    const { play } = setup();
    play(0);
    expect(screen.getByText('44%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /rf heater/i }));
    play(60);
    expect(screen.getByText('54%')).toBeInTheDocument();
  });

  it('ends the run with a timeout banner when the window closes', () => {
    const { dispatch, play } = setup();
    play(CORE_IGNITION_MAX_STEPS + 5);
    expect(screen.getByRole('status')).toHaveTextContent('Window Expired');
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'MINIGAME_SUBMIT' }));
  });

  it('offers Flip a Quark, never an abort, in its dock', () => {
    render(<CORE_IGNITION_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Flip a Quark/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /abort/i })).not.toBeInTheDocument();
  });

  it('supplies the shared stage shell its instructions and result summary', () => {
    const descriptor = CORE_IGNITION_UI.useInstructionsFor({
      runKey: 'container::core-ignition::1',
      bodyName: '',
      safety: 'Safe',
      stakes: '',
    });
    expect(descriptor?.title).toBe('Core Ignition');
    expect(descriptor?.body.join(' ')).toMatch(/banked the burn target/);
    const lines = CORE_IGNITION_UI.summarizeHeld({
      result: { kind: 'CORE_IGNITION', context: '', won: true, finalMode: 'WON' },
      outcome: { finalState: { burnSteps: 300 } },
    });
    expect(lines).toEqual(['Burn banked: 5.0s of 5.0s target.']);
  });
});
