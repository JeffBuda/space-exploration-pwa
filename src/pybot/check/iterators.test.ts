import { describe, expect, it } from 'vitest';
import { assertAccepted, assertOnlyDiagnostic } from '../../../tests/pybot/support/checkAssert';

/**
 * Charter S2-4, one-time iterators (L5, LANGUAGE.md section 5). zip, enumerate and reversed give an iterator that can be
 * read once, so Check accepts one only where it is read at once: in a for loop, or directly inside a consuming call.
 * Accepted: a for loop over one, list(), dict(), sorted(), sum(), min(), max(), any(), all(), zip(), enumerate() and
 * reversed(), including nested; a user function named zip, which is not the builtin.
 * Rejected: holding one in a name, returning one, passing one to print or to a user function, subscripting one, and
 * len() of one, each with iterator.kept.
 * Oracle: the refusal row in tests/pybot/golden/refusal_messages.json.
 */

const inMain = (body: string) => `def main():\n${body}    return None\n`;

describe('a one-time iterator is accepted where it is read at once', () => {
  it('accepts a for loop over zip', () => {
    assertAccepted(inMain('    for pair in zip([1], [2]):\n        print(pair)\n'));
  });

  it('accepts zip inside list, dict, sorted and sum', () => {
    assertAccepted(inMain('    list(zip([1], [2]))\n'));
    assertAccepted(inMain("    dict(zip(['a'], [1]))\n"));
    assertAccepted(inMain('    sorted(reversed([1, 2]))\n'));
    assertAccepted(inMain('    sum(reversed([1, 2]))\n'));
  });

  it('accepts enumerate of zip, nested', () => {
    assertAccepted(inMain('    list(enumerate(zip([1], [2])))\n'));
  });

  it('accepts a user function named zip, since it is not the builtin', () => {
    assertAccepted('def zip(a, b):\n    return [a, b]\n\n' + inMain('    zip(1, 2)\n'));
  });
});

describe('a one-time iterator held anywhere else is refused with iterator.kept', () => {
  it.each([
    ['assigned to a name', inMain('    pairs = zip([1], [2])\n')],
    ['returned', 'def main():\n    return zip([1], [2])\n'],
    ['passed to print', inMain('    print(reversed([1]))\n')],
    ['passed to len', inMain('    len(zip([1], [2]))\n')],
    ['subscripted', inMain('    zip([1], [2])[0]\n')],
  ])('refuses one %s', (_label, source) => {
    expect(assertOnlyDiagnostic(source).code).toBe('iterator.kept');
  });

  it('refuses one passed to a user function', () => {
    const source = 'def f(x):\n    return None\n\n' + inMain('    f(zip([1], [2]))\n');
    expect(assertOnlyDiagnostic(source).code).toBe('iterator.kept');
  });
});
