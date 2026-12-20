import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SEED, LANGUAGE_VERSION, type ScriptRecord } from '../library/schema';
import { problemsOf } from '../check/problems';
import type { LibraryScript } from '../state/ideState';
import { ScriptList } from './ScriptList';

const entry = (id: string, name: string, source: string): LibraryScript => {
  const record: ScriptRecord = {
    id,
    name,
    source,
    order: 1,
    languageVersion: LANGUAGE_VERSION,
    seed: DEFAULT_SEED,
    lastMemory: {},
  };
  return { record, problems: problemsOf(source) };
};

describe('ScriptList', () => {
  const scripts = [
    entry('a', 'Mining', 'def main():\n    return None\n'),
    entry('b', 'Broken', 'x = \n'),
  ];

  it('names every script in a labelled list, and marks the open one as current', () => {
    render(<ScriptList scripts={scripts} activeId="a" onSelect={() => undefined} />);
    const list = screen.getByRole('list', { name: 'Scripts' });
    expect(within(list).getByRole('button', { name: /Mining/ })).toHaveAttribute(
      'aria-current',
      'true'
    );
    expect(within(list).getByRole('button', { name: /Broken/ })).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('shows each script problem count as text', () => {
    render(<ScriptList scripts={scripts} activeId="a" onSelect={() => undefined} />);
    expect(screen.getByRole('button', { name: /Mining OK/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Broken/ })).toHaveTextContent(/\d+ to fix/);
  });

  it('calls onSelect with the id of the script that was pressed', () => {
    const onSelect = vi.fn();
    render(<ScriptList scripts={scripts} activeId="a" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: /Broken/ }));
    expect(onSelect).toHaveBeenCalledWith('b');
  });
});
