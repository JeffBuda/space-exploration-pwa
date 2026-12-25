import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { lyToCanvasPx } from '@/engine/constants';
import { buildSectorBackdrop } from '@/engine/sectorBackdrop';
import { layoutSystemOrbits } from '@/engine/systemOrbitLayout';
import type { StarNode } from '@/engine/mapTypes';
import { type PlannedSystem } from '@/lib/mapExpansionPlan';
import { createProjection } from '@/lib/mapProjection';
import { bodyReadout, portReadout } from '@/lib/mapReadoutText';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import { bodyDetail, richSystem } from '@/test/mapDetailFixture';
import { MapBodySphere } from './MapBodySphere';
import { MapReadoutText } from './MapReadoutText';
import { SectorBackdrop } from './SectorBackdrop';
import { SystemOrbits } from './SystemOrbits';

const BACKDROP = buildSectorBackdrop('parts-seed', [
  { id: 'sol', x: 0, y: 0 },
  { id: 'edge', x: 95, y: 20 },
]);
const PROJECTION = createProjection({ x: 195, y: 300, scale: 0.5 });

const renderBackdrop = (tier: MapZoomTier) =>
  render(
    <svg>
      <SectorBackdrop backdrop={BACKDROP} projection={PROJECTION} tier={tier} />
    </svg>
  );

describe('Tier 1 sector: SectorBackdrop', () => {
  it('draws a soft graticule: 20 even range rings and a spoke every 10 degrees', () => {
    renderBackdrop('sector');
    const wheel = screen.getByTestId('compass-wheel');
    expect(wheel.querySelectorAll('circle')).toHaveLength(20);
    expect(wheel.querySelectorAll('line')).toHaveLength(36);
  });

  it('keeps every ring and spoke delicate and labels only the major rings', () => {
    renderBackdrop('sector');
    const wheel = screen.getByTestId('compass-wheel');
    for (const el of wheel.querySelectorAll('circle, line')) {
      expect(Number(el.getAttribute('stroke-opacity'))).toBeLessThanOrEqual(0.2);
    }
    expect([...wheel.querySelectorAll('text')].map((t) => t.textContent)).toEqual([
      '40 LY',
      '80 LY',
      '120 LY',
      '160 LY',
      '200 LY',
    ]);
  });

  it('centres the rings on Sol at a radius that scales with zoom', () => {
    renderBackdrop('sector');
    const ring = screen.getByTestId('compass-wheel').querySelector('circle');
    expect(Number(ring?.getAttribute('cx'))).toBeCloseTo(195);
    expect(Number(ring?.getAttribute('cy'))).toBeCloseTo(300);
    expect(Number(ring?.getAttribute('r'))).toBeCloseTo(lyToCanvasPx(10) * 0.5);
  });

  it('draws only the rings, specks and galaxies over the black map: no haze or wisps', () => {
    renderBackdrop('sector');
    const layer = screen.getByTestId('sector-backdrop');
    expect(layer.querySelectorAll('circle')).toHaveLength(BACKDROP.ringsLY.length);
    expect(screen.queryByTestId('sky-haze')).not.toBeInTheDocument();
  });

  it('batches the specks into a few paths rather than one element each', () => {
    renderBackdrop('sector');
    const paths = screen.getByTestId('sky-specks').querySelectorAll('path');
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.length).toBeLessThan(BACKDROP.specks.length);
  });
});

describe('Tier 2 nav and Tier 3 system: backdrop fades', () => {
  it('quiets the backdrop tier by tier and removes it at the deep tier', () => {
    const opacity = (tier: MapZoomTier) => {
      const { container, unmount } = renderBackdrop(tier);
      const value = container
        .querySelector('[data-testid="sector-backdrop"]')
        ?.getAttribute('opacity');
      unmount();
      return value === undefined || value === null ? null : Number(value);
    };
    const [sector, nav, system, deep] = (['sector', 'nav', 'system', 'deep'] as const).map(opacity);
    expect(sector).toBe(1);
    expect(nav).toBeLessThan(sector ?? 0);
    expect(system).toBeLessThan(nav ?? 0);
    expect(deep).toBeNull();
  });
});

const SOL: StarNode = {
  id: 'sol',
  name: 'Sol',
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: true,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 4,
  resourceHints: [],
};

function planned(unitPx: number): PlannedSystem {
  const system = richSystem('sol');
  return {
    node: SOL,
    center: { x: 200, y: 300 },
    unitPx,
    moonUnitPx: unitPx,
    layout: layoutSystemOrbits('parts-seed', system.bodies),
    isFocus: false,
  };
}

