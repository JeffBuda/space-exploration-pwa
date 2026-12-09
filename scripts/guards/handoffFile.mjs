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
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) return null;
  const data = {};
  let listKey = null;
  for (const line of match[1].split('\n')) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    const pair = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (item && listKey) data[listKey].push(item[1].trim());
    else if (pair) {
      listKey = pair[2] === '' ? pair[1] : null;
      data[pair[1]] = pair[2] === '' ? [] : parseValue(pair[2]);
    }
  }
  return data;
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
