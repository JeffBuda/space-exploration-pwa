import { render, screen } from '@testing-library/react';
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
});
