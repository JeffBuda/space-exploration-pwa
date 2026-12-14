import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { replay } from '@/engine/minigames/replay';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { createFakeFrames } from '@/test/fakeFrames';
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
    expect(screen.getByText(/^\d+\.\d s left$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan' })).toBeEnabled();
  });

  it('frames the whole planet above the countdown, with Scan last (bottom CTA)', () => {
    const { play } = mount();
    play(1);
    const frame = screen.getByTestId('scan-planet-frame');
    expect(frame.className).toContain('aspect-square');
    expect(frame.className).toContain('max-w-[min(100%,50dvh)]');
    expect(frame.className).not.toContain('flex-1');
    const timer = screen.getByText(/^\d+\.\d s left$/);
    const scan = screen.getByRole('button', { name: 'Scan' });
    expect(frame.compareDocumentPosition(timer)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(timer.compareDocumentPosition(scan)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // The countdown block carries spare height above the bottom-pinned Scan CTA.
    expect(timer.parentElement?.parentElement?.className).toContain('mt-auto');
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

  it('shows the same body on every attempt, matching the canonical spec', () => {
    const spec = getBodyVisualSpec('seed-a', { id: 'kepler-b', kind: 'planet' });
    const seen: string[][] = [];
    for (const attempt of [1, 7]) {
      const { unmount } = render(
        <ORBITAL_PLANET_SCANR_UI.Container
          kind="ORBITAL_PLANET_SCANR"
          runKey={`seed-a::ORBITAL_PLANET_SCANR::kepler-b::${attempt}`}
          dispatch={vi.fn()}
          frames={createFakeFrames()}
          setup={{
            course: { seed: 'seed-a', bodyId: 'kepler-b', kind: 'planet' },
          }}
          bodyName="Kepler b"
          safety="Safe"
        />
      );
      const canvas = screen.getByTestId('planet-canvas');
      seen.push([
        canvas.getAttribute('data-palette-id') ?? '',
        canvas.getAttribute('data-ring-count') ?? '',
        canvas.getAttribute('data-style-name') ?? '',
      ]);
      unmount();
    }
    expect(seen[0]).toEqual([String(spec.paletteId), String(spec.ringCount), spec.styleName]);
    expect(seen[1]).toEqual(seen[0]);
  });

  it('supplies the shared stage shell its instructions and result summary', () => {
    const descriptor = ORBITAL_PLANET_SCANR_UI.useInstructionsFor({
      runKey: KEY,
      bodyName: 'Kepler b',
      safety: 'Safe',
      stakes: '',
    });
    expect(descriptor.title).toBe('Scan Kepler b');
    expect(descriptor.body.join(' ')).toMatch(/18 counted scans inside 10 seconds/);
    expect(descriptor.controls).toMatch(/Space or Enter/);
    expect(
      ORBITAL_PLANET_SCANR_UI.summarizeHeld({
        result: { kind: 'ORBITAL_PLANET_SCANR', context: '', won: false, finalMode: 'LOST' },
        outcome: { finalState: { scanProgress: 9 } },
      })
    ).toEqual(['Resolution reached: 50% (9 of 18 scans).']);
    expect(
      ORBITAL_PLANET_SCANR_UI.summarizeHeld({
        result: { kind: 'ORBITAL_PLANET_SCANR', context: '', won: true, finalMode: 'ASSIST' },
        outcome: { assisted: true },
      })
    ).toEqual([]);
  });

  it('offers the d100 assist in its dock', () => {
    render(<ORBITAL_PLANET_SCANR_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: /Flip a Quark \(50\+ in focus\)/ })
    ).toBeInTheDocument();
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
