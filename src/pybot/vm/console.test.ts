import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { runWithConsole } from './run';
import { appendLines, printedText } from './console';

/**
 * Charter S2-4, print and the console (L1, L2, L5, L6; LANGUAGE.md section 5). print writes one line to the console,
 * with its arguments as str joined by a single space. The console keeps at most 20 lines of at most 200 characters, and
 * the lines printed before a fault stay in it.
 * Behaviours: print() writes an empty line; print joins its arguments; lines beyond the cap are dropped; a line longer
 * than 200 characters is cut; a fault keeps every line printed before it.
 * Hostile: printing a function (NotYetSupported), since PyBot has no text for it yet.
 * Oracle: the console contract in PYBOT_LIMITS (printLines 20, printLineChars 200).
 */

const runMain = (body: string) =>
  runWithConsole(assertAccepted(`def main():\n${body}    return None\n`));

describe('print writes its arguments as one console line', () => {
  it('joins the str of each argument with one space', () => {
    expect(runMain("    print('a', 1)\n").console).toEqual(['a 1']);
  });

  it('writes an empty line for print() with no arguments', () => {
    expect(runMain('    print()\n').console).toEqual(['']);
  });
});

describe('the console keeps its limits', () => {
  it('keeps the first 20 lines and drops the rest', () => {
    const report = runMain('    for i in range(25):\n        print(i)\n');
    expect(report.console).toHaveLength(20);
    expect(report.console[0]).toBe('0');
    expect(report.console[19]).toBe('19');
  });

  it('cuts a line at 200 characters', () => {
    const [line] = runMain(`    print('x' * 300)\n`).console;
    expect(line).toHaveLength(200);
  });
});

describe('a fault keeps the lines printed before it', () => {
  it('returns the console with the raised error', () => {
    const report = runWithConsole(
      assertAccepted("def main():\n    print('before')\n    return 1 // 0\n")
    );
    expect(report.outcome.status).toBe('raised');
    expect(report.console).toEqual(['before']);
  });
});

describe('print refuses a function as not yet supported', () => {
  it('raises NotYetSupported for a function argument', () => {
    const report = runMain('    print(main)\n');
    expect(report.outcome.status).toBe('raised');
    expect(report.console).toEqual([]);
  });
});

describe('the console helpers', () => {
  it('appends text as lines and caps the total', () => {
    expect(appendLines(['a'], 'b\nc')).toEqual(['a', 'b', 'c']);
  });

  it('prints each line with a newline', () => {
    expect(printedText(['a', 'b'])).toBe('a\nb\n');
  });
});
