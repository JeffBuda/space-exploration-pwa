import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MinigameInstructionsDescriptor } from './hostTypes';
import { MinigameTutorialDialog } from './MinigameTutorialDialog';

const DESCRIPTOR: MinigameInstructionsDescriptor = {
  title: 'Signal Jammer',
  stakes: 'A breach costs your whole hold.',
  body: ['Keep the signal steady.', 'Tap to tune it.'],
  controls: 'Tap, or press Space.',
};

describe('MinigameTutorialDialog', () => {
  it('opens over the briefing with the game copy until the game is understood', () => {
    render(
      <MinigameTutorialDialog
        descriptor={DESCRIPTOR}
        tutorial={{ understood: false, onUnderstoodChange: vi.fn() }}
      />
    );
    const dialog = screen.getByRole('dialog', { name: 'Signal Jammer' });
    expect(within(dialog).getByText('A breach costs your whole hold.')).toBeInTheDocument();
    expect(within(dialog).getByText('Keep the signal steady.')).toBeInTheDocument();
    expect(within(dialog).getByText('Tap, or press Space.')).toBeInTheDocument();
  });

  it('stays closed for a game already understood', () => {
    render(
      <MinigameTutorialDialog
        descriptor={DESCRIPTOR}
        tutorial={{ understood: true, onUnderstoodChange: vi.fn() }}
      />
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('saves the check through OK', async () => {
    const onUnderstoodChange = vi.fn();
    render(
      <MinigameTutorialDialog
        descriptor={DESCRIPTOR}
        tutorial={{ understood: false, onUnderstoodChange }}
      />
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'I understand this screen' }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onUnderstoodChange).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
