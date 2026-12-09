import { readText } from './shared.mjs';

export const REQUIRED_KEYS = ['workstream', 'branch', 'depends_on', 'owns', 'must_not_touch'];

export const REQUIRED_SECTIONS = [
  'Goal',
  'Requirements',
  'Read first',
  'Steps',
  'Done when',
  'Stop and ask when',
];

export const branchPrefixOf = (id) =>
  id.startsWith('W') ? `w${id.slice(1)}/` : `mg/${id.toLowerCase()}-`;

function parseValue(raw) {
  const value = raw.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    return value
      .slice(1, -1)
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item !== '');
  }
  return value;
}

export function parseFrontMatter(text) {
  const fence = '---';
  if (!text.startsWith(`${fence}\n`)) return null;
  const end = text.indexOf(`\n${fence}\n`, fence.length + 1);
  if (end === -1) return null;
  const block = text.slice(fence.length + 1, end);
  const data = {};
  let listKey = null;
  for (const line of block.split('\n')) {
    const item = listItemOf(line);
    if (item !== null) {
      if (listKey) data[listKey].push(item);
    } else {
      const pair = keyValueOf(line);
      if (pair) {
        const [key, value] = pair;
        listKey = value === '' ? key : null;
        data[key] = value === '' ? [] : parseValue(value);
      }
    }
  }
  return data;
}

/** The text of a `- item` line (any indentation), trimmed; `null` when it is not a list item. */
function listItemOf(line) {
  let i = 0;
  while (i < line.length && (line[i] === ' ' || line[i] === '\t')) i++;
  return line.slice(i).startsWith('- ') ? line.slice(i + 2).trim() : null;
}

/** A `key: value` pair whose key is letters and underscores; `null` otherwise. */
function keyValueOf(line) {
  let i = 0;
  while (i < line.length && (line[i] === ' ' || line[i] === '\t')) i++;
  const start = i;
  while (i < line.length && (isKeyLetter(line[i]) || line[i] === '_')) i++;
  if (i === start || i >= line.length || line[i] !== ':') return null;
  return [line.slice(start, i), line.slice(i + 1).trim()];
}

function isKeyLetter(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

export const parseHandoff = (file) => parseFrontMatter(readText(file));

export function lintHandoff(name, text) {
  const data = parseFrontMatter(text);
  if (!data) return [`${name}: front matter is missing`];
  const problems = REQUIRED_KEYS.filter((key) => !(key in data)).map(
    (key) => `${name}: front matter key "${key}" is missing`
  );
  const id = /^([A-Z]\d+)\.md$/.exec(name)?.[1];
  if (id && data.workstream !== id) problems.push(`${name}: workstream must be ${id}`);
  const prefix = id ? branchPrefixOf(id) : null;
  if (prefix && typeof data.branch === 'string' && !data.branch.startsWith(prefix)) {
    problems.push(`${name}: branch must start with ${prefix}`);
  }
  for (const section of REQUIRED_SECTIONS) {
    if (!new RegExp(`^## ${section}$`, 'm').test(text))
      problems.push(`${name}: section "${section}" is missing`);
  }
  return problems;
}
