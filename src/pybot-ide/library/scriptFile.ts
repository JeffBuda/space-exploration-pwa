import { PYBOT_LIMITS } from '@/pybot/limits';

export const MAX_NAME_CHARS = 60;
const UNTITLED = 'Untitled script';
const PASTED = 'Pasted script';

export type ImportOutcome =
  | { readonly ok: true; readonly name: string; readonly source: string }
  | { readonly ok: false; readonly reason: string };

/** Trims, collapses spaces and keeps at most 60 characters, so a name fits the list and never splits a character. */
export function cleanScriptName(raw: string): string {
  const words = raw.trim().replace(/\s+/g, ' ');
  const cleaned = Array.from(words).slice(0, MAX_NAME_CHARS).join('');
  return cleaned === '' ? UNTITLED : cleaned;
}

export function nextScriptName(existingCount: number): string {
  return `Script ${existingCount + 1}`;
}

/** The file name a script downloads as: `Mining Loop` becomes `mining-loop.py`. */
export function exportFileName(name: string): string {
  const slug = cleanScriptName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug === '' ? 'script' : slug}.py`;
}

const refusal = (reason: string): ImportOutcome => ({ ok: false, reason });

function checkedText(name: string, text: string): ImportOutcome {
  if (text.includes('\u0000')) {
    return refusal('This file is not text, so it cannot be a script.');
  }
  if (text.trim() === '') {
    return refusal('There is nothing to import.');
  }
  if (text.length > PYBOT_LIMITS.maxSourceChars) {
    return refusal(`Scripts are limited to ${PYBOT_LIMITS.maxSourceChars / 1024} KB of source.`);
  }
  return { ok: true, name, source: text };
}

/** A file imports under its own name, and its text is kept byte for byte. */
export function importFromFile(fileName: string, text: string): ImportOutcome {
  const base = fileName.replace(/\.py$/i, '').replace(/[_-]+/g, ' ');
  return checkedText(cleanScriptName(base), text);
}

export function importFromPaste(text: string): ImportOutcome {
  return checkedText(PASTED, text);
}
