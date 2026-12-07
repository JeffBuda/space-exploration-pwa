import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { MiningScreen } from './MiningScreen';

const elements = deepFreeze(ELEMENTS.filter((e) => ['H', 'Fe', 'Au'].includes(e.symbol)));
const [hydrogen, iron] = elements;

function renderMining(overrides: Partial<Parameters<typeof MiningScreen>[0]> = {}) {
  const props = {
    credits: 1250,
    bodyName: 'Mars',
    elements,
    selectedElement: null,
    cargo: deepFreeze({ H: 3 }),
    onSelectElement: vi.fn(),
    cycleProgressSeconds: 0,
    ...overrides,
  };
  render(<MiningScreen {...props} />);
  return props;
}

describe('MiningScreen', () => {
  it('shows the body, credits, held units and the zero-regen badge', () => {
    renderMining({ selectedElement: hydrogen });
    expect(screen.getByRole('heading', { name: 'Mars' })).toBeInTheDocument();
    expect(screen.getByText('1,250 CR')).toBeInTheDocument();
    expect(screen.getByText('3 units held')).toBeInTheDocument();
    expect(screen.getByText('0 EN/m (Mining)')).toBeInTheDocument();
  });

  it('lists every minable element under "Element to Mine"', () => {
    renderMining();
    const list = screen.getByText('Element to Mine').parentElement as HTMLElement;
    expect(within(list).getAllByRole('button')).toHaveLength(elements.length);
    expect(within(list).getByText('Iron')).toBeInTheDocument();
  });

  it('selecting an element reports its symbol', async () => {
    const { onSelectElement } = renderMining();
    await userEvent.click(screen.getByText(iron.name));
    expect(onSelectElement).toHaveBeenCalledWith('Fe');
  });

  it('shows the engine-owned extraction progress for the selected element', () => {
    // Hydrogen is common (cycle length from cycleDurationForRarity); half-way -> 50%.
    renderMining({ selectedElement: hydrogen, cycleProgressSeconds: 0 });
    expect(screen.getByText('Extraction Cycle')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Cycle' })).toBeInTheDocument();
  });

  it('keeps Accelerate Extraction out of the scrollable content (it lives in the dock)', () => {
    renderMining({ selectedElement: hydrogen });
    expect(screen.queryByRole('button', { name: /Accelerate Extraction/ })).not.toBeInTheDocument();
  });
});
