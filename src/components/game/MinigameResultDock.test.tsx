import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MinigameResultDock, type MinigameResultView } from './MinigameResultDock';

const VIEW: MinigameResultView = {
  title: 'Soldiering',
  headline: 'Soldiering: you made it.',
  tone: 'success',
  detail: 'Practice run — nothing was spent or applied. Continue returns you to the hub.',
};

describe('MinigameResultDock', () => {
  it('shows the verdict and what Continue does', () => {
    render(<MinigameResultDock view={VIEW} onContinue={() => undefined} />);
    expect(screen.getByText('Soldiering: you made it.')).toBeInTheDocument();
    expect(screen.getByText(/nothing was spent or applied/)).toBeInTheDocument();
    expect(screen.getByText('Result')).toBeInTheDocument();
  });

  it('acknowledges the held result from its Continue button', async () => {
    const onContinue = vi.fn();
    render(<MinigameResultDock view={VIEW} onContinue={onContinue} />);
    await userEvent.click(screen.getByRole('button', { name: 'Continue from Soldiering' }));
    expect(onContinue).toHaveBeenCalledOnce();
  });
});
