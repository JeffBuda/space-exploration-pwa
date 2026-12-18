import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GameTab } from './GameTab';

describe('GameTab tutorial controls', () => {
  it('shows Enable tutorial on by default, and reports a change to it', async () => {
    const onTutorialEnabledChange = vi.fn();
    render(<GameTab onTutorialEnabledChange={onTutorialEnabledChange} />);
    const toggle = screen.getByRole('switch', { name: 'Enable tutorial' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(toggle);
    expect(onTutorialEnabledChange).toHaveBeenCalledWith(false);
  });

  it('shows the tutorial off when the run has it off', () => {
    render(<GameTab tutorialEnabled={false} />);
    expect(screen.getByRole('switch', { name: 'Enable tutorial' })).toHaveAttribute(
      'aria-checked',
      'false'
    );
  });

  it('puts both tutorial controls in the Display group', async () => {
    const onResetTutorial = vi.fn();
    render(<GameTab onResetTutorial={onResetTutorial} />);
    const display = screen.getByRole('region', { name: 'Display' });
    expect(within(display).getByRole('switch', { name: 'Enable tutorial' })).toBeInTheDocument();
    await userEvent.click(within(display).getByRole('button', { name: 'Reset tutorial' }));
    expect(onResetTutorial).toHaveBeenCalledTimes(1);
  });
});
