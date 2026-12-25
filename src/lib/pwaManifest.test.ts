import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BACKGROUND_HSL_TOKEN,
  PWA_BACKGROUND_COLOR,
  PWA_BASE_PATH,
  buildPwaManifest,
  hslTokenToHex,
  navigateFallbackDenylist,
} from './pwaManifest';

const ROOT = process.cwd();
const read = (relativePath: string): string => readFileSync(join(ROOT, relativePath), 'utf8');

/** Width/height from a PNG's IHDR chunk. */
function pngSize(relativePath: string): string {
  const bytes = readFileSync(join(ROOT, relativePath));
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

describe('hslTokenToHex', () => {
  it('converts the shadcn "H S% L%" token format', () => {
    expect(hslTokenToHex('0 0% 100%')).toBe('#ffffff');
    expect(hslTokenToHex('0 0% 0%')).toBe('#000000');
    expect(hslTokenToHex('120 100% 50%')).toBe('#00ff00');
    expect(hslTokenToHex('230 40% 6%')).toBe('#090b15');
  });

  it('accepts decimals and wraps a 360 hue', () => {
    expect(hslTokenToHex('360 100% 50%')).toBe('#ff0000');
    expect(hslTokenToHex('0 50.5% 50%')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('rejects anything that is not an HSL token', () => {
    expect(() => hslTokenToHex('#090b15')).toThrow('Invalid HSL token');
    expect(() => hslTokenToHex('230 40 6')).toThrow('Invalid HSL token');
  });
});

describe('PWA colors stay in sync with the app theme', () => {
  it('uses the --background token declared in index.css', () => {
    const css = read('src/index.css');
    expect(css).toContain(`--background: ${BACKGROUND_HSL_TOKEN};`);
  });

  it('matches the theme-color meta in index.html', () => {
    expect(read('index.html')).toContain(
      `<meta name="theme-color" content="${PWA_BACKGROUND_COLOR}"`
    );
  });
});

describe('buildPwaManifest', () => {
  const manifest = buildPwaManifest(PWA_BASE_PATH);

  it('is a standalone portrait app scoped to the GitHub Pages base path', () => {
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('portrait');
    expect(manifest.scope).toBe('/space-exploration-pwa/');
    expect(manifest.start_url).toBe(manifest.scope);
    expect(manifest.theme_color).toBe(PWA_BACKGROUND_COLOR);
    expect(manifest.background_color).toBe(PWA_BACKGROUND_COLOR);
  });

  it('follows whatever base the build uses', () => {
    expect(buildPwaManifest('/').scope).toBe('/');
  });

  it('names the app and keeps the short name matching the iOS home-screen title', () => {
    expect(manifest.name.length).toBeGreaterThan(0);
    expect(read('index.html')).toContain(
      `name="apple-mobile-web-app-title" content="${manifest.short_name}"`
    );
  });

  it('declares 192, 512 and maskable 512 icons that exist with the declared size', () => {
    const purposes = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`);
    expect(purposes).toEqual(['192x192:any', '512x512:any', '512x512:maskable']);
    for (const icon of manifest.icons) {
      expect(pngSize(`public/${icon.src}`)).toBe(icon.sizes);
    }
  });

  it('ships the 180x180 apple-touch-icon referenced by index.html', () => {
    expect(read('index.html')).toContain('href="/apple-touch-icon-180x180.png"');
    expect(pngSize('public/apple-touch-icon-180x180.png')).toBe('180x180');
  });

  it('keeps the iOS standalone tags and safe-area viewport in index.html', () => {
    const html = read('index.html');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain(
      'name="apple-mobile-web-app-status-bar-style" content="black-translucent"'
    );
    expect(html).toContain('name="apple-mobile-web-app-title"');
    expect(html).toContain('viewport-fit=cover');
    // Pinch/map zoom must stay available: never lock the viewport scale.
    expect(html).not.toMatch(/user-scalable|maximum-scale/);
  });
});

describe('navigateFallbackDenylist', () => {
  const denied = navigateFallbackDenylist(PWA_BASE_PATH);
  const isDenied = (path: string): boolean => denied.some((re) => re.test(path));

  it('keeps the deployed Storybook, PyBot IDE and API docs out of the offline app-shell fallback', () => {
    expect(isDenied('/space-exploration-pwa/storybook')).toBe(true);
    expect(isDenied('/space-exploration-pwa/storybook/')).toBe(true);
    expect(isDenied('/space-exploration-pwa/storybook/iframe.html')).toBe(true);
    expect(isDenied('/space-exploration-pwa/pybot-ide')).toBe(true);
    expect(isDenied('/space-exploration-pwa/pybot-ide/')).toBe(true);
    expect(isDenied('/space-exploration-pwa/pybot-ide/index.html')).toBe(true);
    expect(isDenied('/space-exploration-pwa/pybot-docs')).toBe(true);
    expect(isDenied('/space-exploration-pwa/pybot-docs/')).toBe(true);
    expect(isDenied('/space-exploration-pwa/pybot-docs/index.html')).toBe(true);
  });

  it('keeps the sibling channels and the version switcher out of the app-shell fallback', () => {
    expect(isDenied('/space-exploration-pwa/dev')).toBe(true);
    expect(isDenied('/space-exploration-pwa/dev/')).toBe(true);
    expect(isDenied('/space-exploration-pwa/dev/storybook/')).toBe(true);
    expect(isDenied('/space-exploration-pwa/prod/1.2.0/')).toBe(true);
    expect(isDenied('/space-exploration-pwa/versions/')).toBe(true);
  });

  it('still falls back to the game shell for every other in-scope path', () => {
    expect(isDenied('/space-exploration-pwa/')).toBe(false);
    expect(isDenied('/space-exploration-pwa/some/deep/link')).toBe(false);
    expect(isDenied('/space-exploration-pwa/storybook-not')).toBe(false);
    expect(isDenied('/space-exploration-pwa/pybot-not')).toBe(false);
    expect(isDenied('/space-exploration-pwa/developer')).toBe(false);
    expect(isDenied('/space-exploration-pwa/versions-not')).toBe(false);
  });

  it('follows a nested bundle base', () => {
    const nested = navigateFallbackDenylist('/space-exploration-pwa/dev/');
    expect(nested.some((re) => re.test('/space-exploration-pwa/dev/storybook/'))).toBe(true);
    expect(nested.some((re) => re.test('/space-exploration-pwa/dev/'))).toBe(false);
  });
});
