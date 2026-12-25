import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';
import { resolveBundleBase } from './src/lib/bundleBase.ts';
import { PWA_BASE_PATH } from './src/lib/pwaManifest.ts';

/** PyBotIDE is its own static site (PB-070): its own root, base path and output, separate from the game build. */
export default defineConfig({
  root: 'pybot-ide',
  base: `${resolveBundleBase(process.env.BUNDLE_BASE, PWA_BASE_PATH)}pybot-ide/`,
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/pybot-ide'),
    emptyOutDir: true,
  },
});
