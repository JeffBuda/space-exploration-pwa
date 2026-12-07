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
  tierId: 'recon',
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
    const glyph = screen.getByTestId('probe-marker-recon');
    expect(glyph).toHaveAttribute('transform', `translate(${lyToCanvasPx(2)}, ${lyToCanvasPx(1)})`);
    expect(screen.getByTestId('probe-marker-readout')).toHaveTextContent('7.5 LY');
  });

  it('pins the marker to its last system when the destination is still in the fog', () => {
    renderLayer([marker({ toNodeId: 'unknown', progressRatio: 0.9 })]);
    expect(screen.getByTestId('probe-marker-recon')).toHaveAttribute(
      'transform',
      'translate(0, 0)'
    );
  });

  it('draws nothing for a probe whose last system is not on the map', () => {
    renderLayer([marker({ fromNodeId: 'missing' })]);
    expect(screen.queryByTestId('probe-marker-recon')).not.toBeInTheDocument();
  });

  it('draws Recon and Survey with distinct glyphs', () => {
    renderLayer([marker(), marker({ id: 'p2', tierId: 'survey' })]);
    const recon = screen.getByTestId('probe-marker-recon').querySelector('path');
    const survey = screen.getByTestId('probe-marker-survey').querySelector('path');
    expect(recon?.getAttribute('d')).not.toBe(survey?.getAttribute('d'));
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
    expect(screen.getByTestId('probe-marker-recon')).toHaveAttribute(
      'transform',
      `translate(${x}, ${y})`
    );
  });
});
