// Pure checks for the CPython run golden (S1-4, PB-148): the corpus digest, the append-only manifest and the
// committed golden. No file or process access, so the tests can feed it fixtures. golden.py writes the same
// digests; golden.test.mjs fails if the two disagree.
import { createHash } from 'node:crypto';

const NAME_PATTERN = /^[a-z][a-z0-9_]*$/;
const VERSION_PATTERN = /^3\.12\.\d+$/;
const INTEGER_PATTERN = /^-?\d+$/;
const FLOAT_PATTERN = /^-?(nan|inf|\d+(\.\d+)?(e[+-]\d+)?)$/;
const SCALAR_TYPES = new Set(['None', 'bool', 'int', 'float', 'str']);
const SEQUENCE_TYPES = new Set(['list', 'tuple']);

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

// Digests LF text, so a CRLF checkout (eol=crlf in .gitattributes) hashes the same as the committed files.
export const sourceDigest = (source) => sha256(source.replace(/\r\n/g, '\n'));

export const corpusDigest = (cases) =>
  sha256(cases.map(({ name, sha256: digest }) => `${name}\u001f${digest}\u001e`).join(''));

const removedReasons = (manifest) =>
  new Map(manifest.removed.map((entry) => [entry.name, entry.reason ?? '']));

export function manifestProblems(cases, manifest) {
  const current = new Map(cases.map(({ name, sha256: digest }) => [name, digest]));
  const removed = removedReasons(manifest);
  const listed = new Set(manifest.cases.map((entry) => entry.name));
  const problems = [];
  for (const name of current.keys()) {
    if (!NAME_PATTERN.test(name)) problems.push(`${name}: the name must match [a-z][a-z0-9_]*`);
    if (!listed.has(name)) problems.push(`${name}: not in the manifest`);
  }
  for (const entry of manifest.cases) {
    if (!current.has(entry.name)) {
      if (!removed.get(entry.name)?.trim()) {
        problems.push(`${entry.name}: missing from the corpus, with no reason in "removed"`);
      }
    } else if (current.get(entry.name) !== entry.sha256) {
      problems.push(`${entry.name}: changed after it was committed; add a new case instead`);
    }
  }
  for (const name of removed.keys()) {
    if (current.has(name)) problems.push(`${name}: listed as removed but still in the corpus`);
  }
  return problems;
}

function valueProblems(value, path) {
  if (typeof value !== 'object' || value === null) return [`${path}: not a tagged value`];
  if (SCALAR_TYPES.has(value.type)) return scalarProblems(value, path);
  if (SEQUENCE_TYPES.has(value.type)) return sequenceProblems(value, path);
  if (value.type === 'dict') return dictProblems(value, path);
  return [`${path}: unknown type ${JSON.stringify(value.type)}`];
}

function scalarProblems(value, path) {
  const valid = {
    None: () => true,
    bool: () => typeof value.value === 'boolean',
    int: () => typeof value.value === 'string' && INTEGER_PATTERN.test(value.value),
    float: () => typeof value.value === 'string' && FLOAT_PATTERN.test(value.value),
    str: () => typeof value.value === 'string',
  }[value.type];
  return valid() ? [] : [`${path}: ${value.type} value is malformed`];
}

function sequenceProblems(value, path) {
  if (!Array.isArray(value.items)) return [`${path}: ${value.type} needs an items array`];
  return value.items.flatMap((item, index) => valueProblems(item, `${path}[${index}]`));
}

function dictProblems(value, path) {
  if (!Array.isArray(value.items)) return [`${path}: dict needs an items array`];
  return value.items.flatMap((pair, index) => {
    if (!Array.isArray(pair) || pair.length !== 2)
      return [`${path}.items[${index}]: not a key-value pair`];
    return [
      ...valueProblems(pair[0], `${path}.items[${index}].key`),
      ...valueProblems(pair[1], `${path}.items[${index}].value`),
    ];
  });
}

export function outcomeProblems(outcome, path) {
  if (outcome.status === 'returned') {
    const problems = outcome.error === null ? [] : [`${path}: a returned run has no error`];
    return [
      ...problems,
      ...valueProblems(outcome.value, `${path}.value`),
      ...textProblems(outcome, path),
    ];
  }
  if (outcome.status !== 'raised')
    return [`${path}: unknown status ${JSON.stringify(outcome.status)}`];
  const { error } = outcome;
  const problems = [...textProblems(outcome, path)];
  if (outcome.value !== null) problems.push(`${path}: a raised run has no value`);
  if (typeof error?.type !== 'string' || error.type === '')
    problems.push(`${path}: the error needs a type`);
  if (error?.line !== null && !Number.isInteger(error?.line))
    problems.push(`${path}: the error line is malformed`);
  return problems;
}

function textProblems(outcome, path) {
  return typeof outcome.printed === 'string' ? [] : [`${path}: printed must be text`];
}

export function goldenProblems(golden, cases) {
  const problems = [];
  if (!VERSION_PATTERN.test(golden.python))
    problems.push(`python ${golden.python} is not CPython 3.12`);
  if (golden.corpusSha256 !== corpusDigest(cases)) {
    problems.push('corpusSha256 does not match the corpus: regenerate with npm run pybot:golden');
  }
  if (golden.cases.length !== cases.length) {
    problems.push(`the golden has ${golden.cases.length} cases, the corpus has ${cases.length}`);
  }
  golden.cases.forEach((entry, index) => {
    const expected = cases[index];
    const path = `cases[${index}]`;
    if (!expected || entry.name !== expected.name || entry.sha256 !== expected.sha256) {
      problems.push(`${path}: ${entry.name} does not match the corpus entry at this position`);
      return;
    }
    problems.push(
      ...outcomeProblems(entry.outcome, `${entry.name}.outcome`).map((text) => `${path} ${text}`)
    );
  });
  return problems;
}
