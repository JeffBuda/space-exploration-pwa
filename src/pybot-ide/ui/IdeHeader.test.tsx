import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IdeHeader } from './IdeHeader';

describe('IdeHeader', () => {
  it('shows Check passes when the open script has no problems', () => {
    render(<IdeHeader problemCount={0} persistent />);
    expect(screen.getByText('Check passes')).toBeInTheDocument();
  });

  it('shows the number of problems to fix, as text and not colour alone', () => {
    render(<IdeHeader problemCount={2} persistent />);
    expect(screen.getByText('2 to fix')).toBeInTheDocument();
    expect(screen.queryByText('Check passes')).not.toBeInTheDocument();
  });

  it('says Not saved only when the library is not kept', () => {
    const { rerender } = render(<IdeHeader problemCount={0} persistent={false} />);
    expect(screen.getByText('Not saved')).toBeInTheDocument();
    rerender(<IdeHeader problemCount={0} persistent />);
    expect(screen.queryByText('Not saved')).not.toBeInTheDocument();
  });
});
