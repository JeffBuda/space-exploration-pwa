import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { CelestialBodyArt } from './CelestialBodyArt';
import { PLANET_GRID_CELLS } from './planetField';

describe('CelestialBodyArt', () => {
  const spec = getBodyVisualSpec('seed-a', { id: 'kepler-b', kind: 'planet' });

  it('paints the spec at full resolution with its identity as data attributes', () => {
    render(<CelestialBodyArt spec={spec} />);
    const art = screen.getByTestId('celestial-body-art');
    expect(art.getAttribute('data-palette-id')).toBe(String(spec.paletteId));
    expect(art.getAttribute('data-style-name')).toBe(spec.styleName);
    expect(art.getAttribute('data-ring-count')).toBe(String(spec.ringCount));
    expect(art.getAttribute('data-grid-cells')).toBe(String(PLANET_GRID_CELLS.FULL));
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain(spec.paletteName);
  });

  it('honours a coarser mosaic grid for scan progression', () => {
    render(<CelestialBodyArt spec={spec} gridCells={10} />);
    expect(screen.getByTestId('celestial-body-art').getAttribute('data-grid-cells')).toBe('10');
  });

  it('renders decorative art hidden from assistive tech', () => {
    render(<CelestialBodyArt spec={spec} decorative />);
    const art = screen.getByTestId('celestial-body-art');
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.getAttribute('role')).toBeNull();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('mutes the colours for an unscanned body', () => {
    render(<CelestialBodyArt spec={spec} muted />);
    expect(screen.getByTestId('celestial-body-art').className).toContain('saturate-[0.15]');
  });

  it('gives a moon no rings in its data attributes', () => {
    const moon = getBodyVisualSpec('seed-a', { id: 'kepler-b1', kind: 'moon' });
    render(<CelestialBodyArt spec={moon} />);
    expect(screen.getByTestId('celestial-body-art').getAttribute('data-ring-count')).toBe('0');
  });
});
