import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CelestialBody } from '@/lib/game';
import { getStarVisualSpec } from '@/engine/celestialAppearance';
import { getStarSpectrum } from '@/engine/systemOrbitLayout';
import { getOrbitBodyVisuals } from '@/engine/systemOrbitVisuals';
import { MAX_ZOOM, MIN_ZOOM } from '@/hooks/useOrbitViewport';
import { StarSystemOrbitView } from './StarSystemOrbitView';

// jsdom has no PointerEvent; a MouseEvent carrying pointerId is enough for the hook.
function stubPointerEvent() {
  class TestPointerEvent extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, init: MouseEventInit & { pointerId?: number } = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  vi.stubGlobal('PointerEvent', TestPointerEvent);
}

beforeAll(stubPointerEvent);

function body(over: Partial<CelestialBody> & Pick<CelestialBody, 'id' | 'name'>): CelestialBody {
  return {
    type: 'planet',
    parentBodyId: null,
    safety: 'safe',
    preScanHints: [],
    scanned: false,
    minableElements: [],
    ...over,
  };
}

const bodies: CelestialBody[] = [
  body({ id: 'p1', name: 'Alpher b', preScanHints: ['O', 'N', 'Ti', 'Fe', 'Si'] }),
  body({ id: 'p2', name: 'Alpher c', safety: 'unsafe', preScanHints: ['C'], scanned: true }),
  body({ id: 'm1', name: 'Alpher b-1', type: 'moon', parentBodyId: 'p1' }),
  body({
    id: 'm2',
    name: 'Alpher b-2',
    type: 'moon',
    parentBodyId: 'p1',
    scanned: true,
    minableElements: [{ symbol: 'Au', extractionDuration: 30 }],
  }),
];

function renderViewAndReturn(onSelectBody = vi.fn()) {
  return render(
    <StarSystemOrbitView
      originalSeed="seed-a"
      systemId="alpher"
      systemName="Alpher"
      bodies={bodies}
      onSelectBody={onSelectBody}
      initialZoom={1}
    />
  );
}

function renderView(onSelectBody = vi.fn()) {
  renderViewAndReturn(onSelectBody);
  return onSelectBody;
}

const zoomOf = () => Number(screen.getByTestId('orbit-world').getAttribute('data-zoom'));

