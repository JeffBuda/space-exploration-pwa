import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExperimentButtons } from './ExperimentButtons';

const OPTIONS = [
  { id: 'nudge-scroll', label: 'Nudge scroll', toggle: false, active: false },
  { id: 'lvh-strip', label: 'lvh shell + red strip', toggle: true, active: true },
] as const;

describe('ExperimentButtons', () => {
  it('runs the tapped experiment by id', async () => {
    const onRun = vi.fn();
    render(<ExperimentButtons options={OPTIONS} onRun={onRun} />);
    await userEvent.click(screen.getByRole('button', { name: 'Nudge scroll' }));
    await userEvent.click(screen.getByRole('button', { name: 'lvh shell + red strip' }));
    expect(onRun.mock.calls).toEqual([['nudge-scroll'], ['lvh-strip']]);
  });

  it('exposes pressed state on toggles only', () => {
    render(<ExperimentButtons options={OPTIONS} onRun={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Nudge scroll' })).not.toHaveAttribute(
      'aria-pressed'
    );
    expect(screen.getByRole('button', { name: 'lvh shell + red strip' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});
