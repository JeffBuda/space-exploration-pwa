/** The planet's picture colours. They are art, not interface chrome, so they live here and not in the CSS tokens. */
export type Rgb = readonly [number, number, number];

export interface PlanetPalette {
  readonly name: string;
  /** Cloud band colours, light to dark; the last one tints the rings. */
  readonly bands: readonly Rgb[];
}

export const PLANET_PALETTES: readonly PlanetPalette[] = [
  {
    name: 'Saturn gold',
    bands: [
      [236, 208, 140],
      [214, 168, 96],
      [188, 134, 74],
      [244, 226, 176],
      [168, 112, 62],
    ],
  },
  {
    name: 'Earth ocean',
    bands: [
      [34, 92, 176],
      [58, 138, 206],
      [236, 242, 248],
      [48, 128, 84],
      [200, 214, 226],
    ],
  },
  {
    name: 'Neptune azure',
    bands: [
      [60, 156, 232],
      [94, 206, 238],
      [34, 104, 200],
      [150, 232, 244],
      [28, 76, 168],
    ],
  },
  {
    name: 'Crimson super-Jovian',
    bands: [
      [198, 52, 46],
      [232, 112, 78],
      [140, 30, 40],
      [246, 178, 128],
      [104, 22, 36],
    ],
  },
  {
    name: 'Violet nebula world',
    bands: [
      [128, 78, 206],
      [182, 118, 232],
      [84, 52, 160],
      [238, 168, 226],
      [60, 36, 128],
    ],
  },
];
