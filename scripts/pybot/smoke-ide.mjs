import { pathToFileURL } from 'node:url';

/** Default live PyBotIDE URL deployed on GitHub Pages. */
export const DEFAULT_IDE_URL = 'https://jeffbuda.github.io/space-exploration-pwa/pybot-ide/';

const TITLE_PATTERN = /<title[^>]*>([^<]*)<\/title>/i;
const MODULE_SCRIPT_PATTERN =
  /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
const MODULE_SCRIPT_ALT_PATTERN =
  /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*\btype=["']module["'][^>]*>/gi;
const STYLESHEET_PATTERN =
  /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi;
const STYLESHEET_ALT_PATTERN =
  /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']stylesheet["'][^>]*>/gi;

/** Extracts `--url <value>` or `--url=<value>` from argv, defaulting to the live Pages URL. */
export function parseIdeUrlArg(argv) {
  const index = argv.indexOf('--url');
  if (index !== -1 && argv[index + 1]) {
    return argv[index + 1];
  }
  const inline = argv.find((arg) => arg.startsWith('--url='));
  if (inline !== undefined) {
    const value = inline.slice('--url='.length);
    if (value.length > 0) {
      return value;
    }
  }
  return DEFAULT_IDE_URL;
}

function collectMatches(html, patterns) {
  const found = new Set();
  for (const pattern of patterns) {
    const regex = new RegExp(pattern.source, pattern.flags);
    for (const match of html.matchAll(regex)) {
      if (match[1]) {
        found.add(match[1]);
      }
    }
  }
  return [...found];
}

function extractAssets(html, baseUrl) {
  const jsRaw = collectMatches(html, [MODULE_SCRIPT_PATTERN, MODULE_SCRIPT_ALT_PATTERN]);
  const cssRaw = collectMatches(html, [STYLESHEET_PATTERN, STYLESHEET_ALT_PATTERN]);
  const resolve = (href) => new URL(href, baseUrl).href;
  return {
    js: jsRaw.map(resolve),
    css: cssRaw.map(resolve),
  };
}

function checkTitle(html) {
  const match = TITLE_PATTERN.exec(html);
  const title = match ? match[1].trim() : null;
  if (title === null) {
    return { title: null, problem: 'Missing <title> tag in HTML response.' };
  }
  if (!title.includes('PyBotIDE')) {
    if (title.includes('Space Exploration')) {
      return {
        title,
        problem: `Title "${title}" looks like the mobile game shell fallback, not PyBotIDE.`,
      };
    }
    return { title, problem: `Title "${title}" does not contain "PyBotIDE".` };
  }
  return { title, problem: null };
}

async function checkAsset(assetUrl, fetchImpl) {
  try {
    const response = await fetchImpl(assetUrl, { method: 'HEAD' });
    if (response.status !== 200) {
      return `Asset ${assetUrl} returned HTTP ${response.status}.`;
    }
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return `Asset ${assetUrl} failed to fetch: ${message}`;
  }
}

/**
 * Read-only smoke check against a deployed PyBotIDE URL.
 * Verifies HTML status/content-type, title (not mobile fallback), and referenced JS/CSS assets.
 */
export async function checkIdeUrl(url, fetchImpl = fetch) {
  const problems = [];
  let response;
  try {
    response = await fetchImpl(url);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      problems: [`Failed to fetch ${url}: ${message}`],
      title: null,
      assetCount: 0,
    };
  }

  if (response.status !== 200) {
    return {
      ok: false,
      problems: [`Expected HTTP 200 for ${url}, got ${response.status}.`],
      title: null,
      assetCount: 0,
    };
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('text/html')) {
    problems.push(`Expected text/html content-type for ${url}, got "${contentType}".`);
  }

  const html = await response.text();
  const titleCheck = checkTitle(html);
  if (titleCheck.problem !== null) {
    problems.push(titleCheck.problem);
  }

  const assets = extractAssets(html, url);
  if (assets.js.length === 0) {
    problems.push('No <script type="module" src="..."> asset found in HTML.');
  }

  const allAssets = [...assets.js, ...assets.css];
  for (const assetUrl of allAssets) {
    const assetProblem = await checkAsset(assetUrl, fetchImpl);
    if (assetProblem !== null) {
      problems.push(assetProblem);
    }
  }

  return {
    ok: problems.length === 0,
    problems,
    title: titleCheck.title,
    assetCount: allAssets.length,
  };
}

/** Strip CR/LF and control characters before writing untrusted input to stdout/stderr (CWE-117). */
export function sanitizeLogText(value) {
  return [...String(value).replace(/[\r\n]+/g, ' ')]
    .map((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code < 0x20 || code === 0x7f ? ' ' : ch;
    })
    .join('');
}

async function main(argv) {
  const url = parseIdeUrlArg(argv);
  const safeUrl = sanitizeLogText(url);
  const result = await checkIdeUrl(url);
  if (result.ok) {
    const safeTitle = sanitizeLogText(result.title ?? '');
    console.log(
      `PASS: PyBotIDE smoke check OK for ${safeUrl} (title="${safeTitle}", assets=${result.assetCount})`
    );
    return 0;
  }
  console.error(`FAIL: PyBotIDE smoke check failed for ${safeUrl}`);
  for (const problem of result.problems) {
    console.error(`  - ${sanitizeLogText(problem)}`);
  }
  return 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`FAIL: PyBotIDE smoke check crashed: ${sanitizeLogText(message)}`);
      process.exitCode = 1;
    });
}
