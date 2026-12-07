/**
 * Web app manifest definition, shared by `vite.config.ts` (build) and the unit tests.
 * Kept free of vite-plugin-pwa types so `src/` never depends on build tooling.
 */

/** GitHub Pages project path: manifest `scope`/`start_url` and the SW scope must match it. */
export const PWA_BASE_PATH = '/space-exploration-pwa/';

/** The dark `--background` HSL token from src/index.css (`H S% L%`). */
export const BACKGROUND_HSL_TOKEN = '230 40% 6%';

/** `theme_color` / `background_color`: the app background so the splash and status bar blend in. */
export const PWA_BACKGROUND_COLOR = hslTokenToHex(BACKGROUND_HSL_TOKEN);

export interface PwaManifestIcon {
  readonly src: string;
  readonly sizes: string;
  readonly type: string;
  readonly purpose?: 'any' | 'maskable';
}

export interface PwaManifest {
  readonly name: string;
  readonly short_name: string;
  readonly description: string;
  readonly display: 'standalone';
  readonly orientation: 'portrait';
  readonly start_url: string;
  readonly scope: string;
  readonly theme_color: string;
  readonly background_color: string;
  readonly icons: readonly PwaManifestIcon[];
}

/** Converts a space-separated `H S% L%` CSS token (the shadcn format) to `#rrggbb`. */
export function hslTokenToHex(token: string): string {
  const match = /^\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\s*$/.exec(token);
  if (!match) throw new Error(`Invalid HSL token: "${token}"`);
  const hue = Number(match[1]) % 360;
  const saturation = Number(match[2]) / 100;
  const lightness = Number(match[3]) / 100;
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number): string => {
    const k = (offset + hue / 30) % 12;
    const value = lightness - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** Icon files generated from `public/icon.svg` (`npm run generate-pwa-assets`). */
export const PWA_ICONS: readonly PwaManifestIcon[] = [
  { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];

/** `base` is the Vite base the app is served from; scope and start URL are pinned to it. */
export function buildPwaManifest(base: string): PwaManifest {
  return {
    name: 'Space Exploration',
    short_name: 'Space Explorer',
    description: 'An idle space exploration game: mine, travel and discover the periodic table.',
    display: 'standalone',
    orientation: 'portrait',
    start_url: base,
    scope: base,
    theme_color: PWA_BACKGROUND_COLOR,
    background_color: PWA_BACKGROUND_COLOR,
    icons: PWA_ICONS,
  };
}

/**
 * Paths inside the SW scope that are NOT the game and must hit the network: the deploy
 * workflows publish Storybook at `<base>storybook/`, so the offline app-shell fallback must
 * never answer for it.
 */
export function navigateFallbackDenylist(base: string): RegExp[] {
  const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [new RegExp(`^${escapedBase}storybook(/|$)`)];
}
