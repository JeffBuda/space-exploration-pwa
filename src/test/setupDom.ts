/**
 * jsdom setup for React Testing Library component tests.
 * Registers jest-dom matchers and unmounts rendered trees after each test
 * (RTL's automatic cleanup needs vitest `globals`, which this repo keeps off).
 * Also stubs `ResizeObserver` and `scrollIntoView` (both absent in jsdom) because every game screen mounts the
 * Star Map canvas inline; tests that need to drive it stub their own.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (typeof Element.prototype.scrollIntoView === 'undefined') {
  Element.prototype.scrollIntoView = function scrollIntoView() {};
}

afterEach(() => {
  cleanup();
});
