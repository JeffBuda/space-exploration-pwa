import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionButton } from '@/components/elements/ActionButton';
import { noop } from '@/lib/noop';
import { lazyMinigameUi } from './lazyMinigameUi';
import type { MinigameUi } from './hostTypes';

const REAL: MinigameUi = {
  Container: () => <p>the game</p>,
  Dock: () => <ActionButton>the dock</ActionButton>,
  rollText: (threshold = 50) => `Flip a Quark (${threshold}+ wins)`,
  useInstructionsFor: () => ({ title: 'Toy', body: ['Play the toy.'] }),
  summarizeHeld: () => [],
};

const containerProps = {
  kind: 'K',
  runKey: 'k::1',
  dispatch: noop,
  bodyName: '',
  safety: 'Safe',
} as const;

describe('lazyMinigameUi', () => {
  it('shows a loading note, then the game, once the code has loaded', async () => {
    const load = vi.fn(() => Promise.resolve(REAL));
    const { Container } = lazyMinigameUi(load);
    render(<Container {...containerProps} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading game');
    expect(await screen.findByText('the game')).toBeInTheDocument();
  });

  it('loads the dock on its own, with nothing shown while it loads', async () => {
    const { Dock } = lazyMinigameUi(() => Promise.resolve(REAL));
    const { container } = render(<Dock onAcceptD100Roll={noop} onAbort={noop} />);
    expect(container).toBeEmptyDOMElement();
    expect(await screen.findByRole('button', { name: 'the dock' })).toBeInTheDocument();
  });

  it('does not load anything until it is rendered', () => {
    const load = vi.fn(() => Promise.resolve(REAL));
    lazyMinigameUi(load);
    expect(load).not.toHaveBeenCalled();
  });

  it('preload fetches the chunk once, so the first render is already warm', async () => {
    const load = vi.fn(() => Promise.resolve(REAL));
    const { Container, preload } = lazyMinigameUi(load);
    await preload?.();
    render(<Container {...containerProps} />);
    expect(await screen.findByText('the game')).toBeInTheDocument();
    expect(load).toHaveBeenCalledOnce();
  });

  it('retries a failed chunk load from its notice instead of staying broken', async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('precache race'))
      .mockRejectedValueOnce(new Error('precache race'))
      .mockRejectedValueOnce(new Error('precache race'))
      .mockResolvedValueOnce(REAL);
    const { Container } = lazyMinigameUi(load);
    render(<Container {...containerProps} />);
    const retry = await screen.findByRole('button', { name: 'Retry loading the game' });
    await userEvent.click(retry);
    expect(await screen.findByText('the game')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(4);
  });

  describe('when the game fails', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(noop);
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('says so, instead of blanking the app, when the code cannot load', async () => {
      const { Container } = lazyMinigameUi(() => Promise.reject(new Error('offline')));
      render(<Container {...containerProps} />);
      expect(await screen.findByRole('alert')).toHaveTextContent('This game stopped working');
    });

    it('says so when the screen throws while it draws', () => {
      const Broken = (): never => {
        throw new Error('bad draw');
      };
      const { Container } = lazyMinigameUi(() => Promise.resolve({ ...REAL, Container: Broken }));
      render(<Container {...containerProps} />);
      return expect(screen.findByRole('alert')).resolves.toBeInTheDocument();
    });

    it('keeps the d100 assist when the dock cannot load', async () => {
      const onAcceptD100Roll = vi.fn();
      const { Dock } = lazyMinigameUi(() => Promise.reject(new Error('offline')));
      render(<Dock onAcceptD100Roll={onAcceptD100Roll} onAbort={noop} />);
      await userEvent.click(await screen.findByRole('button', { name: 'Take the d100 assist' }));
      expect(onAcceptD100Roll).toHaveBeenCalledOnce();
      expect(screen.queryByRole('button', { name: /abandon|abort/i })).not.toBeInTheDocument();
    });
  });
});
