import { git, listFiles, readText } from './shared.mjs';
import { COUNTERS, pybotHits } from './pybotRatchetCount.mjs';

export const BASELINE_FILE = 'scripts/guards/pybot-ratchet-baseline.json';
export const PYBOT_ROOTS = ['src/pybot', 'src/pybot-ide', 'pybot-ide'];

const SOURCE_FILE = /\.tsx?$/;
const GENERATED_FILE = /\.generated\.ts$/;
const ADVICE =
  'PyBot allows no more than its approved baseline. Use an effect-free or functional technique from docs/pybot/QUALITY.md, or ask the owner to approve an exception through a guards/ PR.';

export const pybotSourceFiles = () =>
  PYBOT_ROOTS.flatMap((root) =>
    listFiles(root, (file) => SOURCE_FILE.test(file) && !GENERATED_FILE.test(file))
  );

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function entryProblems(counter, file, entry) {
  if (!isRecord(entry) || !Number.isInteger(entry.count) || entry.count < 0) {
    return [`${counter} ${file} needs a count that is a non-negative integer`];
  }
  if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
    return [`${counter} ${file} needs a written reason`];
  }
  return [];
}

function counterProblems(counter, entries) {
  if (!COUNTERS.includes(counter)) return [`${counter} is not a ratcheted counter`];
  if (!isRecord(entries)) return [`${counter} must map files to entries`];
  return Object.entries(entries).flatMap(([file, entry]) => entryProblems(counter, file, entry));
}

export function baselineProblems(baseline) {
  if (!isRecord(baseline)) return ['the baseline must be a JSON object'];
  return Object.entries(baseline).flatMap(([counter, entries]) =>
    counterProblems(counter, entries)
  );
}

function approvedCount(baseline, counter, file) {
  const approved = isRecord(baseline[counter]) ? baseline[counter] : {};
  const entry = Object.hasOwn(approved, file) ? approved[file] : undefined;
  return isRecord(entry) && Number.isInteger(entry.count) && entry.count >= 0 ? entry.count : 0;
}

function overCapProblems(file, counter, hits, baseline) {
  const found = hits.filter((hit) => hit.counter === counter);
  const cap = approvedCount(baseline, counter, file);
  if (found.length <= cap) return [];
  const lines = found.map((hit) => hit.line).join(', ');
  return [
    `${file}: ${counter} count ${found.length} is above the baseline ${cap} (line ${lines}). ${ADVICE}`,
  ];
}

/** `hitsByFile` maps each scanned file to its hits; the baseline is the base branch's copy. */
export function ratchetProblems(hitsByFile, baseline) {
  if (!isRecord(baseline)) return baselineProblems(baseline);
  const structural = baselineProblems(baseline);
  const counting = Object.keys(hitsByFile)
    .sort((a, b) => a.localeCompare(b))
    .flatMap((file) =>
      COUNTERS.flatMap((counter) => overCapProblems(file, counter, hitsByFile[file], baseline))
    );
  return [...structural, ...counting];
}

const succeeds = (runGit, args) => {
  try {
    runGit(args);
    return true;
  } catch {
    return false;
  }
};

const readBaseText = (base, runGit) =>
  runGit(['ls-tree', base, '--', BASELINE_FILE]) === ''
    ? null
    : runGit(['show', `${base}:${BASELINE_FILE}`]);

function parseBaseline(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`${BASELINE_FILE} on the base is not valid JSON: ${detail}`);
  }
}

/**
 * The baseline comes from the base ref only, so a PR cannot raise its own limit (PB-112, PB-120).
 * A base with no baseline file yet is judged against zero.
 */
export function readBaseBaseline(base, runGit = git) {
  if (!succeeds(runGit, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`])) {
    throw new Error(
      `base ${base} is not available; fetch it so the ratchet can read ${BASELINE_FILE}`
    );
  }
  const text = readBaseText(base, runGit);
  return text === null ? {} : parseBaseline(text);
}

export function runPybotRatchet({
  base,
  readBaseline = readBaseBaseline,
  sourceFiles = pybotSourceFiles,
  readSource = readText,
}) {
  let baseline;
  try {
    baseline = readBaseline(base);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  const hitsByFile = Object.fromEntries(
    sourceFiles().map((file) => [file, pybotHits(file, readSource(file))])
  );
  return ratchetProblems(hitsByFile, baseline);
}
