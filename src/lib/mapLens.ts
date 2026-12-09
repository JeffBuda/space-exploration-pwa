/** How the Star Map is coloured: the same map, recoloured by what the player is planning. */
export type MapLens = 'route' | 'codex' | 'risk' | 'ports';

export const MAP_LENS_OPTIONS: readonly { value: MapLens; label: string }[] = [
  { value: 'route', label: 'Route' },
  { value: 'codex', label: '★ Codex' },
  { value: 'risk', label: '☠ Risk' },
  { value: 'ports', label: 'Ports' },
];

/** The lens a pill value names, or null for anything else (such as a deselect). */
export function parseMapLens(value: string): MapLens | null {
  return MAP_LENS_OPTIONS.find((option) => option.value === value)?.value ?? null;
}

/** What the player knows of one lane, with the prior chance shown while it is still unknown. */
export interface LaneIntelView {
  readonly kind: 'pirated' | 'clear' | 'unknown';
  /** e.g. "≈ 1 in 8": the generator's published rate, never the seeded outcome. */
  readonly prior: string;
}
