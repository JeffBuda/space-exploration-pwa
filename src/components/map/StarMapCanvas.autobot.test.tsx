/**
 * The Star Map while AutoBot flies the ship: the ship, route and pill follow each new state without a
 * remount, and the view re-centers on the ship only while AutoBot is following it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import type { AutobotPillView } from '@/lib/autobotView';
import { stubPointerEvents, translateOf } from '@/test/mapDom';
import { StarMapCanvas, type StarMapCanvasProps } from './StarMapCanvas';

const node = (id: string, x: number): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});

const NODES = { sol: node('sol', 0), far: node('far', 40) };
const EDGES: RouteEdge[] = [
  { id: 'sol-far', sourceId: 'sol', targetId: 'far', distanceLY: 40, hasPirates: false },
];

function stubMeasuredCanvas() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe() {
        this.cb([{ contentRect: { width: 400, height: 500 } } as ResizeObserverEntry], this);
      }
      unobserve() {}
      disconnect() {}
    }
  );
}

const pill = (overrides: Partial<AutobotPillView> = {}): AutobotPillView => ({
  title: 'AUTOBOT ACTIVE',
  tone: 'active',
  detail: 'Routing · Survey systems · 0/3 systems',
  reason: 'Warping to Far',
  action: { control: 'pause', label: 'Pause' },
  ...overrides,
});

function canvas(props: Partial<StarMapCanvasProps> = {}): StarMapCanvasProps {
  return {
    nodes: NODES,
    edges: EDGES,
    currentLocationId: 'sol',
    routeAnchorId: 'sol',
    activeRoute: [],
    mode: 'edit_route',
    inspectedNodeId: null,
    onModeChange: () => {},
    onEditModeNodeTap: () => {},
    onInfoModeNodeTap: () => {},
    ...props,
  };
}

/** Renders a fresh map, then re-centers AutoBot on Far: the shared arrival step of the follow tests. */
function advanceToFar(
  rerender: ReturnType<typeof render>['rerender'],
  extras: Partial<StarMapCanvasProps> = {}
): void {
  rerender(
    <StarMapCanvas {...canvas({ currentLocationId: 'far', routeAnchorId: 'far', ...extras })} />
  );
}

const starButton = (pattern: RegExp) => screen.getByRole('button', { name: pattern });
const starX = (pattern: RegExp) => translateOf(starButton(pattern)).x;

beforeEach(() => {
  stubPointerEvents();
  stubMeasuredCanvas();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Star Map while AutoBot runs', () => {
  it('shows the charter pill and updates its activity and reason in place', () => {
    const { rerender } = render(
      <StarMapCanvas {...canvas({ autobot: pill(), onAutobotAction: () => {} })} />
    );
    expect(screen.getByTestId('autobot-pill')).toHaveTextContent('Routing · Survey systems');
    expect(screen.getByTestId('autobot-pill')).toHaveTextContent('Warping to Far');

    rerender(
      <StarMapCanvas
        {...canvas({
          autobot: pill({
            detail: 'Scanning · Survey systems · 1/3 systems',
            reason: 'Scanning Far',
            action: { control: 'resume', label: 'Resume' },
            tone: 'hold',
          }),
          onAutobotAction: () => {},
        })}
      />
    );
    const updated = screen.getByTestId('autobot-pill');
    expect(updated).toHaveTextContent('Scanning · Survey systems · 1/3 systems');
    expect(updated).toHaveTextContent('Scanning Far');
    expect(screen.getByRole('button', { name: 'Resume AutoBot' })).toBeInTheDocument();
  });

  it('moves the current-location marker and the route as AutoBot dispatches them', () => {
    const { rerender } = render(<StarMapCanvas {...canvas()} />);
    expect(starButton(/^SOL \(Current Location\)/)).toBeInTheDocument();

    rerender(<StarMapCanvas {...canvas({ currentLocationId: 'far', routeAnchorId: 'far' })} />);
    expect(starButton(/^FAR \(Current Location\)/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^SOL \(Current Location\)/ })).toBeNull();
  });

  it('pans the view to the ship when AutoBot moves it to a new system', () => {
    const { rerender } = render(
      <StarMapCanvas {...canvas({ autobot: pill(), onAutobotAction: () => {} })} />
    );
    const solBefore = starX(/^SOL/);
    advanceToFar(rerender, { autobot: pill(), onAutobotAction: () => {} });
    expect(starX(/^SOL/)).not.toBe(solBefore);
    expect(starX(/^FAR \(Current Location\)/)).toBeGreaterThan(0);
    expect(starX(/^FAR \(Current Location\)/)).toBeLessThan(400);
  });

  it('leaves the view where the player put it when AutoBot is not following', () => {
    const { rerender } = render(<StarMapCanvas {...canvas()} />);
    const solBefore = starX(/^SOL/);
    advanceToFar(rerender);
    expect(starX(/^SOL/)).toBe(solBefore);
  });
});
