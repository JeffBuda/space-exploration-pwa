import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import { appendPyBotConsole, clearPyBotConsole } from '@/lib/pybotConsole';
import { resetPyBotLibraryForTests, savePyBotScript } from '@/lib/pybotLibrary';
import { buildCopilotState } from '@/test/copilotFixture';
import { PyBotTab, type PyBotTabProps } from './PyBotTab';

function makeProps(overrides: Partial<PyBotTabProps> = {}): PyBotTabProps {
  return {
    state: buildCopilotState(),
    onActivate: vi.fn(),
    onDeactivate: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
    onResetMemory: vi.fn(),
    ...overrides,
  };
}

describe('PyBotTab', () => {
  beforeEach(() => {
    resetPyBotLibraryForTests();
    clearPyBotConsole();
  });

  it('shows active status, counters, source check badge, and activates a valid script', () => {
    const onActivate = vi.fn();
    const state = buildCopilotState({
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'IDLE',
        scriptId: 'starter-miner',
        scriptName: 'Starter Miner',
        counters: { runs: 5, commandsSent: 2 },
      },
    });
    render(<PyBotTab {...makeProps({ state, onActivate })} />);
    expect(screen.getByTestId('pybot-tab')).toBeInTheDocument();
    expect(screen.getByTestId('pybot-mode-badge')).toHaveTextContent('IDLE');
    expect(screen.getByText('Runs: 5')).toBeInTheDocument();
    expect(screen.getByText('Commands: 2')).toBeInTheDocument();
    expect(screen.getByTestId('pybot-check-badge')).toHaveTextContent('0 errors');
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }));
    expect(onActivate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'starter-miner', name: 'Starter Miner' })
    );
  });

  it('shows Pause and Deactivate while ACTIVE, and Resume/fault banner while FAULT', () => {
    const onPause = vi.fn();
    const onDeactivate = vi.fn();
    const onResume = vi.fn();
    const activeState = buildCopilotState({
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'ACTIVE',
        scriptId: 'starter-miner',
        scriptName: 'Starter Miner',
      },
    });
    const { rerender } = render(
      <PyBotTab {...makeProps({ state: activeState, onPause, onDeactivate, onResume })} />
    );
    expect(screen.getByTestId('pybot-mode-badge')).toHaveTextContent('RUNNING');
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(onPause).toHaveBeenCalledOnce();
    expect(onDeactivate).toHaveBeenCalledOnce();

    const faultState = buildCopilotState({
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'FAULT',
        scriptId: 'starter-miner',
        scriptName: 'Starter Miner',
        fault: {
          kind: 'ValueError',
          line: 4,
          col: 2,
          message: 'bad argument',
          stack: [],
          memoryKeys: [],
        },
      },
    });
    rerender(<PyBotTab {...makeProps({ state: faultState, onPause, onDeactivate, onResume })} />);
    expect(screen.getByTestId('pybot-mode-badge')).toHaveTextContent('FAULT');
    expect(screen.getByTestId('pybot-fault-banner')).toHaveTextContent(
      'ValueError L4: bad argument'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onResume).toHaveBeenCalledOnce();
  });

  it('runs a read-only trial and renders its result', () => {
    render(<PyBotTab {...makeProps()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Test now' }));
    const trial = screen.getByTestId('pybot-trial-result');
    expect(trial).toBeInTheDocument();
    expect(within(trial).getByText('Instructions:')).toBeInTheDocument();
  });

  it('shows diagnostics and disables Activate for invalid scripts, and allows deleting custom scripts', () => {
    const saved = savePyBotScript({ name: 'Broken Script', source: 'def main(\n' });
    expect(saved.ok).toBe(true);
    render(<PyBotTab {...makeProps()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Broken Script' }));
    expect(screen.getByTestId('pybot-diagnostics')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Activate' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Broken Script' }));
    expect(screen.queryByRole('button', { name: 'Broken Script' })).not.toBeInTheDocument();
  });

  it('imports a pasted script and uploaded .py file into the library and reports invalid versions', async () => {
    render(<PyBotTab {...makeProps()} />);
    fireEvent.change(screen.getByLabelText('Script name'), { target: { value: 'My Scout' } });
    fireEvent.change(screen.getByLabelText('Python script source'), {
      target: { value: 'def main():\n    return None\n' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save script' }));
    expect(screen.getByRole('button', { name: 'My Scout' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Import error feedback (unsupported future languageVersion JSON)
    fireEvent.change(screen.getByLabelText('Python script source'), {
      target: {
        value: JSON.stringify({
          name: 'Future',
          source: 'def main():\n    return None\n',
          languageVersion: 99,
        }),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save script' }));
    expect(screen.getByText(/newer than supported/i)).toBeInTheDocument();

    // File upload path
    const file = new File(['def main():\n    return None\n'], 'orbital_miner.py', {
      type: 'text/x-python',
    });
    Object.defineProperty(file, 'text', {
      value: () => Promise.resolve('def main():\n    return None\n'),
    });
    const input = document.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    if (input) {
      fireEvent.change(input, { target: { files: [file] } });
    }
    expect(await screen.findByRole('button', { name: 'orbital_miner' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('renders console entries and clears them on Clear', () => {
    appendPyBotConsole([{ kind: 'print', message: 'hello from pybot', elapsedSeconds: 10 }]);
    render(<PyBotTab {...makeProps()} />);
    expect(screen.getByTestId('pybot-console-list')).toHaveTextContent('hello from pybot');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('No console output yet.')).toBeInTheDocument();
  });

  it('confirms before resetting PyBot memory', () => {
    const onResetMemory = vi.fn();
    render(<PyBotTab {...makeProps({ onResetMemory })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset memory' }));
    expect(onResetMemory).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset memory' }));
    expect(onResetMemory).toHaveBeenCalledOnce();
  });

  it('toggles Full-Screen Editor purely in local UI state without triggering activation', () => {
    const onActivate = vi.fn();
    render(<PyBotTab {...makeProps({ onActivate })} />);
    const toggle = screen.getByTestId('pybot-fullscreen-toggle');
    fireEvent.click(toggle);
    expect(screen.getByTestId('pybot-fullscreen-overlay')).toBeInTheDocument();
    expect(onActivate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('pybot-fullscreen-toggle'));
    expect(screen.queryByTestId('pybot-fullscreen-overlay')).not.toBeInTheDocument();
  });
});
