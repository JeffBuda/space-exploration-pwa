import { listFiles, readText } from './shared.mjs';
import { lintHandoff } from './handoffFile.mjs';

export const HANDOFF_DIR = 'docs/starbot/handoff';
export const MINIGAME_HANDOFF_DIR = 'docs/minigames/handoff';
export const HANDOFF_DIRS = [HANDOFF_DIR, MINIGAME_HANDOFF_DIR];

export function runHandoffLint(dirs = HANDOFF_DIRS) {
  return dirs.flatMap((dir) => {
    const files = listFiles(dir, (file) => /\/[A-Z]\d+\.md$/.test(file));
    if (files.length === 0) return [`no handoff prompts found in ${dir}`];
    return files.flatMap((file) => lintHandoff(file.split('/').pop(), readText(file)));
  });
}
