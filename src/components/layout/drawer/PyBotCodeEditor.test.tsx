import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PyBotCodeEditor from './PyBotCodeEditor';

describe('PyBotCodeEditor', () => {
  it('mounts CodeMirror 6 with Python syntax highlighting tokens and accessible label', () => {
    const source = [
      'from pybot.v1 import Element, Phase, ship, survey',
      '',
      'def main():',
      '    if ship.in_star_system_hub():',
      '        return survey()',
      '    return None',
    ].join('\n');

    render(
      <PyBotCodeEditor
        initialSource={source}
        ariaLabel="Python source for Test Script"
        target="ship"
        onChange={vi.fn()}
      />
    );

    const host = screen.getByTestId('pybot-source-editor');
    expect(host).toHaveAttribute('data-editor-kind', 'codemirror');
    expect(screen.getByLabelText('Python source for Test Script')).toBeInTheDocument();
    expect(host.querySelector('.cm-editor')).not.toBeNull();
    expect(host.querySelector('.cm-gutters')).not.toBeNull();
    // Syntax highlighting wraps keywords/identifiers in styled spans inside .cm-line
    const lines = host.querySelectorAll('.cm-line');
    expect(lines.length).toBeGreaterThanOrEqual(6);
    expect(host.querySelectorAll('.cm-line span').length).toBeGreaterThan(0);
  });

  it('converts Tab and pasted tabs into four spaces and emits updated source to onChange', async () => {
    const onChange = vi.fn();
    render(
      <PyBotCodeEditor
        initialSource="def main():\n"
        ariaLabel="Python source for Indentation Test"
        target="ship"
        onChange={onChange}
      />
    );

    const content = screen.getByLabelText('Python source for Indentation Test');
    fireEvent.keyDown(content, { key: 'Tab' });
    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });
    expect(onChange.mock.calls.at(-1)?.[0]).toContain('    ');

    const clipboardData = {
      getData: (format: string) => (format === 'text/plain' ? '\treturn None' : ''),
    };
    fireEvent.paste(content, { clipboardData });
    await waitFor(() => {
      expect(onChange.mock.calls.at(-1)?.[0]).not.toContain('\t');
    });
  });

  it('surfaces inline linter diagnostics for invalid enum member typos', async () => {
    render(
      <PyBotCodeEditor
        initialSource={
          'from pybot.v1 import Phase\ndef main():\n    x = Phase.NOPE\n    return None\n'
        }
        ariaLabel="Python source for Diagnostics Test"
        target="ship"
        onChange={vi.fn()}
      />
    );

    const host = screen.getByTestId('pybot-source-editor');
    await waitFor(
      () => {
        expect(host.querySelector('.cm-lintRange-error')).not.toBeNull();
      },
      { timeout: 2000 }
    );
  });
});
