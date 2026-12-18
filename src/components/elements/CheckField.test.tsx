import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckField } from './CheckField';

describe('CheckField', () => {
  it('is a checkbox named by its label, showing its checked state', () => {
    render(<CheckField checked={false} onChange={vi.fn()} label="I understand this screen" />);
    expect(screen.getByRole('checkbox', { name: 'I understand this screen' })).not.toBeChecked();
  });

  it('reports the new value when tapped on its label', async () => {
    const onChange = vi.fn();
    render(<CheckField checked={false} onChange={onChange} label="Got it" />);
    await userEvent.click(screen.getByText('Got it'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('does not report a change while disabled', async () => {
    const onChange = vi.fn();
    render(<CheckField checked onChange={onChange} label="Got it" disabled />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Got it' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps a 44px touch row', () => {
    render(<CheckField checked={false} onChange={vi.fn()} label="Got it" />);
    expect(screen.getByText('Got it').closest('label')).toHaveClass('min-h-[44px]');
  });
});
