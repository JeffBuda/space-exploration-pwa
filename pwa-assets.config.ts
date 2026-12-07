import { defineConfig } from '@vite-pwa/assets-generator/config';
import { PWA_BACKGROUND_COLOR } from './src/lib/pwaManifest.ts';

/**
 * One-off icon generation: `npm run generate-pwa-assets` renders public/icon.svg into the
 * PNGs the manifest and iOS home-screen need. The generated PNGs are committed, so
 * CI and the Pages deploy never run sharp.
 */
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    transparent: { sizes: [192, 512], favicons: [], padding: 0 },
    maskable: { sizes: [512], padding: 0, resizeOptions: { background: PWA_BACKGROUND_COLOR } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background: PWA_BACKGROUND_COLOR } },
  },
  images: ['public/icon.svg'],
});
