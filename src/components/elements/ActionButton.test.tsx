import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ActionButton } from './ActionButton';

describe('ActionButton', () => {
  it('caps its width on desktop even when a caller asks for full width', () => {
    render(<ActionButton className="w-full">Launch</ActionButton>);
    const button = screen.getByRole('button', { name: 'Launch' });
    expect(button).toHaveClass('w-full', 'lg:max-w-72');
  });

  it('lets list-card rows opt out of the desktop cap', () => {
    render(<ActionButton className="w-full lg:max-w-none">Row</ActionButton>);
    const button = screen.getByRole('button', { name: 'Row' });
    expect(button).toHaveClass('lg:max-w-none');
    expect(button).not.toHaveClass('lg:max-w-72');
  });

  it('marks icon-only buttons so desktop density keeps them square', () => {
    render(<ActionButton iconOnly aria-label="Close" />);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('data-icon', 'true');
  });

  it('draws a disabled label in muted-foreground on muted instead of fading the whole button', () => {
    render(<ActionButton disabled>Wait</ActionButton>);
    const button = screen.getByRole('button', { name: 'Wait' });
    expect(button).toHaveClass('disabled:bg-muted', 'disabled:text-muted-foreground');
    expect(button.className).not.toContain('disabled:opacity-50');
  });
});
