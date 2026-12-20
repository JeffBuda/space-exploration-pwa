import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NoticeBar } from './NoticeBar';

describe('NoticeBar', () => {
  it('renders nothing when there are no notices', () => {
    const { container } = render(<NoticeBar notices={[]} onDismiss={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('reads every notice in one status line and Dismiss calls onDismiss once', () => {
    const onDismiss = vi.fn();
    render(<NoticeBar notices={['First problem.', 'Second problem.']} onDismiss={onDismiss} />);
    expect(screen.getByRole('status')).toHaveTextContent('First problem. Second problem.');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
