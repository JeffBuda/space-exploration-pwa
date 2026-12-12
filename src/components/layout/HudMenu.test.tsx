import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionButton } from '@/components/elements/ActionButton';
import { HudMenu } from './HudMenu';

const renderPanel = (panel: 'game' | 'debug') => <p>{panel} panel</p>;

describe('HudMenu', () => {
  it('opens a sheet that lists Game and Developer', async () => {
    render(<HudMenu panels={['game', 'debug']} renderPanel={renderPanel} />);
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    const sheet = screen.getByRole('dialog', { name: 'More' });
    expect(sheet.className).toContain('bottom-0');
    expect(within(sheet).getByRole('button', { name: /^Game\./ })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: /^Developer\./ })).toBeInTheDocument();
  });

  it('only lists the panels the build offers', async () => {
    render(<HudMenu panels={['game']} renderPanel={renderPanel} />);
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    expect(screen.queryByRole('button', { name: /^Developer\./ })).not.toBeInTheDocument();
  });

  it('shows the chosen panel, goes Back to the list, and starts over after closing', async () => {
    render(<HudMenu panels={['game', 'debug']} renderPanel={renderPanel} />);
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('button', { name: /^Developer\./ }));
    expect(screen.getByRole('dialog', { name: 'Developer' })).toHaveTextContent('debug panel');
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('dialog', { name: 'More' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Game\./ }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    expect(screen.getByRole('dialog', { name: 'More' })).toBeInTheDocument();
  });

  it('closes the sheet when a panel asks to dismiss it', async () => {
    render(
      <HudMenu
        panels={['debug']}
        renderPanel={(panel, dismiss) => (
          <ActionButton variant="outline" onClick={dismiss}>
            leave {panel}
          </ActionButton>
        )}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('button', { name: /^Developer\./ }));
    await userEvent.click(screen.getByRole('button', { name: 'leave debug' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
