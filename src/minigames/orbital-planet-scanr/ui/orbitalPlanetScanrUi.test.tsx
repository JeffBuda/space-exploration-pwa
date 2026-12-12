import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { replay } from '@/engine/minigames/replay';
import { fakeContext } from '@/test/fakeCanvas';
import { mountMinigameUi, submittedLog } from '@/test/minigameHarness';
import { orbitalPlanetScanrConfigFor } from '../config';
import { ORBITAL_PLANET_SCANR_SIM } from '../sim';
import { ORBITAL_PLANET_SCANR_UI } from './orbitalPlanetScanrUi';

const KEY = 'container::ORBITAL_PLANET_SCANR::1';

function mount() {
  return mountMinigameUi(ORBITAL_PLANET_SCANR_UI, KEY, '', 'Safe', 'ORBITAL_PLANET_SCANR');
}

describe('Orbital Planet Scanr on the host', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  it('shows the planet, the goal and an enabled Scan button from the first frame', () => {
    const { play } = mount();
    play(1);
    expect(screen.getByRole('img', { name: /planet with .* 0 percent clear/ })).toBeInTheDocument();
    expect(screen.getByText(/^Scans 0 of 18$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan' })).toBeEnabled();
  });

  it('counts a click on Scan', () => {
    const { play } = mount();
    play(2);
    fireEvent.click(screen.getByRole('button', { name: 'Scan' }));
    play(4, 100);
    expect(screen.getByText(/^Scans 1 of 18$/)).toBeInTheDocument();
  });

  it('counts the Space and Enter keys once each, and ignores a held key', () => {
    const { play } = mount();
    play(2);
    fireEvent.keyDown(window, { code: 'Space' });
    fireEvent.keyDown(window, { code: 'Space', repeat: true });
    play(10, 100);
    fireEvent.keyDown(window, { code: 'Enter' });
    play(10, 400);
    expect(screen.getByText(/^Scans 2 of 18$/)).toBeInTheDocument();
  });

  it('leaves a key on the focused Scan button to the button itself', async () => {
    const { play } = mount();
    play(2);
    const button = screen.getByRole('button', { name: 'Scan' });
    button.focus();
    await userEvent.keyboard('{Enter}');
    play(10, 100);
    expect(screen.getByText(/^Scans 1 of 18$/)).toBeInTheDocument();
  });

  it('submits a lost log when the ten seconds run out', () => {
    const { dispatch, play } = mount();
    play(700);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const verdict = replay(
      ORBITAL_PLANET_SCANR_SIM,
      orbitalPlanetScanrConfigFor(KEY),
      submittedLog(dispatch)
    );
    expect(verdict.won).toBe(false);
  });

  it('offers the d100 assist in its dock', () => {
    render(<ORBITAL_PLANET_SCANR_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Roll d100 instead/ })).toBeInTheDocument();
  });
});

describe('Orbital Planet Scanr painting', () => {
  it('paints a 10 cell mosaic first and a sharper one after a scan', () => {
    const ctx = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    vi.stubGlobal(
      'ImageData',
      class {
        constructor(
          readonly data: Uint8ClampedArray,
          readonly width: number
        ) {}
      }
    );
    const { play } = mount();
    play(1);
    const canvas = screen.getByTestId<HTMLCanvasElement>('planet-canvas');
    expect(canvas.width).toBe(10);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Scan' }));
    });
    play(6, 100);
    expect(canvas.width).toBeGreaterThan(10);
    vi.unstubAllGlobals();
  });
});
