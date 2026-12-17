import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HelpSlot } from './HelpSlot';

const nextStrip = {
  title: 'Scan Cantor b',
  detail: 'New: Fe',
  explanation: 'Orbit Cantor b and run a surface scan to reveal what elements it holds.',
  missionConnection: 'Every scan fills in the Codex and unlocks mining targets.',
  primaryLabel: 'Scan body',
  onPress: vi.fn(),
};

describe('HelpSlot', () => {
  it('opens the elaboration modal on strip click and runs the navigation on Go', async () => {
    render(<HelpSlot nextStrip={nextStrip} />);
    // The strip is a button when it has somewhere to go.
    const strip = screen.getByRole('button', { name: /^Next:/ });
    expect(strip).toHaveTextContent('NEXT');

    // Clicking opens the elaboration modal instead of navigating directly.
    await userEvent.click(strip);
    expect(nextStrip.onPress).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Scan Cantor b');
    expect(dialog).toHaveTextContent('New: Fe');
    expect(dialog).toHaveTextContent('Orbit Cantor b');
    expect(dialog).toHaveTextContent('Why it matters:');
    expect(dialog).toHaveTextContent('Every scan fills in the Codex and unlocks mining targets.');
    expect(screen.getByRole('button', { name: 'Scan body' })).toBeInTheDocument();

    // The primary (Go) action performs the original navigation and closes the modal.
    await userEvent.click(screen.getByRole('button', { name: 'Scan body' }));
    expect(nextStrip.onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('dismissing the modal does not navigate', async () => {
    render(<HelpSlot nextStrip={nextStrip} />);
    await userEvent.click(screen.getByRole('button', { name: /^Next:/ }));
    // Dismissing via the dialog's close (X) must not run the navigation.
    fireEvent.click(screen.getAllByRole('button', { name: /close/i })[0]);
    expect(nextStrip.onPress).not.toHaveBeenCalled();
  });

  it('hides the strip when a high-priority alert is shown', () => {
    render(<HelpSlot nextStrip={nextStrip} helpAlert={{ message: 'renew', onDismiss: vi.fn() }} />);
    expect(screen.queryByRole('button', { name: /^Next:/ })).not.toBeInTheDocument();
  });
});
