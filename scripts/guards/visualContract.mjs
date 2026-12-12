import { existsSync } from 'node:fs';
import { readText } from './shared.mjs';

export const VISUAL_CONTRACT_PATH = 'CLAUDE.md';

export const VISUAL_CONTRACT_MARKERS = [
  { label: 'the Visual UX and Layout Contract heading', needle: 'Visual UX and Layout Contract' },
  { label: 'the no-document-scroll rule', needle: 'must not scroll' },
  { label: 'the safe-area rule', needle: 'safe-area' },
  { label: 'the designated-scroll-region rule', needle: 'explicitly designated' },
  {
    label: 'the "does not establish visual correctness" disclaimer',
    needle: 'does not establish visual correctness',
  },
  { label: 'the link to the testing improvement plan', needle: 'docs/testing-improvement-plan.md' },
];

export function checkVisualContract(source) {
  return VISUAL_CONTRACT_MARKERS.filter(({ needle }) => !source.includes(needle)).map(
    ({ label }) => `is missing ${label}`
  );
}

export function runVisualContract(file = VISUAL_CONTRACT_PATH) {
  if (!existsSync(file)) return [`${file} is missing`];
  return checkVisualContract(readText(file)).map((problem) => `${file} ${problem}`);
}
