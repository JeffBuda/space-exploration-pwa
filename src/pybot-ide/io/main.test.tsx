import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

describe('PyBotIDE entry point', () => {
  it('mounts the IDE into the page root element', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    await import('./main');
    await waitFor(
      () => {
        expect(document.querySelector('h1')?.textContent).toBe('PyBotIDE');
      },
      { timeout: 10_000 }
    );
  });
});
