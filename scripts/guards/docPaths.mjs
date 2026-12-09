import { existsSync } from 'node:fs';
import { readText } from './shared.mjs';

export const DOCS_WITH_PATHS = [
  '.claude/skills/new-minigame/SKILL.md',
  'docs/starbot/ARCHITECTURE.md',
];

/** Folders and files the plans name before they exist. Remove an entry when its PR lands. */
export const PLANNED_PATHS = ['src/starbot'];

const PATH_IN_CODE = /`((?:src|docs|scripts|tests)\/[^`\s]+)`/g;
const trimTail = (path) => path.replace(/[.,;:)]+$/, '').replace(/\/+$/, '');
const isConcrete = (path) => !/[<>*{}()|]/.test(path);

export function namedPaths(text) {
  return [...text.matchAll(PATH_IN_CODE)].map((match) => trimTail(match[1])).filter(isConcrete);
}

const isPlanned = (path) =>
  PLANNED_PATHS.some((planned) => path === planned || path.startsWith(`${planned}/`));

export function missingPaths(text, exists = existsSync) {
  return [...new Set(namedPaths(text))].filter((path) => !isPlanned(path) && !exists(path));
}

export function runDocPaths() {
  return DOCS_WITH_PATHS.flatMap((doc) =>
    missingPaths(readText(doc)).map((path) => `${doc} names ${path}, which does not exist`)
  );
}
