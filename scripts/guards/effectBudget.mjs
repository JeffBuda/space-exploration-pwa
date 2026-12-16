import { readFileSync, writeFileSync } from 'node:fs';
import { readText } from './shared.mjs';
import { productionSourceFiles } from './ratchet.mjs';

export const BASELINE_FILE = 'scripts/guards/effect-baseline.json';

const UPDATE_HINT = 'node scripts/guards/run.mjs --update-effect-budget';
const IDENTIFIER = /[A-Za-z0-9_$]/;
const WHITESPACE = /\s/;

// Regex literals are not recognised; a `/*` or quote inside one can confuse the scan.
export function countEffects(source) {
  let count = 0;
  let mode = 'code';
  let quote = '';
  const interpolations = [];
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    const next = source[i + 1] ?? '';
    if (mode === 'line-comment') {
      if (char === '\n') mode = 'code';
    } else if (mode === 'block-comment') {
      if (char === '*' && next === '/') {
        mode = 'code';
        i += 1;
      }
    } else if (mode === 'string') {
      if (char === '\\') i += 1;
      else if (char === quote) mode = 'code';
    } else if (mode === 'template') {
      if (char === '\\') i += 1;
      else if (char === '`') mode = 'code';
      else if (char === '$' && next === '{') {
        interpolations.push(0);
        mode = 'code';
        i += 1;
      }
    } else if (char === '/' && next === '/') {
      mode = 'line-comment';
      i += 1;
    } else if (char === '/' && next === '*') {
      mode = 'block-comment';
      i += 1;
    } else if (char === "'" || char === '"') {
      mode = 'string';
      quote = char;
    } else if (char === '`') {
      mode = 'template';
    } else if (interpolations.length > 0 && char === '{') {
      interpolations[interpolations.length - 1] += 1;
    } else if (interpolations.length > 0 && char === '}') {
      if (interpolations[interpolations.length - 1] === 0) {
        interpolations.pop();
        mode = 'template';
      } else {
        interpolations[interpolations.length - 1] -= 1;
      }
    } else if (source.startsWith('useEffect', i) && !IDENTIFIER.test(source[i - 1] ?? '')) {
      let j = i + 'useEffect'.length;
      while (WHITESPACE.test(source[j] ?? '')) j += 1;
      if (source[j] === '(') count += 1;
    }
  }
  return count;
}

export function effectCounts(files, read = readText) {
  const counts = {};
  for (const file of files) {
    const count = countEffects(read(file));
    if (count > 0) counts[file] = count;
  }
  return counts;
}

export function buildBaseline(counts) {
  return Object.fromEntries(
    Object.entries(counts)
      .filter(([, count]) => count > 0)
      .sort(([a], [b]) => a.localeCompare(b))
  );
}

const isValidBaselineCount = (value) => Number.isInteger(value) && value >= 0;

export function compareEffectCounts(counts, baseline) {
  const problems = [];
  for (const file of Object.keys(counts).sort((a, b) => a.localeCompare(b))) {
    const count = counts[file];
    if (!Object.hasOwn(baseline, file)) {
      problems.push(
        `${file} is new to the effect baseline with ${count} useEffect call(s). ` +
          `Review it, then baseline it at its first count with: ${UPDATE_HINT}`
      );
    } else if (!isValidBaselineCount(baseline[file])) {
      problems.push(
        `${file} has an invalid effect baseline entry (${baseline[file]}). ` +
          `Fix ${BASELINE_FILE} or rewrite it with: ${UPDATE_HINT}`
      );
    } else if (count > baseline[file]) {
      problems.push(
        `${file} useEffect calls rose from ${baseline[file]} to ${count}. ` +
          `Remove one, or re-baseline deliberately with: ${UPDATE_HINT}`
      );
    }
  }
  return problems;
}

export function updateEffectBaseline(counts, baseline) {
  const flagged = [];
  for (const file of Object.keys(counts).sort((a, b) => a.localeCompare(b))) {
    const count = counts[file];
    if (!Object.hasOwn(baseline, file)) {
      flagged.push(`new: ${file} (${count} useEffect call(s))`);
    } else if (isValidBaselineCount(baseline[file]) && count > baseline[file]) {
      flagged.push(`raised: ${file} ${baseline[file]} -> ${count}`);
    }
  }
  return { next: buildBaseline(counts), flagged };
}

function parseBaseline(text) {
  const parsed = JSON.parse(text);
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('expected a JSON object mapping files to counts');
  }
  return parsed;
}

function readBaseline() {
  try {
    return { baseline: parseBaseline(readFileSync(BASELINE_FILE, 'utf8')), problems: [] };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      baseline: {},
      problems: [
        `cannot read effect baseline ${BASELINE_FILE}: ${detail}. Rewrite it with: ${UPDATE_HINT}`,
      ],
    };
  }
}

/** Check mode returns problems; update mode rewrites the baseline and returns the flagged entries. */
export function runEffectBudget({ update = false } = {}) {
  const counts = effectCounts(productionSourceFiles());
  if (update) {
    const { next, flagged } = updateEffectBaseline(counts, readBaseline().baseline);
    writeFileSync(BASELINE_FILE, `${JSON.stringify(next, null, 2)}\n`);
    return { problems: [], flagged };
  }
  const { baseline, problems } = readBaseline();
  if (problems.length > 0) return { problems, flagged: [] };
  return { problems: compareEffectCounts(counts, baseline), flagged: [] };
}
