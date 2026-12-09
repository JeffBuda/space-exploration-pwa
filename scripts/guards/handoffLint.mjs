import { listFiles, readText } from './shared.mjs';
import { lintHandoff } from './handoffFile.mjs';

export const HANDOFF_DIR = 'docs/starbot/handoff';

export function runHandoffLint(dir = HANDOFF_DIR) {
  const files = listFiles(dir, (file) => /\/W\d+\.md$/.test(file));
  if (files.length === 0) return [`no handoff prompts found in ${dir}`];
  return files.flatMap((file) => lintHandoff(file.split('/').pop(), readText(file)));
}
