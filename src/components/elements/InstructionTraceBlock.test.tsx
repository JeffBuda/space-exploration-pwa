import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InstructionTraceBlock } from './InstructionTraceBlock';

const join = (items: readonly string[]): string => items.join('\n');

describe('InstructionTraceBlock', () => {
  it('starts closed, counting the entries without formatting them', () => {
    const format = vi.fn(join);
    render(<InstructionTraceBlock trace={['a', 'b', 'c']} format={format} />);
    expect(screen.getByRole('button', { name: 'Show 3 trace entries' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    expect(screen.queryByLabelText('Instruction trace')).not.toBeInTheDocument();
    expect(format).not.toHaveBeenCalled();
  });

  it('opens to the formatted trace and closes again', async () => {
    render(<InstructionTraceBlock trace={['first', 'second']} format={join} />);
    await userEvent.click(screen.getByRole('button', { name: 'Show 2 trace entries' }));
    const region = screen.getByLabelText('Instruction trace');
    expect(region).toHaveTextContent('first');
    expect(region).toHaveTextContent('second');
    const hide = screen.getByRole('button', { name: 'Hide 2 trace entries' });
    expect(hide).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(hide);
    expect(screen.queryByLabelText('Instruction trace')).not.toBeInTheDocument();
  });

  it('says "1 trace entry" in the singular', () => {
    render(<InstructionTraceBlock trace={['only']} format={join} />);
    expect(screen.getByRole('button', { name: 'Show 1 trace entry' })).toBeInTheDocument();
  });
});
