import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MINIGAME_DEFS } from '@/minigames';
import { sandboxStories } from './minigameSandboxStories';
import { SandboxHarness } from './SandboxHarness';

/** The first load of a game's code is slow in a cold test run. */
const SLOW = { timeout: 8000 };

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

describe('sandboxStories', () => {
  it('has a control per parameter of the game, and a seed', () => {
    const { playable } = sandboxStories('MINING_PROBE_LANDER');
    const ids = MINIGAME_DEFS.MINING_PROBE_LANDER.params.map((spec) => spec.id);
    expect(Object.keys(playable.argTypes ?? {})).toEqual(['seed', ...ids]);
    expect(playable.args).toMatchObject({ seed: 'story', gravityPercent: 100 });
  });

  it('names the stories after what they do', () => {
    const { playable, autoplay } = sandboxStories('SIGNAL_JAMMER');
    expect(playable.name).toBe('07 Playable');
    expect(autoplay.name).toBe('08 Autoplay (oracle)');
  });

  it('the autoplay story clicks the oracle button, which judges a win', async () => {
    const { autoplay } = sandboxStories('SIGNAL_JAMMER');
    const { container } = render(
      <SandboxHarness kind="SIGNAL_JAMMER" args={{ seed: 'story' }} options={{}} />
    );
    expect(screen.queryByTestId('sandbox-verdict')).not.toBeInTheDocument();
    void autoplay.play?.({ canvasElement: container } as never);
    const verdict = await screen.findByTestId('sandbox-verdict');
    expect(verdict).toHaveTextContent('Oracle log');
    expect(verdict).toHaveTextContent('Won');
  });

  it('the autoplay story does nothing when there is no oracle button', () => {
    const { autoplay } = sandboxStories('SIGNAL_JAMMER');
    const empty = document.createElement('div');
    void autoplay.play?.({ canvasElement: empty } as never);
    expect(empty.childElementCount).toBe(0);
  });

  it('renders the harness for the story args', async () => {
    const { playable } = sandboxStories('SIGNAL_JAMMER');
    const element = playable.render?.({ seed: 'x' }, {} as never);
    render(element);
    expect(await screen.findByText(/Red: [\d.]+ Hz/, {}, SLOW)).toBeInTheDocument();
  });
});

describe('SandboxHarness', () => {
  it('clamps a parameter arg to the spec and ignores one that is not a number', async () => {
    render(
      <SandboxHarness
        kind="SIGNAL_JAMMER"
        args={{ seed: 'a', tolerancePercent: 9999 }}
        options={{}}
      />
    );
    render(
      <SandboxHarness
        kind="SIGNAL_JAMMER"
        args={{ seed: 'a', tolerancePercent: 'wide' }}
        options={{}}
      />
    );
    // Both harnesses load the game's chunk independently; wait for the second
    // rather than asserting on whichever rendered first.
    await waitFor(() => {
      expect(screen.getAllByText(/Red: [\d.]+ Hz/)).toHaveLength(2);
    }, SLOW);
  });

  it('falls back to the default seed when the seed arg is not text', async () => {
    render(<SandboxHarness kind="SIGNAL_JAMMER" args={{ seed: 5 }} options={{}} />);
    expect(await screen.findByText(/Red: [\d.]+ Hz/, {}, SLOW)).toBeInTheDocument();
  });
});
