import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StarNodeLayer } from './StarNodeLayer';
import type { StarNode } from '@/engine/mapTypes';
import { buildSectorBackdrop } from '@/engine/sectorBackdrop';
import type { MapSystemDetail, StarMapDetail } from '@/lib/mapDetail';
import type { MapBadges } from '@/lib/mapBadges';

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
  detail?: StarMapDetail,
  focusNodeIds?: readonly string[]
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
        focusNodeIds={focusNodeIds}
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

  it('keeps the spaceport diamond beside the frontier ring', () => {
    renderLayer();
    const dock = screen.getByRole('button', { name: /^DOCK/i });
    expect(dock.querySelectorAll('[data-testid="spaceport-mark"]')).toHaveLength(1);
  });
});

describe('StarNodeLayer spaceports and contract route', () => {
  const marks = (name: string) =>
    screen
      .getByRole('button', { name: new RegExp(`^${name}`, 'i') })
      .querySelectorAll('[data-testid="spaceport-mark"]').length;

  it('draws the diamond on a port system only, even when a ★ tag replaces PORT', () => {
    renderLayer({ dock: { text: '★ S', tone: 'codex' } });
    expect(marks('DOCK')).toBe(1);
    expect(marks('SOL')).toBe(0);
    expect(marks('FAR')).toBe(0);
    expect(screen.getByRole('button', { name: /^DOCK/i })).toHaveAttribute(
      'data-spaceport',
      'true'
    );
    expect(screen.getByRole('button', { name: /^SOL/i })).toHaveAttribute(
      'data-spaceport',
      'false'
    );
  });

  it('rings every star on the picked route and gives its last star the destination ring', () => {
    renderLayer(undefined, undefined, ['sol', 'dock', 'far']);
    const ringsOf = (name: string, id: string) =>
      screen
        .getByRole('button', { name: new RegExp(`^${name}`, 'i') })
        .querySelectorAll(`[data-testid="${id}"]`).length;
    expect(ringsOf('SOL', 'focus-path-ring')).toBe(1);
    expect(ringsOf('DOCK', 'focus-path-ring')).toBe(1);
    expect(ringsOf('FAR', 'focus-destination-ring')).toBe(1);
    expect(ringsOf('FAR', 'focus-path-ring')).toBe(0);
  });

  it('keeps the names of route stars readable at any zoom', () => {
    renderLayer(undefined, undefined, ['sol', 'dock']);
    const essential = (name: string) =>
      screen
        .getByRole('button', { name: new RegExp(`^${name}`, 'i') })
        .querySelector('[data-node-label]')
        ?.getAttribute('data-essential');
    expect(essential('DOCK')).toBe('true');
    expect(essential('FAR')).toBe('false');
  });

  it('draws no route rings when nothing is picked', () => {
    renderLayer();
    expect(document.querySelectorAll('[data-testid^="focus-"]')).toHaveLength(0);
  });
});

describe('StarNodeLayer badges', () => {
  const BADGES: MapBadges = {
    far: [
      {
        kind: 'delivery',
        tone: 'warning',
        count: 2,
        summary: '2 deliveries due',
        lines: ['a', 'b'],
      },
      { kind: 'bot', tone: 'danger', count: 1, summary: '1 hacked bot', lines: ['c'] },
    ],
  };

  function renderWithBadges(detail?: StarMapDetail) {
    return render(
      <svg>
        <StarNodeLayer
          nodes={[star('sol'), star('far')]}
          currentLocationId="sol"
          activeRoute={[]}
          inspectedNodeId={null}
          showLabels={false}
          hitSlopSize={44}
          onNodeTap={() => undefined}
          activeTransit={null}
          nodeBadges={BADGES}
          detail={detail}
        />
      </svg>
    );
  }

  it('draws the chips on the star that carries them, even with labels hidden', () => {
    renderWithBadges();
    expect(screen.getAllByTestId('star-badges')).toHaveLength(1);
    expect(screen.getByTestId('map-badge-delivery')).toBeInTheDocument();
    expect(screen.getByTestId('map-badge-bot')).toBeInTheDocument();
  });

  it('describes the badges without changing the name of the star', () => {
    renderWithBadges();
    expect(screen.getByRole('button', { name: 'FAR' })).toHaveAccessibleDescription(
      '2 deliveries due, 1 hacked bot'
    );
    const sol = screen.getByRole('button', { name: 'SOL (Current Location)' });
    expect(sol).not.toHaveAttribute('aria-describedby');
  });

  it('keeps a barren star that carries something at full strength', () => {
    const barren = (id: string): MapSystemDetail => ({
      systemId: id,
      bodies: [],
      hasMineable: false,
      port: null,
    });
    const detail: StarMapDetail = {
      originalSeed: 'seed',
      backdrop: buildSectorBackdrop('seed'),
      systems: { sol: barren('sol'), far: barren('far') },
      contractEdgeIds: [],
    };
    renderWithBadges(detail);
    const far = screen.getByRole('button', { name: /^FAR/ });
    expect(far.getAttribute('class')).not.toContain('opacity-40');
  });
});
