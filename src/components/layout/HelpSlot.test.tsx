import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HelpSlot } from './HelpSlot';

describe('HelpSlot', () => {
  it('shows a high-priority alert', () => {
    render(<HelpSlot helpAlert={{ message: 'Contract expires soon', onDismiss: vi.fn() }} />);
    expect(screen.getByTestId('help-bar')).toHaveTextContent('Contract expires soon');
  });

  it('renders nothing without an alert', () => {
    const { container } = render(<HelpSlot />);
    expect(container).toBeEmptyDOMElement();
  });
});
