import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge, type StatusTone } from './StatusBadge';

const TONE_CLASS: Readonly<Record<StatusTone, string>> = {
  neutral: 'bg-muted',
  action: 'bg-primary',
  success: 'text-success',
  caution: 'text-warning',
  danger: 'bg-destructive',
};

describe('StatusBadge', () => {
  it.each(Object.entries(TONE_CLASS))('%s tone renders its colour role', (tone, className) => {
    render(<StatusBadge tone={tone as StatusTone}>Label</StatusBadge>);
    expect(screen.getByText('Label').parentElement).toHaveClass(className);
  });

  it('defaults to neutral so cyan stays reserved for actions', () => {
    render(<StatusBadge>Count</StatusBadge>);
    const badge = screen.getByText('Count').parentElement;
    expect(badge).toHaveClass('bg-muted');
    expect(badge).not.toHaveClass('bg-primary');
  });

  it('marks critical badges for the layout audit only when asked', () => {
    const { rerender } = render(<StatusBadge critical>Readout</StatusBadge>);
    expect(screen.getByText('Readout').parentElement).toHaveAttribute('data-ux-critical');
    rerender(<StatusBadge>Readout</StatusBadge>);
    expect(screen.getByText('Readout').parentElement).not.toHaveAttribute('data-ux-critical');
  });

  it('uses the label type role, never a size below 12px', () => {
    render(<StatusBadge compact>Tier</StatusBadge>);
    expect(screen.getByText('Tier').parentElement).toHaveClass('text-label');
  });
});
