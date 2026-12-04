/**
 * jsdom setup for React Testing Library component tests.
 * Registers jest-dom matchers and unmounts rendered trees after each test
 * (RTL's automatic cleanup needs vitest `globals`, which this repo keeps off).
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
