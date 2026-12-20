import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PyBotIde } from './App';

describe('PyBotIde shell', () => {
  it('opens on the starter script, which passes Check', () => {
    render(<PyBotIde />);
    expect(screen.getByText('Check passes')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'PyBotIDE' })).toBeInTheDocument();
  });

  it('mounts CodeMirror with the starter script in it', () => {
    const { container } = render(<PyBotIde />);
    expect(container.querySelector('.cm-content')?.textContent).toContain('def main():');
  });

  it('shows the Check region beside the editor, labelled for screen readers', () => {
    render(<PyBotIde />);
    expect(screen.getByRole('region', { name: 'Check' })).toBeInTheDocument();
  });

  it('counts problems as the player types and brings Check back to passing on Starter script', () => {
    const { container } = render(<PyBotIde />);
    const view = EditorView.findFromDOM(container.querySelector('.cm-content') as HTMLElement);
    act(() => {
      view?.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: 'x = 1\n' } });
    });
    expect(screen.getByText('1 to fix')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Starter script' }));
    expect(screen.getByText('Check passes')).toBeInTheDocument();
  });
});
