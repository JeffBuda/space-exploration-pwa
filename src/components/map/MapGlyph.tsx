import type { ReactNode } from 'react';

export interface MapGlyphProps {
  /** Clamped glyph scale from the map projection (never the raw zoom). */
  scale: number;
  children: ReactNode;
  className?: string;
}

/**
 * Screen-space glyph wrapper: its parent is already translated to the projected position,
 * so the group only applies the clamped glyph scale. The `map-glyph` class keeps stroke
 * widths constant in screen px even through that small scale.
 */
export function MapGlyph({ scale, children, className }: MapGlyphProps) {
  return (
    <g className={className ? `map-glyph ${className}` : 'map-glyph'} transform={`scale(${scale})`}>
      {children}
    </g>
  );
}
