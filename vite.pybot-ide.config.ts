import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

/** PyBotIDE is its own static site (PB-070): its own root, base path and output, separate from the game build. */
export default defineConfig({
  root: 'pybot-ide',
  base: '/space-exploration-pwa/pybot-ide/',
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
