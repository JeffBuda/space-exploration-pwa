import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { lyToCanvasPx } from '@/engine/constants';
import { createProjection } from '@/lib/mapProjection';
import type { StarNode } from '@/engine/mapTypes';
import type { ProbeMarkerView } from '@/lib/probeView';
import { ProbeMarkerLayer } from './ProbeMarkerLayer';

const node = (id: string, x: number, y: number): StarNode => ({
  id,
  name: id,
  x,
  y,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 0,
  resourceHints: [],
});

const NODES = { sol: node('sol', 0, 0), b: node('b', 4, 2) };

const marker = (o: Partial<ProbeMarkerView> = {}): ProbeMarkerView => ({
  id: 'p1',
  tierId: 'recon_mk1',
  fromNodeId: 'sol',
  toNodeId: 'b',
  progressRatio: 0.5,
  remainingLY: 7.5,
  ...o,
});

const renderLayer = (markers: ProbeMarkerView[]) =>
  render(
    <svg>
      <ProbeMarkerLayer markers={markers} nodes={NODES} />
    </svg>
  );

describe('ProbeMarkerLayer', () => {
  it('interpolates along a lane whose ends are both on the map', () => {
    renderLayer([marker()]);
    const glyph = screen.getByTestId('probe-marker-recon_mk1');
    expect(glyph).toHaveAttribute('transform', `translate(${lyToCanvasPx(2)}, ${lyToCanvasPx(1)})`);
    expect(screen.getByTestId('probe-marker-readout')).toHaveTextContent('7.5 LY');
  });

  it('pins the marker to its last system when the destination is still in the fog', () => {
    renderLayer([marker({ toNodeId: 'unknown', progressRatio: 0.9 })]);
    expect(screen.getByTestId('probe-marker-recon_mk1')).toHaveAttribute(
      'transform',
      'translate(0, 0)'
    );
  });

  it('draws nothing for a probe whose last system is not on the map', () => {
    renderLayer([marker({ fromNodeId: 'missing' })]);
    expect(screen.queryByTestId('probe-marker-recon_mk1')).not.toBeInTheDocument();
  });

  it('draws Mk I, Mk II, and Mk III Recon Probes with distinct glyphs', () => {
    renderLayer([
      marker(),
      marker({ id: 'p2', tierId: 'recon_mk2' }),
      marker({ id: 'p3', tierId: 'recon_mk3' }),
    ]);
    const mk1 = screen
      .getByTestId('probe-marker-recon_mk1')
      .querySelector('path')
      ?.getAttribute('d');
    const mk2 = screen
      .getByTestId('probe-marker-recon_mk2')
      .querySelector('path')
      ?.getAttribute('d');
    const mk3 = screen
      .getByTestId('probe-marker-recon_mk3')
      .querySelector('path')
      ?.getAttribute('d');
    expect(new Set([mk1, mk2, mk3]).size).toBe(3);
  });
});

describe('ProbeMarkerLayer projection', () => {
  it('places the marker at the zoom-projected position', () => {
    const projection = createProjection({ x: 10, y: 20, scale: 2 });
    render(
      <svg>
        <ProbeMarkerLayer markers={[marker()]} nodes={NODES} projection={projection} />
      </svg>
    );
    const x = 10 + lyToCanvasPx(2) * 2;
    const y = 20 + lyToCanvasPx(1) * 2;
    expect(screen.getByTestId('probe-marker-recon_mk1')).toHaveAttribute(
      'transform',
      `translate(${x}, ${y})`
    );
  });
});