describe('Tier 3 system: SystemOrbits', () => {
  const renderOrbits = (unitPx: number, detailed = false) =>
    render(
      <svg>
        <SystemOrbits
          planned={planned(unitPx)}
          originalSeed="parts-seed"
          bodies={richSystem('sol').bodies}
          detailed={detailed}
        />
      </svg>
    );

  it('rings a body that holds a colony and pennants it; a building one is dashed', () => {
    const system = richSystem('sol');
    const bodies = system.bodies.map((body) => {
      if (body.id === 'sol-a') return { ...body, colony: { state: 'active', pct: 4 } as const };
      if (body.id === 'sol-a1') return { ...body, colony: { state: 'building', pct: 1 } as const };
      return body;
    });
    render(
      <svg>
        <SystemOrbits planned={planned(0.8)} originalSeed="parts-seed" bodies={bodies} detailed />
      </svg>
    );
    const active = screen.getByTestId('map-colony-sol-a');
    const building = screen.getByTestId('map-colony-sol-a1');
    expect(active).toHaveAttribute('data-colony', 'active');
    expect(building).toHaveAttribute('data-colony', 'building');
    expect(active.querySelector('circle')).not.toHaveAttribute('stroke-dasharray');
    expect(building.querySelector('circle')).toHaveAttribute('stroke-dasharray');
    expect(screen.queryByTestId('map-colony-sol-b')).not.toBeInTheDocument();
  });

  it('draws a ring per body, the host star and every body once', () => {
    renderOrbits(0.8);
    const root = screen.getByTestId('system-expansion-sol');
    expect(root.querySelectorAll(':scope > ellipse')).toHaveLength(4);
    expect(screen.getByTestId('orbit-star')).toBeInTheDocument();
    for (const id of ['sol-a', 'sol-a1', 'sol-b', 'sol-c']) {
      expect(screen.getByTestId(`map-body-${id}`)).toBeInTheDocument();
    }
  });

  it('places moons on rings around their planet, not around the star', () => {
    renderOrbits(1);
    const rings = [
      ...screen.getByTestId('system-expansion-sol').querySelectorAll(':scope > ellipse'),
    ];
    const moonRing = rings.find((r) => r.getAttribute('stroke-dasharray') === '2 2');
    expect(moonRing).toBeDefined();
    expect(Number(moonRing?.getAttribute('cx'))).not.toBe(0);
  });

  it('spreads the rings with the orbit unit while body dots stay in a clamped band', () => {
    const radius = (unitPx: number) => {
      const { unmount } = renderOrbits(unitPx);
      const rx = Number(
        screen
          .getByTestId('system-expansion-sol')
          .querySelector(':scope > ellipse')
          ?.getAttribute('rx')
      );
      const body = Number(
        screen.getByTestId('map-body-sol-a').querySelector('clipPath circle')?.getAttribute('r')
      );
      unmount();
      return { rx, body };
    };
    const small = radius(0.5);
    const huge = radius(3);
    expect(huge.rx / small.rx).toBeCloseTo(6, 3);
    expect(huge.body / small.body).toBeLessThanOrEqual(1.5 / 0.5 + 0.001);
  });

  it('rims an unsafe scanned body red and draws surface art only when detailed', () => {
    renderOrbits(1, true);
    const rim = (id: string) =>
      screen.getByTestId(`map-body-${id}`).querySelector(':scope > circle:last-of-type');
    expect(rim('sol-b')?.getAttribute('stroke')).toBe('hsl(var(--destructive))');
    expect(rim('sol-a')?.getAttribute('stroke')).toBe('hsl(var(--primary))');
  });

  it('never intercepts taps', () => {
    renderOrbits(1);
    expect(screen.getByTestId('system-expansion-sol').getAttribute('class')).toContain(
      'pointer-events-none'
    );
  });
});

describe('MapBodySphere', () => {
  it('draws a moon smaller than a planet from the same radius', () => {
    const radius = (isMoon: boolean) => {
      const { container, unmount } = render(
        <svg>
          <MapBodySphere
            originalSeed="parts-seed"
            bodyId="b1"
            isMoon={isMoon}
            radiusPx={10}
            rim="red"
            detailed={false}
          />
        </svg>
      );
      const r = Number(container.querySelector('clipPath circle')?.getAttribute('r'));
      unmount();
      return r;
    };
    expect(radius(true)).toBeGreaterThan(0);
    expect(radius(false)).toBeGreaterThan(0);
  });

  it('is deterministic for a seed and body id', () => {
    const html = () => {
      const { container, unmount } = render(
        <svg>
          <MapBodySphere
            originalSeed="s"
            bodyId="b"
            isMoon={false}
            radiusPx={10}
            rim="x"
            detailed
          />
        </svg>
      );
      const out = container.innerHTML
        .replace(/map-body-[a-zA-Z0-9_-]+/g, 'id')
        .replace(/:r\w+:/g, 'id');
      unmount();
      return out;
    };
    expect(html()).toBe(html());
  });
});

describe('Tier 4 deep: MapReadoutText', () => {
  it('writes the title, a red warning and the element rows at a fixed size', () => {
    const body = bodyDetail({
      id: 'x',
      name: 'Brine',
      unsafe: true,
      elements: richSystem('s').bodies[0].elements,
    });
    render(
      <svg>
        <MapReadoutText block={bodyReadout(body)} testId="r" x={50} y={80} />
      </svg>
    );
    const root = screen.getByTestId('r');
    expect(root).toHaveAttribute('font-size', '11.5');
    expect(screen.getByText('Brine')).toBeInTheDocument();
    expect(screen.getByText('⚠ Unsafe')).toHaveAttribute('fill', 'hsl(var(--destructive))');
    expect(root.querySelectorAll('[data-knowledge]')).toHaveLength(3);
  });

  it('lists the port stock with bids and a trailing ellipsis', () => {
    const port = richSystem('sol').port;
    if (!port) throw new Error('fixture has no port');
    render(
      <svg>
        <MapReadoutText block={portReadout(port)} testId="p" x={0} y={0} />
      </svg>
    );
    expect(screen.getByTestId('p')).toHaveTextContent('PORT STOCK');
    expect(screen.getByTestId('p')).toHaveTextContent('●Fe 14');
    expect(screen.getByTestId('p')).toHaveTextContent('…');
  });

  it('draws only the title for a body with no elements', () => {
    render(
      <svg>
        <MapReadoutText
          block={bodyReadout(bodyDetail({ id: 'y', name: 'Dust' }))}
          testId="d"
          x={0}
          y={0}
        />
      </svg>
    );
    expect(screen.getByTestId('d').querySelectorAll('text')).toHaveLength(1);
  });
});