describe('StarSystemOrbitView', () => {
  it('renders the host star in its deterministic spectral colour', () => {
    renderView();
    const { color } = getStarSpectrum('seed-a', 'alpher');
    expect(screen.getByTestId('orbit-star')).toHaveAttribute('data-star-color', color);
  });

  it('renders the host star with its canonical corona and spectral class', () => {
    renderView();
    const spec = getStarVisualSpec('seed-a', 'alpher');
    const star = screen.getByTestId('orbit-star');
    expect(star).toHaveAttribute('data-spectral-class', spec.spectralClass);
    expect(star).toHaveAttribute('data-corona-color', spec.coronaColor);
  });

  it('renders a marker and compact label for every planet and moon', () => {
    renderView();
    for (const b of bodies) {
      expect(screen.getByTestId(`orbit-body-${b.id}`)).toBeInTheDocument();
    }
    expect(screen.getByText('O, N, Ti +2')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
    expect(screen.getByText('Au')).toBeInTheDocument();
    expect(screen.getByText('No hints')).toBeInTheDocument();
  });

  it('shows a warning icon only for scanned unsafe bodies', () => {
    renderView();
    expect(screen.getAllByRole('img', { name: 'Unsafe' })).toHaveLength(1);
    expect(screen.getByTestId('orbit-body-p2')).toContainElement(
      screen.getByRole('img', { name: 'Unsafe' })
    );
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
  });

  it('keeps safety hidden (labels, icon, colour) for unscanned bodies', () => {
    render(
      <StarSystemOrbitView
        originalSeed="seed-a"
        systemId="alpher"
        systemName="Alpher"
        bodies={[body({ id: 'u1', name: 'Alpher u', safety: 'unsafe' })]}
      />
    );
    const marker = screen.getByTestId('orbit-body-u1');
    expect(marker).toHaveAttribute('aria-label', 'Alpher u, planet, unscanned');
    expect(screen.queryByRole('img', { name: 'Unsafe' })).not.toBeInTheDocument();
    const sphere = marker.querySelector('[data-testid="orbit-sphere"]');
    expect(sphere).toHaveAttribute('data-scanned', 'false');
    expect(marker.querySelector('[data-testid="orbit-safety-rim"]')).toHaveAttribute(
      'stroke',
      'hsl(var(--border))'
    );
  });

  it('tints the safety rim only for scanned bodies', () => {
    renderView();
    const rimOf = (id: string) =>
      screen.getByTestId(`orbit-body-${id}`).querySelector('[data-testid="orbit-safety-rim"]');
    expect(rimOf('p2')).toHaveAttribute('stroke', 'hsl(var(--destructive))');
    expect(rimOf('m2')).toHaveAttribute('stroke', 'hsl(var(--primary))');
    expect(rimOf('p1')).toHaveAttribute('stroke', 'hsl(var(--border))');
    expect(
      screen.getByTestId('orbit-body-m2').querySelector('[data-testid="orbit-sphere"]')
    ).toHaveAttribute('data-scanned', 'true');
  });

  it('draws tilted rings on the ringed bodies the seeded spec assigns', () => {
    renderView();
    const ringed = bodies.filter(
      (b) => getOrbitBodyVisuals('seed-a', b.id, b.type === 'moon').ringCount > 0
    );
    for (const b of ringed) {
      const marker = screen.getByTestId(`orbit-body-${b.id}`);
      expect(marker.querySelector('[data-testid="orbit-sphere"]')).toHaveAttribute(
        'data-ring-count',
        String(getOrbitBodyVisuals('seed-a', b.id, b.type === 'moon').ringCount)
      );
      expect(marker.querySelectorAll('path').length).toBeGreaterThan(0);
    }
    for (const b of bodies.filter((x) => x.type === 'moon')) {
      expect(
        screen.getByTestId(`orbit-body-${b.id}`).querySelector('[data-testid="orbit-sphere"]')
      ).toHaveAttribute('data-ring-count', '0');
    }
  });

  it('renders a seeded starfield behind the world', () => {
    renderView();
    const field = screen.getByTestId('orbit-starfield');
    const stars = field.querySelectorAll('circle');
    expect(stars.length).toBe(72);
    for (const star of stars) {
      const cx = Number(star.getAttribute('cx'));
      const cy = Number(star.getAttribute('cy'));
      expect(cx).toBeGreaterThanOrEqual(0);
      expect(cx).toBeLessThanOrEqual(390);
      expect(cy).toBeGreaterThanOrEqual(0);
      expect(cy).toBeLessThanOrEqual(440);
    }
  });

  it('rings only the selected body', () => {
    render(
      <StarSystemOrbitView
        originalSeed="seed-a"
        systemId="alpher"
        systemName="Alpher"
        bodies={bodies}
        selectedBodyId="p1"
      />
    );
    expect(screen.getAllByTestId('orbit-selection-ring')).toHaveLength(1);
    expect(screen.getByTestId('orbit-body-p1')).toContainElement(
      screen.getByTestId('orbit-selection-ring')
    );
    expect(screen.getByTestId('orbit-body-p1')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('orbit-body-p2')).toHaveAttribute('aria-pressed', 'false');
  });

  it('tapping or keying a body selects it', async () => {
    const onSelect = renderView();
    await userEvent.click(screen.getByTestId('orbit-body-p2'));
    expect(onSelect).toHaveBeenLastCalledWith(bodies[1]);
    fireEvent.keyDown(screen.getByTestId('orbit-body-m1'), { key: 'Enter' });
    expect(onSelect).toHaveBeenLastCalledWith(bodies[2]);
    fireEvent.keyDown(screen.getByTestId('orbit-body-m1'), { key: 'a' });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it('gives every body at least a 44px touch target at every zoom level', async () => {
    renderView();
    const size = () => Number(screen.getAllByTestId('orbit-hit')[0].getAttribute('width'));
    expect(size() * zoomOf()).toBeGreaterThanOrEqual(44);
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(size() * zoomOf()).toBeGreaterThanOrEqual(43.99);
    await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(size() * zoomOf()).toBeGreaterThanOrEqual(43.99);
  });

  it('sizes touch targets from the rendered width so they stay 44 CSS px', async () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly cb: () => void) {}
        observe(el: Element) {
          observe(el);
          this.cb();
        }
        disconnect = disconnect;
      }
    );
    const rect = vi
      .spyOn(SVGSVGElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ width: 195 } as DOMRect);
    try {
      const { unmount } = renderViewAndReturn();
      const width = Number(screen.getAllByTestId('orbit-hit')[0].getAttribute('width'));
      // 390-unit viewBox shown at 195px => 0.5 px/unit => 44px needs 88 units at 1x.
      expect(width).toBeCloseTo(88);
      await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
      const zoomed = Number(screen.getAllByTestId('orbit-hit')[0].getAttribute('width'));
      expect(zoomed * zoomOf() * 0.5).toBeCloseTo(44);
      unmount();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      rect.mockRestore();
      vi.unstubAllGlobals();
      stubPointerEvent();
    }
  });

  it('zoom buttons stay within bounds and Center on star restores 1x', async () => {
    renderView();
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
    for (let i = 0; i < 10; i++) await userEvent.click(zoomIn);
    expect(zoomOf()).toBe(MAX_ZOOM);
    expect(zoomIn).toBeDisabled();
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' });
    for (let i = 0; i < 20; i++) await userEvent.click(zoomOut);
    expect(zoomOf()).toBeLessThanOrEqual(MIN_ZOOM);
    expect(zoomOut).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Center on star' }));
    expect(zoomOf()).toBe(1);
  });

  it('opens a vast system zoomed out to fit and lets you zoom out that far', async () => {
    render(
      <StarSystemOrbitView
        originalSeed="seed-a"
        systemId="alpher"
        systemName="Alpher"
        bodies={bodies}
      />
    );
    const fit = zoomOf();
    expect(fit).toBeLessThan(MIN_ZOOM);
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoomOf()).toBeGreaterThan(fit);
  });

  it('Center on star returns to the fit zoom a crowded system started at', async () => {
    render(
      <StarSystemOrbitView
        originalSeed="seed-a"
        systemId="alpher"
        systemName="Alpher"
        bodies={bodies}
        initialZoom={0.6}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoomOf()).toBeGreaterThan(0.6);
    await userEvent.click(screen.getByRole('button', { name: 'Center on star' }));
    expect(zoomOf()).toBeCloseTo(0.6);
  });

  it('honours and clamps initialZoom', () => {
    const { unmount } = render(
      <StarSystemOrbitView
        originalSeed="seed-a"
        systemId="alpher"
        systemName="Alpher"
        bodies={bodies}
        initialZoom={9}
      />
    );
    expect(zoomOf()).toBe(MAX_ZOOM);
    unmount();
  });

  it('mouse wheel zooms', () => {
    renderView();
    const svg = screen.getByRole('group', { name: 'Alpher orbit diagram' });
    fireEvent.wheel(svg, { deltaY: -100 });
    expect(zoomOf()).toBeGreaterThan(1);
    fireEvent.wheel(svg, { deltaY: 100 });
    fireEvent.wheel(svg, { deltaY: 100 });
    expect(zoomOf()).toBeLessThan(1);
  });

  it('pinches to zoom with two pointers', () => {
    renderView();
    const svg = screen.getByRole('group', { name: 'Alpher orbit diagram' });
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerDown(svg, { pointerId: 2, clientX: 140, clientY: 100 });
    fireEvent.pointerMove(svg, { pointerId: 2, clientX: 220, clientY: 100 });
    expect(zoomOf()).toBeCloseTo(3 > MAX_ZOOM ? MAX_ZOOM : 3);
    fireEvent.pointerUp(svg, { pointerId: 2 });
    fireEvent.pointerUp(svg, { pointerId: 1 });
  });

  it('pans on drag but a plain tap does not pan', () => {
    renderView();
    const svg = screen.getByRole('group', { name: 'Alpher orbit diagram' });
    const translate = () => screen.getByTestId('orbit-world').getAttribute('transform');
    const before = translate();
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 102, clientY: 101 });
    expect(translate()).toBe(before);
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 140, clientY: 120 });
    expect(translate()).not.toBe(before);
    fireEvent.pointerCancel(svg, { pointerId: 1 });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 300, clientY: 300 });
  });

  it('keeps panning with the remaining finger after a pinch ends', () => {
    renderView();
    const svg = screen.getByRole('group', { name: 'Alpher orbit diagram' });
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerDown(svg, { pointerId: 2, clientX: 140, clientY: 100 });
    fireEvent.pointerUp(svg, { pointerId: 2 });
    const before = screen.getByTestId('orbit-world').getAttribute('transform');
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 160, clientY: 160 });
    expect(screen.getByTestId('orbit-world').getAttribute('transform')).not.toBe(before);
  });
});
