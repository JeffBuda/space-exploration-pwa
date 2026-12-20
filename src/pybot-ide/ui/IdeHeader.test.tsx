import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IdeHeader } from './IdeHeader';

describe('IdeHeader', () => {
  it('shows Check passes when the script has no problems', () => {
    render(<IdeHeader problemCount={0} onStarter={() => undefined} />);
    expect(screen.getByText('Check passes')).toBeInTheDocument();
  });

  it('shows the number of problems to fix, as text and not colour alone', () => {
    render(<IdeHeader problemCount={2} onStarter={() => undefined} />);
    expect(screen.getByText('2 to fix')).toBeInTheDocument();
    expect(screen.queryByText('Check passes')).not.toBeInTheDocument();
  });

  it('calls onStarter once when the Starter script button is pressed', () => {
    const onStarter = vi.fn();
    render(<IdeHeader problemCount={0} onStarter={onStarter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Starter script' }));
    expect(onStarter).toHaveBeenCalledTimes(1);
  });
});
