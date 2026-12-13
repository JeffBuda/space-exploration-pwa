import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { createFakeFrames } from '@/test/fakeFrames';
import { MINIGAME_UIS } from '@/minigames/ui.index';
import { cargoSnagConfigFor } from '../config';
import { CARGO_SNAG_UI } from './cargoSnagUi';

const FRAME_MS = 17;
/** The host redraws its HUD every six steps, so six frames let a tap show on screen. */
const HUD_FRAMES = 6;
const RUN_KEY = 'container::cargo-snag::1';

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <CARGO_SNAG_UI.Container
      kind="CARGO_SNAG"
      runKey={RUN_KEY}
      dispatch={dispatch}
      frames={frames}
      bodyName=""
      safety="Safe"
    />
  );
  let now = 0;
  const play = (count: number) =>
    act(() => {
      for (let i = 0; i < count; i += 1) {
        now += FRAME_MS;
        frames.emit(now);
      }
    });
  return { dispatch, play };
}

const bayName = (bay: number): string => `Hidden bay ${String(bay + 1).padStart(2, '0')}`;

function elementBaysOf(elementIndex: number): number[] {
  const { tiles } = cargoSnagConfigFor(RUN_KEY);
  return tiles.flatMap((tile, bay) =>
    tile.kind === 'ELEMENT' && tile.elementIndex === elementIndex ? [bay] : []
  );
}

describe('Cargo Snag on the host', () => {
  it('shows the goal before the first frame', () => {
    setup();
    expect(screen.getByText('Lock 0 of 1 triplets')).toBeInTheDocument();
  });

  it('locks a triplet once its three matching bays are opened in turn', () => {
    const { play } = setup();
    play(HUD_FRAMES);
    for (const bay of elementBaysOf(0)) {
      fireEvent.click(screen.getByRole('button', { name: bayName(bay) }));
      play(HUD_FRAMES);
    }
    expect(screen.getByText('Lock 1 of 1 triplets')).toBeInTheDocument();
  });

  it('empties the chain when reset is pressed', () => {
    const { play } = setup();
    play(HUD_FRAMES);
    const [first] = elementBaysOf(0);
    fireEvent.click(screen.getByRole('button', { name: bayName(first) }));
    play(HUD_FRAMES);
    expect(screen.getByRole('button', { name: 'Reset chain' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Reset chain' }));
    play(HUD_FRAMES);
    expect(screen.getByRole('button', { name: 'Reset chain' })).toBeDisabled();
  });

  it('submits the log when the window closes with no triplet', () => {
    const { dispatch, play } = setup();
    play(1000);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'MINIGAME_SUBMIT' }));
  });

  it('offers the d100 skip in its dock', () => {
    render(<CARGO_SNAG_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: /Flip a Quark \(50\+ locks cargo\)/ })
    ).toBeInTheDocument();
  });

  it('supplies the shared stage shell its instructions and result summary', () => {
    const descriptor = CARGO_SNAG_UI.useInstructionsFor({
      runKey: RUN_KEY,
      bodyName: '',
      safety: 'Safe',
      stakes: '',
    });
    expect(descriptor.title).toBe('Cargo Snag');
    expect(descriptor.body.join(' ')).toMatch(/find 3 showing the same element/);
    expect(descriptor.body.join(' ')).toMatch(/Scanner Surge/);
    const config = cargoSnagConfigFor(RUN_KEY);
    const lines = CARGO_SNAG_UI.summarizeHeld({
      result: { kind: 'CARGO_SNAG', context: '', won: true, finalMode: 'WON' },
      outcome: { key: RUN_KEY, finalState: { locked: [0, 2] } },
    });
    expect(lines).toEqual([
      `Elements locked: ${config.elements[0]?.name}, ${config.elements[2]?.name}.`,
    ]);
    expect(
      CARGO_SNAG_UI.summarizeHeld({
        result: { kind: 'CARGO_SNAG', context: '', won: false, finalMode: 'TIMED_OUT' },
        outcome: { key: RUN_KEY, finalState: { locked: [] } },
      })
    ).toEqual(['Elements locked: none.']);
    expect(
      CARGO_SNAG_UI.summarizeHeld({
        result: { kind: 'CARGO_SNAG', context: '', won: true, finalMode: 'ASSIST' },
        outcome: { assisted: true },
      })
    ).toEqual([]);
  });

  it('is the screen the shell loads for its kind', async () => {
    const ui = MINIGAME_UIS.CARGO_SNAG;
    if (!ui) throw new Error('CARGO_SNAG has no screen in the registry');
    render(<ui.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /Flip a Quark/ })).toBeInTheDocument();
  });
});
