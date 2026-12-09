import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StarNodeLayer } from './StarNodeLayer';
import type { StarNode } from '@/engine/mapTypes';

const star = (id: string, extra: Partial<StarNode> = {}): StarNode => ({
  id,
  name: id.toUpperCase(),
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
  ...extra,
});

function renderLayer(nodeTags?: Parameters<typeof StarNodeLayer>[0]['nodeTags']) {
  render(
    <svg>
      <StarNodeLayer
        nodes={[
          star('sol'),
          star('dock', { hasSpaceport: true }),
          star('far', { isFrontier: true }),
        ]}
        currentLocationId="sol"
        activeRoute={[]}
        inspectedNodeId={null}
        showLabels
        hitSlopSize={44}
        onNodeTap={() => undefined}
        activeTransit={null}
        nodeTags={nodeTags}
      />
    </svg>
  );
}

describe('StarNodeLayer tags', () => {
  it('falls back to PORT and unscanned when the app supplies no tags', () => {
    renderLayer();
    expect(screen.getByText('PORT')).toBeInTheDocument();
    expect(screen.getByText('unscanned')).toBeInTheDocument();
  });

  it('shows exactly the supplied tags, at a legible size', () => {
    renderLayer({ far: { text: '★ S · Ti', tone: 'codex' } });
    expect(screen.queryByText('PORT')).not.toBeInTheDocument();
    expect(screen.queryByText('unscanned')).not.toBeInTheDocument();
    expect(Number(screen.getByText('★ S · Ti').getAttribute('font-size'))).toBeGreaterThanOrEqual(
      13.4
    );
  });
});
