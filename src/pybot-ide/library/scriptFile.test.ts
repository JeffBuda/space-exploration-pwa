import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PYBOT_LIMITS } from '@/pybot/limits';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import {
  cleanScriptName,
  exportFileName,
  importFromFile,
  importFromPaste,
  MAX_NAME_CHARS,
  nextScriptName,
} from './scriptFile';

describe('script names', () => {
  it('trims the ends and collapses runs of spaces to one', () => {
    expect(cleanScriptName('  Mining   loop \n')).toBe('Mining loop');
  });

  it('gives a blank name the placeholder, so a script is never unnamed', () => {
    expect(cleanScriptName('   ')).toBe('Untitled script');
  });

  it('keeps at most 60 characters and never splits a character', () => {
    const cleaned = cleanScriptName('é'.repeat(MAX_NAME_CHARS + 5));
    expect(Array.from(cleaned)).toHaveLength(MAX_NAME_CHARS);
    expect(cleaned).toBe('é'.repeat(MAX_NAME_CHARS));
  });

  it('numbers new scripts from the count already in the library', () => {
    expect(nextScriptName(0)).toBe('Script 1');
    expect(nextScriptName(4)).toBe('Script 5');
  });
});

describe('export file name', () => {
  it('lowercases the name, joins its words with hyphens and ends with .py', () => {
    expect(exportFileName('Mining Loop!')).toBe('mining-loop.py');
  });

  it('exports a name with no letters or digits as script.py', () => {
    expect(exportFileName('***')).toBe('script.py');
  });
});

describe('import from a file', () => {
  it('takes the name from the file name without .py and turns underscores into spaces', () => {
    expect(importFromFile('my_mining_loop.py', 'def main():\n    return None\n')).toEqual({
      ok: true,
      name: 'my mining loop',
      source: 'def main():\n    return None\n',
    });
  });

  it('returns the text exactly, including Windows line endings', () => {
    const text = 'def main():\r\n    return None\r\n';
    expect(importFromFile('crlf.py', text)).toEqual({ ok: true, name: 'crlf', source: text });
  });

  it('refuses a file that holds a NUL byte, which is not a text file', () => {
    expect(importFromFile('image.py', 'def main():\u0000')).toEqual({
      ok: false,
      reason: 'This file is not text, so it cannot be a script.',
    });
  });

  it('refuses a file longer than the source limit, naming the limit', () => {
    const text = 'x'.repeat(PYBOT_LIMITS.maxSourceChars + 1);
    expect(importFromFile('big.py', text)).toEqual({
      ok: false,
      reason: 'Scripts are limited to 32 KB of source.',
    });
  });

  it('accepts a file of exactly the source limit', () => {
    const text = `#${'x'.repeat(PYBOT_LIMITS.maxSourceChars - 1)}`;
    expect(importFromFile('edge.py', text).ok).toBe(true);
  });

  it('refuses an empty or blank file, because there is nothing to run', () => {
    expect(importFromFile('empty.py', ' \n\t')).toEqual({
      ok: false,
      reason: 'There is nothing to import.',
    });
  });
});

describe('import from paste', () => {
  it('names a pasted script "Pasted script" and keeps its lines', () => {
    const text = 'def main():\n    return 1\n';
    expect(importFromPaste(text)).toEqual({ ok: true, name: 'Pasted script', source: text });
  });

  it('applies the same refusals as a file', () => {
    expect(importFromPaste('\u0000').ok).toBe(false);
    expect(importFromPaste('').ok).toBe(false);
  });
});

describe('export then import', () => {
  it('gives back the same text for any printable text (property)', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 300 }), (body) => {
        const text = `x${body.split('\u0000').join(' ')}`;
        const exported = exportFileName('Round trip');
        expect(importFromFile(exported, text)).toEqual({
          ok: true,
          name: 'round trip',
          source: text,
        });
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});
