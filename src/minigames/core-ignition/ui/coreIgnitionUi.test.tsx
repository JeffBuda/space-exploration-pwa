import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

async function start() {
  await userEvent.click(screen.getByRole('button', { name: 'Start Ignition' }));
}

describe('Core Ignition on the host', () => {
  it('opens on the briefing and holds the reactor until it is started', async () => {
    setup();
    expect(screen.queryByText('Fusion Containment Trim')).not.toBeInTheDocument();
    await start();
    expect(screen.getByText('Fusion Containment Trim')).toBeInTheDocument();
  });

  it('moves the plasma gauge when the RF heater is pressed', async () => {
    const { play } = setup();
    await start();
    play(0);
    expect(screen.getByText('44%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /rf heater/i }));
    play(60);
    expect(screen.getByText('54%')).toBeInTheDocument();
  });

  it('ends the run with a timeout banner when the window closes', async () => {
    const { dispatch, play } = setup();
    await start();
    play(CORE_IGNITION_MAX_STEPS + 5);
    expect(screen.getByRole('status')).toHaveTextContent('Window Expired');
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'MINIGAME_SUBMIT' }));
  });

  it('offers the d100 skip in its dock', () => {
    render(<CORE_IGNITION_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Roll d100 instead/ })).toBeInTheDocument();
  });
});
