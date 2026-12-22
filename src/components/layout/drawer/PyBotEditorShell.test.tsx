import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PyBotEditorShell, type PyBotEditorShellProps } from './PyBotEditorShell';
import { DriftDiffPanel } from './PyBotSourcePanel';

const VALID_SCRIPT = `def main():
    return None
`;

const EDITED_SCRIPT = `def main():
    x = 1
    return None
`;

const INVALID_SCRIPT = `def main(
`;

function Harness({
  initialSource = VALID_SCRIPT,
  lastVerifiedSnapshot = VALID_SCRIPT,
  memory = { step: 2, target: 'Fe' },
  fault = null,
  onApplyPatch = vi.fn(),
}: Partial<Omit<PyBotEditorShellProps, 'source' | 'onChange' | 'editorKey' | 'scriptName'>> & {
  readonly initialSource?: string;
}) {
  const [source, setSource] = useState(initialSource);
  return (
    <PyBotEditorShell
      editorKey="test-script"
      scriptName="Test Script"
      source={source}
      lastVerifiedSnapshot={lastVerifiedSnapshot}
      memory={memory}
      fault={fault}
      onChange={setSource}
      onApplyPatch={onApplyPatch}
    />
  );
}

describe('PyBotEditorShell', () => {
  it('renders compact line drift summary between snapshot and draft', () => {
    render(
      <DriftDiffPanel
        baseline={'a\nb'}
        current={'a\nc\nd'}
        canApply
        onRevert={vi.fn()}
        onApplyPatch={vi.fn()}
      />
    );
    const diff = screen.getByTestId('pybot-drift-diff');
    expect(diff).toHaveTextContent('+2 / -1');
    expect(diff).toHaveTextContent('- L2: b');
    expect(diff).toHaveTextContent('+ L2: c');
    expect(diff).toHaveTextContent('+ L3: d');
  });

  it('lazy-loads CodeMirror, shows 0 errors for valid source, and toggles full-screen purely in UI state', async () => {
    const onApplyPatch = vi.fn();
    render(<Harness onApplyPatch={onApplyPatch} />);

    expect(screen.getByTestId('pybot-check-badge')).toHaveTextContent('0 errors');
    const cm = await screen.findByTestId('pybot-codemirror');
    expect(cm).toBeInTheDocument();

    const toggle = screen.getByTestId('pybot-fullscreen-toggle');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);

    expect(screen.getByTestId('pybot-fullscreen-overlay')).toBeInTheDocument();
    expect(screen.getByTestId('pybot-fullscreen-toggle')).toHaveAttribute('aria-pressed', 'true');
    expect(onApplyPatch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('pybot-fullscreen-toggle'));
    expect(screen.queryByTestId('pybot-fullscreen-overlay')).not.toBeInTheDocument();
  });

  it('highlights fault lines and displays drift diff with Revert and Apply Patch actions', async () => {
    const onApplyPatch = vi.fn();
    render(
      <Harness
        initialSource={EDITED_SCRIPT}
        lastVerifiedSnapshot={VALID_SCRIPT}
        fault={{
          kind: 'ValueError',
          line: 2,
          col: 5,
          message: 'bad value',
          stack: [],
          memoryKeys: [],
        }}
        onApplyPatch={onApplyPatch}
      />
    );

    expect(screen.getByTestId('pybot-editor-fault')).toHaveTextContent('Fault L2: ValueError');
    const cm = await screen.findByTestId('pybot-codemirror');
    await waitFor(() => {
      expect(cm.querySelector('[data-fault-line="true"]')).not.toBeNull();
    });

    const diffCard = screen.getByTestId('pybot-drift-diff');
    expect(diffCard).toHaveTextContent('Modified since last verified snapshot');
    expect(diffCard).toHaveTextContent('+ L2: x = 1');

    fireEvent.click(within(diffCard).getByRole('button', { name: 'Apply Patch' }));
    expect(onApplyPatch).toHaveBeenCalledWith(EDITED_SCRIPT);

    fireEvent.click(within(diffCard).getByRole('button', { name: 'Revert' }));
    expect(screen.queryByTestId('pybot-drift-diff')).not.toBeInTheDocument();
  });

  it('disables Apply Patch on syntax errors and dumps memory JSON via CopyTextButton', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    render(
      <Harness
        initialSource={INVALID_SCRIPT}
        lastVerifiedSnapshot={VALID_SCRIPT}
        memory={{ visited: 3 }}
      />
    );

    expect(screen.getByTestId('pybot-diagnostics')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply Patch' })).toBeDisabled();

    const dumpBtn = screen.getByRole('button', { name: /Dump memory \(\d+ B\)/ });
    fireEvent.click(dumpBtn);
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument();
  });

  it('offers Apply Patch when lastVerifiedSnapshot is empty and source is non-empty', () => {
    const onApplyPatch = vi.fn();
    render(
      <Harness initialSource={VALID_SCRIPT} lastVerifiedSnapshot="" onApplyPatch={onApplyPatch} />
    );
    expect(screen.queryByTestId('pybot-drift-diff')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Apply Patch' }));
    expect(onApplyPatch).toHaveBeenCalledWith(VALID_SCRIPT);
  });
});
