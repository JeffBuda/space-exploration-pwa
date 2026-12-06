import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CelestialBody } from '@/lib/game';
import { BodyInfoCard } from './BodyInfoCard';

const BODY: CelestialBody = {
  id: 'k:p0',
  name: 'Kepler b',
  type: 'planet',
  parentBodyId: null,
  safety: 'unsafe',
  preScanHints: ['Fe', 'Ni'],
  scanned: false,
  minableElements: [
    { symbol: 'Fe', extractionDuration: 30 },
    { symbol: 'Au', extractionDuration: 60 },
  ],
  landingDuration: 20,
};

describe('BodyInfoCard', () => {
  it('hides safety and shows only spectral hints before the body is scanned', () => {
    render(<BodyInfoCard body={BODY} />);
    const card = screen.getByTestId('body-info-card');
    expect(card).toHaveTextContent('Kepler b');
    expect(card).toHaveTextContent('Unscanned');
    expect(card).not.toHaveTextContent('Unsafe');
    expect(card).toHaveTextContent('Spectral hints');
    expect(card).toHaveTextContent('Fe');
    expect(card).toHaveTextContent('Ni');
    expect(card).not.toHaveTextContent('Au');
    expect(card).toHaveTextContent('scan on arrival');
  });

  it('reveals safety and every minable resource once scanned', () => {
    render(<BodyInfoCard body={{ ...BODY, scanned: true }} />);
    const card = screen.getByTestId('body-info-card');
    expect(card).toHaveTextContent('Unsafe');
    expect(card).not.toHaveTextContent('Unscanned');
    expect(card).toHaveTextContent('Resources');
    expect(card).toHaveTextContent('Fe');
    expect(card).toHaveTextContent('Au');
    expect(card).not.toHaveTextContent('Ni');
  });

  it('shows a Safe tag for a scanned safe body and names the parent of a moon', () => {
    render(
      <BodyInfoCard
        body={{ ...BODY, type: 'moon', parentBodyId: 'k:p0', safety: 'safe', scanned: true }}
        parentName="Kepler b"
      />
    );
    const card = screen.getByTestId('body-info-card');
    expect(card).toHaveTextContent('Safe');
    expect(card).toHaveTextContent('moon of Kepler b');
  });

  it('says so when nothing is detected', () => {
    render(<BodyInfoCard body={{ ...BODY, preScanHints: [] }} />);
    expect(screen.getByText('None detected')).toBeInTheDocument();
  });
});
