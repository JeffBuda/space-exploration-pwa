import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserShell, newScriptId } from './browser';

const DATA_PREFIX = 'data:text/x-python;charset=utf-8,';

describe('browser shell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives each new script a random UUID', () => {
    expect(newScriptId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    );
    expect(browserShell.newId()).not.toBe(browserShell.newId());
  });

  it('download clicks a data link that carries the exact text and file name, then removes the link', () => {
    const clicked: { href: string | null; download: string | null }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      const link = document.querySelector('a[download]');
      if (link instanceof HTMLAnchorElement) {
        clicked.push({ href: link.getAttribute('href'), download: link.getAttribute('download') });
      }
    });
    const text = 'def main():\n    return 7 # ünïcode & more\n';

    browserShell.download('starter-script.py', text);

    expect(clicked).toHaveLength(1);
    expect(clicked[0]?.download).toBe('starter-script.py');
    expect(clicked[0]?.href?.startsWith(DATA_PREFIX)).toBe(true);
    expect(decodeURIComponent(clicked[0]?.href?.slice(DATA_PREFIX.length) ?? '')).toBe(text);
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('reads an imported file as text', async () => {
    // jsdom's File has no text() method; the browser's does.
    const file = Object.assign(new File(['x = 1\n'], 'a.py'), {
      text: () => Promise.resolve('x = 1\n'),
    });
    await expect(browserShell.readText(file)).resolves.toBe('x = 1\n');
  });

  it('copies text via navigator.clipboard.writeText', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    await browserShell.copyText('{"dump":true}');
    expect(writeText).toHaveBeenCalledWith('{"dump":true}');
  });

  it('returns null from loadGameSave when no game save exists', async () => {
    await expect(browserShell.loadGameSave()).resolves.toBeNull();
  });
});
