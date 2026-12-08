import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ElementalSlider, type ElementalSliderProps } from './ElementalSlider';

const props = (overrides: Partial<ElementalSliderProps> = {}): ElementalSliderProps => ({
  label: 'Jammer frequency',
  value: 3,
  min: 1,
  max: 7,
  step: 0.1,
  unit: 'Hz',
  onChange: vi.fn(),
  ...overrides,
});

describe('ElementalSlider', () => {
  it('names the range by its label and shows the readout and range captions', () => {
    render(<ElementalSlider {...props()} />);
    const slider = screen.getByRole('slider', { name: 'Jammer frequency' });
    expect(slider).toHaveValue('3');
    expect(slider).toHaveAttribute('aria-valuetext', '3 Hz');
    expect(screen.getByText('3 Hz')).toBeInTheDocument();
    expect(screen.getByText('1 Hz')).toBeInTheDocument();
    expect(screen.getByText('7 Hz')).toBeInTheDocument();
  });

  it('reports the new value, snapped to the step', () => {
    const onChange = vi.fn();
    render(<ElementalSlider {...props({ onChange })} />);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '4.2' } });
    expect(onChange).toHaveBeenCalledWith(4.2);
  });

  it('keeps a 44px touch target on the range', () => {
    render(<ElementalSlider {...props()} />);
    expect(screen.getByRole('slider').className).toContain('min-h-[44px]');
  });

  it('has no step buttons unless asked', () => {
    render(<ElementalSlider {...props()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('step buttons move one step and never past the ends', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<ElementalSlider {...props({ onChange, stepButtons: true })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Increase Jammer frequency' }));
    await userEvent.click(screen.getByRole('button', { name: 'Decrease Jammer frequency' }));
    expect(onChange.mock.calls).toEqual([[3.1], [2.9]]);
    rerender(<ElementalSlider {...props({ onChange, stepButtons: true, value: 7 })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Increase Jammer frequency' }));
    expect(onChange).toHaveBeenLastCalledWith(7);
  });

  it('disables the range and the buttons together', () => {
    render(<ElementalSlider {...props({ disabled: true, stepButtons: true })} />);
    expect(screen.getByRole('slider')).toBeDisabled();
    screen.getAllByRole('button').forEach((button) => {
      expect(button).toBeDisabled();
    });
  });

  it('applies the tone to the range accent, keeping the readout text legible', () => {
    render(<ElementalSlider {...props({ tone: 'danger' })} />);
    expect(screen.getByRole('slider').className).toContain('accent-danger');
    expect(screen.getByText('3 Hz').className).toContain('text-foreground');
  });
});
