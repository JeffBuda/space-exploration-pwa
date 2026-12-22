import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConsolePanel } from './ConsolePanel';

describe('ConsolePanel', () => {
  it('shows Trial run output, planned actions and console lines', () => {
    render(
      <ConsolePanel
        summary={{
          mode: 'trial',
          status: 'ok',
          commandText: 'undock()',
          actionTypes: ['UNDOCK_TO_ORBIT'],
          usage: { instructions: 42, allocations: 3, copied: 0, peakStack: 1, memoryBytes: 2 },
          fault: null,
          diagnostics: [],
        }}
        consoleLines={['probe ready']}
        counters={{ runs: 0, commandsSent: 0 }}
        pybotMode="IDLE"
        lastCommands={[]}
        onCopyDump={vi.fn()}
      />
    );
    expect(screen.getByText('Trial run: ok')).toBeInTheDocument();
    expect(screen.getByText(/Instructions: 42/)).toBeInTheDocument();
    expect(screen.getByText(/undock\(\)/)).toBeInTheDocument();
    expect(screen.getByLabelText('Console output')).toHaveTextContent('probe ready');
  });

  it('shows fault line, column, stack, memory keys and triggers Copy dump', () => {
    const onCopyDump = vi.fn();
    render(
      <ConsolePanel
        summary={{
          mode: 'step',
          status: 'fault',
          commandText: 'None',
          actionTypes: [],
          usage: { instructions: 10, allocations: 1, copied: 0, peakStack: 1, memoryBytes: 12 },
          fault: {
            kind: 'CommandRejected',
            message: 'warp() is not legal in this state',
            line: 3,
            col: 12,
            stack: [{ name: 'main', line: 3, col: 5 }],
            memoryKeys: [{ key: 'keep', bytes: 1 }],
          },
          diagnostics: [],
        }}
        consoleLines={[]}
        counters={{ runs: 1, commandsSent: 0 }}
        pybotMode="FAULT"
        lastCommands={['FAULT:CommandRejected']}
        onCopyDump={onCopyDump}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('CommandRejected');
    expect(screen.getByText('Line 3, Col 12')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Call stack' })).toHaveTextContent(
      'main (line 3, col 5)'
    );
    expect(screen.getByText(/keep \(1 B\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy dump' }));
    expect(onCopyDump).toHaveBeenCalledTimes(1);
  });
});
