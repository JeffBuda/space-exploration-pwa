import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { codexEntries, type WhereNextView } from '@/lib/codexView';
import { CodexCellSheet } from './CodexCellSheet';
import { CodexList } from './CodexList';
import { CodexTable } from './CodexTable';
import { WhereNextCard } from './WhereNextCard';

const ENTRIES = codexEntries([1], [2, 3], { 2: { systemName: 'Kepler', energyCost: 4 } });

const PICKS: WhereNextView[] = [
  {
    nodeId: 'kep',
    name: 'Kepler',
    energyCost: 4,
    newSymbols: ['He', 'Li'],
    safety: { tone: 'success', label: '✓ Safe lanes' },
  },
  {
    nodeId: 'born',
    name: 'Born',
    energyCost: 2.2,
    newSymbols: [],
    safety: { tone: 'caution', label: '1 unexplored lane' },
  },
];

describe('WhereNextCard', () => {
  it('lists the picks in order with cost, new symbols and a risk chip', () => {
    render(<WhereNextCard picks={PICKS} onGo={vi.fn()} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Kepler');
    expect(rows[0]).toHaveTextContent('★ He · Li · 4 EN');
    expect(rows[0]).toHaveTextContent('✓ Safe lanes');
    expect(rows[1]).toHaveTextContent('Nothing new · 3 EN');
    expect(rows[1]).toHaveTextContent('1 unexplored lane');
  });

  it('goes to the pick whose Go button was tapped', async () => {
    const onGo = vi.fn();
    render(<WhereNextCard picks={PICKS} onGo={onGo} />);
    await userEvent.click(screen.getByRole('button', { name: 'Go to Born' }));
    expect(onGo).toHaveBeenCalledWith('born');
  });

  it('renders nothing when there is no pick', () => {
    const { container } = render(<WhereNextCard picks={[]} onGo={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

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
    const cell = screen.getByRole('button', { name: 'Helium (He), hinted' });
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
    expect(helium).toHaveTextContent('Hinted in Kepler · 4 EN');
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

  it('names the element, its rarity and where it is hinted, and closes', async () => {
    const onClose = vi.fn();
    render(<CodexCellSheet entry={ENTRIES[1]} onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'Helium (He)' })).toBeInTheDocument();
    expect(screen.getByText('Element 2')).toBeInTheDocument();
    expect(screen.getByText('Hinted in Kepler · 4 EN')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('says an unhinted element is not found yet', () => {
    render(<CodexCellSheet entry={ENTRIES[10]} onClose={vi.fn()} />);
    expect(screen.getByText('Not hinted by any system you have found yet')).toBeInTheDocument();
  });
});
