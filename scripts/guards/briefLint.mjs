import { listFiles, readText } from './shared.mjs';
import { parseFrontMatter } from './handoffFile.mjs';

export const BRIEF_DIR = 'docs/minigames/briefs';

export const BRIEF_KEYS = [
  'id',
  'archetype',
  'trigger',
  'assistThreshold',
  'maxSteps',
  'inputBudget',
  'win',
  'lose',
];

export const BRIEF_SECTIONS = [
  'Idea',
  'Input',
  'Win and lose',
  'Assist',
  'Accessibility statement',
  'Tuning',
];

function sectionBodies(text) {
  return Object.fromEntries(
    text
      .split(/^## /m)
      .slice(1)
      .map((part) => {
        const [heading, ...rest] = part.split('\n');
        return [heading.trim(), rest.join('\n').trim()];
      })
  );
}

/** What is wrong with one game brief: a missing key or section, an empty section, or an id that is not the file name. */
export function lintBrief(name, text) {
  const data = parseFrontMatter(text);
  if (!data) return [`${name}: front matter is missing`];
  const problems = BRIEF_KEYS.filter((key) => !(key in data)).map(
    (key) => `${name}: front matter key "${key}" is missing`
  );
  if (typeof data.id === 'string' && `${data.id}.md` !== name) {
    problems.push(`${name}: id must match the file name (${data.id})`);
  }
  const bodies = sectionBodies(text);
  for (const section of BRIEF_SECTIONS) {
    if (!(section in bodies)) problems.push(`${name}: section "${section}" is missing`);
    else if (bodies[section] === '') problems.push(`${name}: section "${section}" is empty`);
  }
  return problems;
}

export function runBriefLint(dir = BRIEF_DIR) {
  const files = listFiles(
    dir,
    (file) => file.endsWith('.md') && !file.split('/').pop().startsWith('_')
  );
  return files.flatMap((file) => lintBrief(file.split('/').pop(), readText(file)));
}
