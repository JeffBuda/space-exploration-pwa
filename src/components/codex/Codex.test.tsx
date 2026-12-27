import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { codexEntries } from '@/lib/codexView';
import { CodexCellSheet } from './CodexCellSheet';
import { CodexList } from './CodexList';
import { CodexTable } from './CodexTable';

const ENTRIES = codexEntries([1]);

describe('CodexTable', () => {
  it('at rest is a minimap: labelled cells that are not buttons, plus a zoom button', async () => {
    const onToggleZoom = vi.fn();
    render(
      <CodexTable entries={ENTRIES} zoomed={false} onToggleZoom={onToggleZoom} onSelect={vi.fn()} />
    );
    expect(screen.getByLabelText('Hydrogen (H), discovered')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hydrogen/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in to explore' }));
    expect(onToggleZoom).toHaveBeenCalledOnce();
  });

  it('a double tap on the minimap zooms in', async () => {
    const onToggleZoom = vi.fn();
    render(
      <CodexTable entries={ENTRIES} zoomed={false} onToggleZoom={onToggleZoom} onSelect={vi.fn()} />
    );
    await userEvent.dblClick(screen.getByTestId('codex-table'));
    expect(onToggleZoom).toHaveBeenCalledOnce();
  });

  it('zoomed, every cell is a 44px button that selects its element', async () => {
    const onSelect = vi.fn();
    render(<CodexTable entries={ENTRIES} zoomed onToggleZoom={vi.fn()} onSelect={onSelect} />);
    const cell = screen.getByRole('button', { name: 'Helium (He), unknown' });
    expect(cell).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await userEvent.click(cell);
    expect(onSelect).toHaveBeenCalledWith(ENTRIES[1]);
  });
});

describe('CodexList', () => {
  it('shows one row per element with its status line, and selects on activation', async () => {
    const onSelect = vi.fn();
    render(<CodexList entries={ENTRIES} onSelect={onSelect} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(118);
    const helium = screen.getByRole('button', { name: /Helium/ });
    expect(helium).toHaveTextContent('Not found yet');
    helium.focus();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(ENTRIES[1]);
  });
});

describe('CodexCellSheet', () => {
  it('is closed with no entry', () => {
    render(<CodexCellSheet entry={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('names the element, its rarity and whether it is found, and closes', async () => {
    const onClose = vi.fn();
    render(<CodexCellSheet entry={ENTRIES[1]} onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'Helium (He)' })).toBeInTheDocument();
    expect(screen.getByText('Element 2')).toBeInTheDocument();
    expect(screen.getByText('Not found yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('says a discovered element is discovered', () => {
    render(<CodexCellSheet entry={ENTRIES[0]} onClose={vi.fn()} />);
    expect(screen.getByText('Discovered')).toBeInTheDocument();
  });
});
