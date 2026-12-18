import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SCREEN_HELP_CONTENT, type ScreenHelpId } from '@/lib/screenHelpContent';
import { Screen } from './Screen';
import type { ScreenTutorial } from './ScreenHelp';

const CHECK = 'I understand this screen';

function tutorial(overrides: Partial<ScreenTutorial> = {}): ScreenTutorial {
  return {
    enabled: true,
    ready: true,
    understoodIds: [],
    onUnderstoodChange: vi.fn(),
    ...overrides,
  };
}

function shell(id: ScreenHelpId, title: string, tutorialProps: ScreenTutorial) {
  return (
    <Screen
      systemName="Sol"
      hudTitle={title}
      screenHelp={SCREEN_HELP_CONTENT[id]}
      tutorial={tutorialProps}
    >
      <p>Body</p>
    </Screen>
  );
}

describe('Screen tutorial mode', () => {
  it('opens the screen help on arrival while the screen is not understood', () => {
    render(shell('spaceport-welcome', 'Spaceport Arrival', tutorial()));
    expect(screen.getByRole('dialog', { name: 'Spaceport Arrival' })).toBeInTheDocument();
  });

  it('stays closed once the screen is marked understood', () => {
    render(
      shell(
        'spaceport-welcome',
        'Spaceport Arrival',
        tutorial({ understoodIds: ['spaceport-welcome'] })
      )
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('waits for the saved run to load before opening', () => {
    render(shell('spaceport-welcome', 'Spaceport Arrival', tutorial({ ready: false })));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays closed when tutorial mode is off', () => {
    render(shell('spaceport-welcome', 'Spaceport Arrival', tutorial({ enabled: false })));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('saves the check through OK, and the screen then stays closed', async () => {
    const onUnderstoodChange = vi.fn();
    const { rerender } = render(
      shell('spaceport-welcome', 'Spaceport Arrival', tutorial({ onUnderstoodChange }))
    );
    await userEvent.click(screen.getByRole('checkbox', { name: CHECK }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onUnderstoodChange).toHaveBeenCalledWith('spaceport-welcome', true);

    rerender(
      shell(
        'spaceport-welcome',
        'Spaceport Arrival',
        tutorial({ onUnderstoodChange, understoodIds: ['spaceport-welcome'] })
      )
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('OK without the check closes the dialog, and it does not reopen on its own', async () => {
    const onUnderstoodChange = vi.fn();
    render(shell('spaceport-welcome', 'Spaceport Arrival', tutorial({ onUnderstoodChange })));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onUnderstoodChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the next screen’s help when the player arrives there', () => {
    const { rerender } = render(
      shell(
        'spaceport-welcome',
        'Spaceport Arrival',
        tutorial({ understoodIds: ['spaceport-welcome'] })
      )
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    rerender(
      shell('star-system-hub', 'Star System', tutorial({ understoodIds: ['spaceport-welcome'] }))
    );
    expect(screen.getByRole('dialog', { name: 'Star System' })).toBeInTheDocument();
  });
});
