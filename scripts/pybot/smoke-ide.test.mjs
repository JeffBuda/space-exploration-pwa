import { describe, expect, it, vi } from 'vitest';
import { checkIdeUrl, DEFAULT_IDE_URL, parseIdeUrlArg, sanitizeLogText } from './smoke-ide.mjs';

const HEALTHY_HTML = `<!doctype html>
<html>
  <head>
    <title>PyBotIDE — Space Exploration</title>
    <link rel="stylesheet" href="./assets/index.css">
    <script type="module" src="./assets/index.js"></script>
  </head>
  <body><div id="root"></div></body>
</html>`;

function mockResponse({ status = 200, contentType = 'text/html; charset=utf-8', body = '' }) {
  return {
    status,
    headers: new Headers({ 'content-type': contentType }),
    text: async () => body,
  };
}

describe('parseIdeUrlArg', () => {
  it('defaults to the deployed GitHub Pages URL when no --url is given', () => {
    expect(parseIdeUrlArg([])).toBe(DEFAULT_IDE_URL);
  });

  it('supports --url <value> and --url=<value>', () => {
    expect(parseIdeUrlArg(['--url', 'https://example.test/ide/'])).toBe(
      'https://example.test/ide/'
    );
    expect(parseIdeUrlArg(['--url=https://example.test/other/'])).toBe(
      'https://example.test/other/'
    );
  });
});

describe('sanitizeLogText', () => {
  it('replaces CR, LF, and control characters so untrusted input cannot inject log lines', () => {
    expect(sanitizeLogText('https://example.test/\r\nPASS: forged\u0007\u007f')).toBe(
      'https://example.test/ PASS: forged  '
    );
  });
});

describe('checkIdeUrl', () => {
  it('passes for healthy PyBotIDE HTML with reachable JS and CSS assets', async () => {
    const fetchImpl = vi.fn(async (target) => {
      if (target === DEFAULT_IDE_URL) {
        return mockResponse({ body: HEALTHY_HTML });
      }
      return mockResponse({ contentType: 'application/javascript' });
    });

    const result = await checkIdeUrl(DEFAULT_IDE_URL, fetchImpl);
    expect(result.ok).toBe(true);
    expect(result.problems).toEqual([]);
    expect(result.title).toBe('PyBotIDE — Space Exploration');
    expect(result.assetCount).toBe(2);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://jeffbuda.github.io/space-exploration-pwa/pybot-ide/assets/index.js',
      { method: 'HEAD' }
    );
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://jeffbuda.github.io/space-exploration-pwa/pybot-ide/assets/index.css',
      { method: 'HEAD' }
    );
  });

  it('fails when HTML returns 404', async () => {
    const fetchImpl = vi.fn(async () => mockResponse({ status: 404, body: 'Not Found' }));
    const result = await checkIdeUrl(DEFAULT_IDE_URL, fetchImpl);
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toContain('404');
  });

  it('fails when HTML looks like the mobile game shell fallback title', async () => {
    const fallbackHtml = `<!doctype html><html><head>
      <title>Space Exploration</title>
      <script type="module" src="./assets/game.js"></script>
    </head><body></body></html>`;
    const fetchImpl = vi.fn(async (target) =>
      target === DEFAULT_IDE_URL
        ? mockResponse({ body: fallbackHtml })
        : mockResponse({ contentType: 'application/javascript' })
    );

    const result = await checkIdeUrl(DEFAULT_IDE_URL, fetchImpl);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.includes('fallback'))).toBe(true);
  });

  it('fails when HTML has no module script asset', async () => {
    const noJsHtml = `<!doctype html><html><head>
      <title>PyBotIDE</title>
    </head><body></body></html>`;
    const fetchImpl = vi.fn(async () => mockResponse({ body: noJsHtml }));

    const result = await checkIdeUrl(DEFAULT_IDE_URL, fetchImpl);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.includes('No <script type="module"'))).toBe(
      true
    );
  });

  it('fails when a referenced asset returns 404', async () => {
    const fetchImpl = vi.fn(async (target) => {
      if (target === DEFAULT_IDE_URL) {
        return mockResponse({ body: HEALTHY_HTML });
      }
      if (String(target).endsWith('.css')) {
        return mockResponse({ status: 404, contentType: 'text/css' });
      }
      return mockResponse({ contentType: 'application/javascript' });
    });

    const result = await checkIdeUrl(DEFAULT_IDE_URL, fetchImpl);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.includes('index.css'))).toBe(true);
    expect(result.problems.some((problem) => problem.includes('404'))).toBe(true);
  });
});
