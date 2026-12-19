import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { cycleDurationForRarity, formatClock } from '@/lib/game';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { MiningActionDock, MiningScreen } from './MiningScreen';

const elements = deepFreeze(ELEMENTS.filter((e) => ['H', 'Fe', 'Au'].includes(e.symbol)));
const [hydrogen, iron] = elements;

function renderMining(overrides: Partial<Parameters<typeof MiningScreen>[0]> = {}) {
  const props = {
    credits: 1250,
    bodyName: 'Mars',
    elements,
    selectedElement: null,
    cargo: deepFreeze({ H: 3 }),
    discoveredElementIds: [1, 26, 79],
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
    expect(screen.getByText('3 in cargo')).toBeInTheDocument();
    expect(screen.getByText('0 Energy/min while mining')).toBeInTheDocument();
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
    renderMining({ selectedElement: hydrogen, cycleProgressSeconds: 0 });
    const ring = screen.getByRole('progressbar', { name: 'Extraction cycle' });
    expect(ring).toHaveAttribute('aria-valuenow', '0');
    expect(ring).toHaveAttribute('aria-valuetext', expect.stringMatching(/left in this cycle$/));
  });

  it('counts the cycle down as progress accrues', () => {
    const cycle = cycleDurationForRarity(hydrogen.rarity);
    renderMining({ selectedElement: hydrogen, cycleProgressSeconds: cycle / 2 });
    const ring = screen.getByRole('progressbar', { name: 'Extraction cycle' });
    expect(ring).toHaveAttribute('aria-valuenow', '50');
    expect(ring).toHaveAttribute('aria-valuetext', `${formatClock(cycle / 2)} left in this cycle`);
  });

  it('badges only the elements the Codex does not hold yet as New', () => {
    renderMining({ discoveredElementIds: [26] });
    const list = screen.getByText('Element to Mine').parentElement as HTMLElement;
    expect(within(list).getAllByText('New')).toHaveLength(elements.length - 1);
    const ironRow = within(list).getByText('Iron').closest('button') as HTMLElement;
    expect(within(ironRow).queryByText('New')).not.toBeInTheDocument();
  });

  it('renders the whole planet above the countdown as a decorative figure', async () => {
    const visualSpec = getBodyVisualSpec('seed-a', { id: 'mars', kind: 'planet' });
    renderMining({ visualSpec });
    const planet = screen.getByTestId('mining-planet');
    expect(planet.className).toContain('pointer-events-none');
    expect(planet.className).toContain('aspect-square');
    expect(planet.getAttribute('aria-hidden')).toBe('true');
    const art = await screen.findByTestId('celestial-body-art');
    expect(art.getAttribute('data-ring-count')).toBe(String(visualSpec.ringCount));
    expect(art.getAttribute('data-palette-id')).toBe(String(visualSpec.paletteId));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    // Reading order: heading, then planet, then the extraction countdown below it.
    const ring = screen.getByRole('progressbar', { name: 'Extraction cycle' });
    expect(planet.compareDocumentPosition(ring)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows no planet figure without a visual spec', () => {
    renderMining();
    expect(screen.queryByTestId('mining-planet')).not.toBeInTheDocument();
  });

  it('shows an explanatory message instead of the cycle and the element list when there is nothing to mine', () => {
    renderMining({ elements: [] });
    expect(screen.getByText(/nothing to mine/i)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Extraction cycle' })).not.toBeInTheDocument();
    expect(screen.queryByText('Element to Mine')).not.toBeInTheDocument();
  });

  it('lays each element row out as abbrev, name, rarity, held count last', () => {
    renderMining();
    const list = screen.getByText('Element to Mine').parentElement as HTMLElement;
    const hydrogenRow = within(list).getByText('Hydrogen').closest('button') as HTMLElement;
    expect(within(hydrogenRow).getByText('3')).toBeInTheDocument();
    expect(hydrogenRow.lastElementChild?.textContent).toContain('3');
  });

  it('keeps Tap to accelerate out of the scrollable content (it lives in the dock)', () => {
    renderMining({ selectedElement: hydrogen });
    expect(screen.queryByRole('button', { name: /Tap to accelerate/ })).not.toBeInTheDocument();
  });
});

describe('MiningActionDock', () => {
  it('forwards tap tiers with no combo subtext under the button', async () => {
    const onAccelerate = vi.fn();
    render(<MiningActionDock canAccelerate onAccelerate={onAccelerate} onTakeOff={vi.fn()} />);
    const button = screen.getByRole('button', { name: /Tap to accelerate/ });
    await userEvent.click(button);
    await userEvent.click(button);
    expect(onAccelerate.mock.calls).toEqual([[0], [1]]);
    expect(screen.queryByText(/Combo:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Per tap:/)).not.toBeInTheDocument();
  });
});
