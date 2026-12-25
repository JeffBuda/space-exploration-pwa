import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { MapBadge } from '@/lib/mapBadges';
import { MapBadgeKey } from './MapBadgeKey';
import { MapBadgeLines } from './MapBadgeLines';
import { StarNodeBadges } from './StarNodeBadges';

const badge = (over: Partial<MapBadge> = {}): MapBadge => ({
  kind: 'delivery',
  tone: 'info',
  count: 1,
  summary: '1 delivery due',
  lines: ['Deliver Ada Okafor · 2h left'],
  ...over,
});

function renderRow(badges: readonly MapBadge[]) {
  return render(
    <svg>
      <StarNodeBadges badges={badges} />
    </svg>
  );
}

describe('StarNodeBadges', () => {
  it('draws one chip per badge, centred above the star and hidden from screen readers', () => {
    renderRow([badge(), badge({ kind: 'colony', tone: 'success' }), badge({ kind: 'bot' })]);
    const row = screen.getByTestId('star-badges');
    expect(row).toHaveAttribute('aria-hidden', 'true');
    expect(row.querySelectorAll('[data-testid^="map-badge-"]')).toHaveLength(3);
    const offsets = [...row.children].map((chip) =>
      Number(/translate\(([-\d.]+),/.exec(chip.getAttribute('transform') ?? '')?.[1])
    );
    expect(offsets).toEqual([-26, 0, 26]);
  });

  it('shows a count only beside a chip that stands for several items', () => {
    renderRow([badge({ count: 3 }), badge({ kind: 'colony' })]);
    expect(screen.getByTestId('map-badge-count-delivery')).toHaveTextContent('3');
    expect(screen.queryByTestId('map-badge-count-colony')).not.toBeInTheDocument();
  });

  it('tells tones apart without colour: dashed for attention, filled for a fault', () => {
    renderRow([
      badge({ tone: 'warning' }),
      badge({ kind: 'bot', tone: 'danger' }),
      badge({ kind: 'colony', tone: 'success' }),
    ]);
    const ring = (kind: string) => screen.getByTestId(`map-badge-${kind}`).querySelector('circle');
    expect(ring('delivery')?.getAttribute('stroke-dasharray')).toBe('3 2');
    expect(ring('colony')?.getAttribute('stroke-dasharray')).toBeNull();
    expect(ring('bot')?.getAttribute('fill')).toBe('hsl(var(--color-danger))');
    expect(ring('colony')?.getAttribute('fill')).toBe('hsl(var(--background))');
  });

  it('puts a dot in the bot chip only', () => {
    renderRow([badge({ kind: 'bot' }), badge({ kind: 'freighter' })]);
    expect(screen.getByTestId('map-badge-bot').querySelectorAll('circle')).toHaveLength(2);
    expect(screen.getByTestId('map-badge-freighter').querySelectorAll('circle')).toHaveLength(1);
  });
});

describe('MapBadgeKey', () => {
  it('names each kind in use', () => {
    render(<MapBadgeKey kinds={['delivery', 'freighter']} />);
    const key = screen.getByRole('list', { name: 'Map badges' });
    expect(key).toHaveTextContent('Delivery due');
    expect(key).toHaveTextContent('Freighter to breach');
    expect(key).not.toHaveTextContent('Mining colony');
  });

  it('renders nothing when no badge is on the map', () => {
    render(<MapBadgeKey kinds={[]} />);
    expect(screen.queryByTestId('map-badge-key')).not.toBeInTheDocument();
  });
});

describe('MapBadgeLines', () => {
  it('lists every item of every badge under its kind', () => {
    render(
      <MapBadgeLines
        badges={[
          badge({
            count: 2,
            lines: ['Deliver Ada Okafor · 2h left', 'Deliver 12 Fe · no deadline'],
          }),
          badge({ kind: 'bot', tone: 'danger', lines: ['Freighter Bot · stopped on a fault'] }),
        ]}
      />
    );
    const lines = screen.getByRole('list', { name: 'On this star' });
    expect(lines.querySelectorAll('li')).toHaveLength(3);
    expect(lines).toHaveTextContent('Delivery due');
    expect(lines).toHaveTextContent('Hacked bot');
    expect(lines).toHaveTextContent('Deliver 12 Fe · no deadline');
  });

  it('renders nothing without badges', () => {
    render(<MapBadgeLines />);
    expect(screen.queryByTestId('map-badge-lines')).not.toBeInTheDocument();
  });
});
