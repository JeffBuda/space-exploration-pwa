import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CelestialBody } from '@/lib/game';
import { BodyInfoCard } from './BodyInfoCard';

const BODY: CelestialBody = {
  id: 'k:p0',
  name: 'Kepler b',
  type: 'planet',
  parentBodyId: null,
  scanned: false,
  minableElements: [
    { symbol: 'Fe', extractionDuration: 30 },
    { symbol: 'Au', extractionDuration: 60 },
  ],
};

describe('BodyInfoCard', () => {
  it('shows no elements before the body is scanned', () => {
    render(<BodyInfoCard body={BODY} />);
    const card = screen.getByTestId('body-info-card');
    expect(card).toHaveTextContent('Kepler b');
    expect(card).toHaveTextContent('Unscanned');
    expect(card).toHaveTextContent('Scan to reveal its elements.');
    expect(card).not.toHaveTextContent('Resources');
    expect(card).not.toHaveTextContent('Fe');
    expect(card).not.toHaveTextContent('Au');
  });

  it('reveals every minable resource once scanned', () => {
    render(<BodyInfoCard body={{ ...BODY, scanned: true }} />);
    const card = screen.getByTestId('body-info-card');
    expect(card).not.toHaveTextContent('Unscanned');
    expect(card).toHaveTextContent('Resources');
    expect(card).toHaveTextContent('Fe');
    expect(card).toHaveTextContent('Au');
  });

  it('names the parent of a moon', () => {
    render(
      <BodyInfoCard
        body={{ ...BODY, type: 'moon', parentBodyId: 'k:p0', scanned: true }}
        parentName="Kepler b"
      />
    );
    expect(screen.getByTestId('body-info-card')).toHaveTextContent('moon of Kepler b');
  });

  it('says so when nothing is detected', () => {
    render(<BodyInfoCard body={{ ...BODY, scanned: true, minableElements: [] }} />);
    expect(screen.getByText('None detected')).toBeInTheDocument();
  });
});
