import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

/** True for `vitest run --coverage`: v8 instrumentation slows hot loops, so wall-clock SLAs relax. */
const coverageRun = process.argv.includes('--coverage');

export default defineConfig({
  plugins: [react()],
  base: process.env.NODE_ENV === 'production' ? '/space-exploration-pwa/' : '/',
  build: {
    outDir: 'dist',
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    globals: false,
    env: { COVERAGE_RUN: coverageRun ? '1' : '' },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.stories.{ts,tsx}',
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/test/**',
      ],
    },
    projects: [
      {
        // Pure logic + SSR contract tests: fast Node environment.
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: [
            'src/components/**/*.test.tsx',
            'src/App.*.test.tsx',
            'src/hooks/**/*.test.tsx',
          ],
          testTimeout: 30_000,
        },
      },
      {
        // React Testing Library component tests: isolated jsdom DOM.
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: [
            'src/components/**/*.test.tsx',
            'src/App.*.test.tsx',
            'src/hooks/**/*.test.tsx',
          ],
          setupFiles: ['src/test/setupDom.ts'],
        },
      },
    ],
  },
});
