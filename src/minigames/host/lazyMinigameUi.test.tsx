import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ActionButton } from '@/components/elements/ActionButton';
import { noop } from '@/lib/noop';
import { lazyMinigameUi } from './lazyMinigameUi';
import type { MinigameUi } from './hostTypes';

const REAL: MinigameUi = {
  Container: () => <p>the game</p>,
  Dock: () => <ActionButton>the dock</ActionButton>,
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
});
