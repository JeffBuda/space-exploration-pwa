import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { createFakeFrames } from '@/test/fakeFrames';
import { SOLDIERING_CIRCUIT_UI } from './soldieringCircuitUi';

const FRAME_MS = 17;
const WINDOW_FRAMES = 1100;

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <SOLDIERING_CIRCUIT_UI.Container
      kind="SOLDIERING_CIRCUIT"
      runKey="container::soldiering-circuit::1"
      dispatch={dispatch}
      frames={frames}
      bodyName=""
      safety="Safe"
    />
  );
  let clock = 0;
  const play = (count: number) =>
    act(() => {
      for (let i = 0; i <= count; i += 1) {
        clock += FRAME_MS;
        frames.emit(clock);
      }
    });
  return { dispatch, play };
}

describe('Soldiering on the host', () => {
  it('shows the starting gates before the first frame', () => {
    setup();
    expect(screen.getByRole('button', { name: /gate g1: bus a/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /gate g2: bus b/i })).toBeInTheDocument();
  });

  it('swings a junction once the clock runs', () => {
    const { play } = setup();
    play(2);
    fireEvent.click(screen.getByRole('button', { name: /gate g2/i }));
    play(4);
    expect(screen.getByRole('button', { name: /gate g2: bus a/i })).toBeInTheDocument();
  });

  it('locks the circuit and lights SINK once G2 to G4 are on BUS A', () => {
    const { play } = setup();
    play(2);
    fireEvent.click(screen.getByRole('button', { name: /gate g2/i }));
    play(2);
    fireEvent.click(screen.getByRole('button', { name: /gate g3/i }));
    play(2);
    fireEvent.click(screen.getByRole('button', { name: /gate g4/i }));
    play(4);
    expect(screen.getByRole('status')).toHaveTextContent('Continuity locked');
    expect(screen.getByText('SINK')).toBeInTheDocument();
  });

  it('reports a ground fault when G1 is swung onto the ground branch', () => {
    const { play } = setup();
    play(2);
    fireEvent.click(screen.getByRole('button', { name: /gate g1/i }));
    play(4);
    expect(screen.getByRole('status')).toHaveTextContent('Ground fault');
  });

  it('submits the log when the window closes with no swings', () => {
    const { dispatch, play } = setup();
    play(WINDOW_FRAMES);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'MINIGAME_SUBMIT' }));
  });

  it('offers the d100 skip in its dock', () => {
    render(<SOLDIERING_CIRCUIT_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Roll d100 instead/ })).toBeInTheDocument();
  });
});
