import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WelcomeBackModal } from './WelcomeBackModal';

describe('WelcomeBackModal', () => {
  it('renders nothing while closed', () => {
    render(<WelcomeBackModal open={false} onClose={vi.fn()} offlineDurationDHMS="1h" line1="x" />);
    expect(screen.queryByText('Welcome Back!')).not.toBeInTheDocument();
  });

  it('shows the offline duration and the resolved summary line', () => {
    render(
      <WelcomeBackModal
        open
        onClose={vi.fn()}
        offlineDurationDHMS="1h 5m"
        line1="+960 Iron mined"
      />
    );
    expect(screen.getByText('Welcome Back!')).toBeInTheDocument();
    expect(screen.getByText('1h 5m')).toBeInTheDocument();
    expect(screen.getByText('+960 Iron mined')).toBeInTheDocument();
  });

  it('Resume dismisses the modal', async () => {
    const onClose = vi.fn();
    render(<WelcomeBackModal open onClose={onClose} offlineDurationDHMS="1h" line1="x" />);
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
