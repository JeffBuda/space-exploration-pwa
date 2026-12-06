import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DebugTab } from './DebugTab';

describe('DebugTab', () => {
  it('reflects the toggle state through aria-checked', () => {
    const { rerender } = render(<DebugTab showWipFeatures={false} />);
    const toggle = screen.getByRole('switch', { name: 'Show WIP Features' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    rerender(<DebugTab showWipFeatures />);
    expect(screen.getByRole('switch', { name: 'Show WIP Features' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  it('fires onToggleShowWipFeatures once per click', async () => {
    const onToggle = vi.fn();
    render(<DebugTab showWipFeatures={false} onToggleShowWipFeatures={onToggle} />);
    await userEvent.click(screen.getByRole('switch', { name: 'Show WIP Features' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('reflects the help bar state and fires onToggleShowHelpBar once per click', async () => {
    const onToggle = vi.fn();
    const { rerender } = render(<DebugTab />);
    // Help bar defaults to shown.
    expect(screen.getByRole('switch', { name: 'Show Help Bar' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    rerender(<DebugTab showHelpBar={false} onToggleShowHelpBar={onToggle} />);
    const toggle = screen.getByRole('switch', { name: 'Show Help Bar' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('documents the default and hosts no log controls or WIP badges', () => {
    render(<DebugTab />);
    expect(
      screen.getByText('Default: Verified features only (in-memory session toggle)')
    ).toBeInTheDocument();
    for (const label of ['Copy Logs', 'Copy Error', 'Clear Logs', 'Export Logs']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(screen.queryByText('WIP')).not.toBeInTheDocument();
  });
});
