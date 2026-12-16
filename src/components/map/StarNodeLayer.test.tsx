import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StarNodeLayer } from './StarNodeLayer';
import type { StarNode } from '@/engine/mapTypes';
import { buildSectorBackdrop } from '@/engine/sectorBackdrop';
import type { MapSystemDetail, StarMapDetail } from '@/lib/mapDetail';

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

function renderLayer(
  nodeTags?: Parameters<typeof StarNodeLayer>[0]['nodeTags'],
  detail?: StarMapDetail
) {
  return render(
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
        detail={detail}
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

describe('StarNodeLayer scan detail', () => {
  const dimmed = (name: string) =>
    screen
      .getByRole('button', { name: new RegExp(`^${name}`, 'i') })
      .classList.contains('opacity-40');
  const system = (systemId: string, hasMineable: boolean): MapSystemDetail => ({
    systemId,
    bodies: [],
    hasMineable,
    port: null,
  });
  const detail = (systems: MapSystemDetail[]): StarMapDetail => ({
    originalSeed: 'seed',
    backdrop: buildSectorBackdrop('seed'),
    systems: Object.fromEntries(systems.map((entry) => [entry.systemId, entry])),
    contractEdgeIds: [],
  });

  it('fades a scanned system with nothing to mine, but not the ship or a mineable one', () => {
    renderLayer(
      undefined,
      detail([system('sol', false), system('dock', true), system('far', false)])
    );
    expect(['SOL', 'DOCK', 'FAR'].map(dimmed)).toEqual([false, false, true]);
  });

  it('never fades a system just because it is unscanned', () => {
    renderLayer(undefined, detail([system('sol', true)]));
    expect(['SOL', 'DOCK', 'FAR'].map(dimmed)).toEqual([false, false, false]);
  });

  it('marks every revealed system outside the scanned set as needing a scan', () => {
    const { container } = renderLayer(
      undefined,
      detail([system('sol', true), system('far', true)])
    );
    const rings = (name: string) =>
      screen
        .getByRole('button', { name: new RegExp(`^${name}`, 'i') })
        .querySelectorAll('circle[stroke-dasharray="3 2"]').length;
    expect(rings('DOCK')).toBe(1);
    expect(rings('FAR')).toBe(0);
    expect(container).toBeTruthy();
  });

  it('keeps the spaceport ring beside the frontier ring', () => {
    renderLayer();
    const dock = screen.getByRole('button', { name: /^DOCK/i });
    expect(dock.querySelectorAll('circle[r="11"]')).toHaveLength(1);
  });
});
