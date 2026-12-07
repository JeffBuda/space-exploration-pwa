import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HelpBar } from './HelpBar';

describe('HelpBar', () => {
  it('shows the help text, and nothing when empty', () => {
    const { rerender } = render(<HelpBar text="Star system." />);
    expect(screen.getByRole('note', { name: 'Help' })).toHaveTextContent('Star system.');
    rerender(<HelpBar text="" />);
    expect(screen.queryByTestId('help-bar')).not.toBeInTheDocument();
  });

  it('a contract alert replaces the help text with a Dismiss button', async () => {
    const onDismiss = vi.fn();
    render(<HelpBar text="Star system." alert={{ message: 'Expired', moreCount: 2, onDismiss }} />);
    const bar = screen.getByTestId('help-bar');
    expect(bar).toHaveAttribute('data-variant', 'alert');
    expect(bar).toHaveTextContent('Contract Expired');
    expect(bar).toHaveTextContent('Expired (+2 more)');
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss contract alert' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('a probe report shows with an X that is at least 44×44 and dismisses it', async () => {
    const onDismiss = vi.fn();
    render(
      <HelpBar
        text="Star system."
        alert={{
          variant: 'probe',
          message: 'Recon Probe (E) lost contact at C after mapping 2 systems.',
          onDismiss,
        }}
      />
    );
    const bar = screen.getByTestId('help-bar');
    expect(bar).toHaveAttribute('data-variant', 'probe');
    expect(screen.getByRole('status', { name: 'Probe report' })).toHaveTextContent(
      'Recon Probe (E) lost contact at C after mapping 2 systems.'
    );
    expect(bar).not.toHaveTextContent('Star system.');
    const close = screen.getByRole('button', { name: 'Dismiss probe report' });
    expect(close).toHaveClass('min-h-[44px]', 'min-w-[44px]', 'h-11', 'w-11');
    await userEvent.click(close);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
