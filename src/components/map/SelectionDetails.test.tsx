import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { systemSheetFixture } from '@/test/selectionSheetFixture';
import type { SelectionBodiesView, SelectionDetailsView } from '@/lib/selectionSheetView';
import { SelectionDetails } from './SelectionDetails';

const BODIES: SelectionBodiesView = {
  summary: '1 of 3 scanned',
  lines: [
    {
      id: 'a',
      name: 'Zed I',
      kind: 'Planet',
      elements: [
        { symbol: 'Fe', name: 'Iron' },
        { symbol: 'Ni', name: 'Nickel' },
      ],
    },
    { id: 'b', name: 'Zed Ia', kind: 'Moon of Zed I', elements: null },
    { id: 'c', name: 'Zed II', kind: 'Planet', elements: [] },
  ],
};

function systemDetails(bodies: SelectionBodiesView | null): SelectionDetailsView {
  const { details } = systemSheetFixture();
  if (details.kind !== 'system') throw new Error('expected system details');
  return { ...details, bodies };
}

describe('SelectionDetails: a star', () => {
  it('lists no bodies while none are known', () => {
    render(<SelectionDetails details={systemDetails(null)} />);
    expect(screen.queryByTestId('system-body-list')).not.toBeInTheDocument();
    expect(screen.getByText('Visited')).toBeInTheDocument();
  });

  it('heads the list with how many bodies are scanned', () => {
    render(<SelectionDetails details={systemDetails(BODIES)} />);
    const list = screen.getByRole('region', { name: 'Bodies' });
    expect(within(list).getByText('1 of 3 scanned')).toBeInTheDocument();
    expect(within(list).getAllByTestId('system-body-line')).toHaveLength(3);
  });

  it('shows the elements of a scanned body and Not scanned for the rest', () => {
    render(<SelectionDetails details={systemDetails(BODIES)} />);
    const [scanned, unscanned, barren] = screen.getAllByTestId('system-body-line');
    expect(within(scanned).getByText('Zed I')).toBeInTheDocument();
    expect(within(scanned).getByTitle('Iron')).toHaveTextContent('Fe');
    expect(within(scanned).getByTitle('Nickel')).toHaveTextContent('Ni');
    expect(within(unscanned).getByText('Moon of Zed I')).toBeInTheDocument();
    expect(within(unscanned).getByText('Not scanned')).toBeInTheDocument();
    expect(within(barren).getByText('None detected')).toBeInTheDocument();
  });
});

describe('SelectionDetails: a body', () => {
  it('asks for a scan while its elements are unknown, and lists them once known', () => {
    const { rerender } = render(<SelectionDetails details={{ kind: 'body', elements: null }} />);
    expect(screen.getByText('Scan to reveal its elements.')).toBeInTheDocument();
    rerender(
      <SelectionDetails details={{ kind: 'body', elements: [{ symbol: 'Au', name: 'Gold' }] }} />
    );
    expect(screen.getByTitle('Gold')).toHaveTextContent('Au');
  });
});
