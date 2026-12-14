import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { StarNode } from '@/engine/mapTypes';
import { StarNodeLabel } from './StarNodeLabel';

const node: StarNode = {
  id: 'aaa',
  name: 'AAA',
  x: 3,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: true,
  safety: 'Safe',
  bodyCount: 2,
  resourceHints: ['He'],
};

function renderLabel(props: Partial<Parameters<typeof StarNodeLabel>[0]> = {}) {
  render(
    <svg>
      <StarNodeLabel node={node} isCurrent={false} isSelected {...props} />
    </svg>
  );
}

describe('StarNodeLabel route annotations', () => {
  it('stacks badge, cumulative energy, then totals under the name', () => {
    renderLabel({
      annotation: { cumulativeEnergy: 9, unaffordable: false },
      totalsLabel: '9 EN · 8m',
    });
    expect(screen.getByText('AAA')).toBeInTheDocument();
    expect(screen.getByText('[FRONTIER]')).toBeInTheDocument();
    expect(screen.getByText('9 EN')).toBeInTheDocument();
    expect(screen.getByText('9 EN · 8m')).toBeInTheDocument();
    const cumulativeY = Number(screen.getByText('9 EN').getAttribute('y'));
    const totalsY = Number(screen.getByText('9 EN · 8m').getAttribute('y'));
    expect(totalsY).toBeGreaterThan(cumulativeY);
  });

  it('draws unaffordable cumulative costs in the danger color', () => {
    renderLabel({ annotation: { cumulativeEnergy: 99, unaffordable: true } });
    expect(screen.getByText('99 EN').getAttribute('fill')).toContain('--color-danger');
  });

  it('hides cumulative labels at low zoom but keeps the totals caption', () => {
    renderLabel({
      annotation: { cumulativeEnergy: 9, unaffordable: false },
      showCumulative: false,
      totalsLabel: '9 EN · 8m',
    });
    expect(screen.queryByText('9 EN')).not.toBeInTheDocument();
    expect(screen.getByText('9 EN · 8m')).toBeInTheDocument();
  });
});
