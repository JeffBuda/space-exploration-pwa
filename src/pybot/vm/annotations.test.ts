import { describe, expect, it } from 'vitest';
import { assertAccepted, assertOnlyDiagnostic } from '../../../tests/pybot/support/checkAssert';
import { runPlain } from '../../../tests/pybot/support/plain';

const IMPORT_ELEMENT = 'from pybot.v1 import Element\n';

describe('type annotations on def parameters and returns (ladder L11)', () => {
  it('accepts builtin, generic, union, None and string-enum annotations', () => {
    const source = [
      IMPORT_ELEMENT,
      'def pick(symbol: Element, units: int = 1, tags: list[str] | None = None) -> dict[str, int] | None:',
      '    return None',
      'def pair(a: tuple[int, str], b: float) -> None:',
      '    return None',
      'def main() -> None:',
      '    return None',
    ].join('\n');
    expect(() => assertAccepted(source)).not.toThrow();
  });

  it('reads annotations, defaults and the return arrow with or without spaces', () => {
    const source = [
      'def f(a:int, b : str="x",c: int | None=None)->int:',
      '    return a',
      'def main():',
      '    return [f(1), f(2, "y", 3)]',
    ].join('\n');
    expect(runPlain(source)).toEqual([1, 2]);
  });

  it('runs annotated defs and ignores the annotation at runtime, as CPython does', () => {
    const source = [
      'def echo(value: int) -> int:',
      '    return value',
      'def main():',
      '    return [echo(2), echo("not an int")]',
    ].join('\n');
    expect(runPlain(source)).toEqual([2, 'not an int']);
  });

  it('refuses an annotation that is not a type', () => {
    expect(
      assertOnlyDiagnostic('def f(n: 3):\n    return n\ndef main():\n    return None\n').code
    ).toBe('annotation.not_type');
    expect(
      assertOnlyDiagnostic('def f() -> ship:\n    return None\ndef main():\n    return None\n').code
    ).toBe('annotation.not_type');
  });

  it('refuses an unknown name used as a type', () => {
    const diagnostic = assertOnlyDiagnostic(
      'def f(n: Frobnicate):\n    return n\ndef main():\n    return None\n'
    );
    expect(diagnostic.code).toBe('annotation.not_type');
    expect(diagnostic.message).toContain('Frobnicate is not a type PyBot can annotate with');
  });

  it('refuses an expression that is not a type form, such as an operator or a call', () => {
    expect(
      assertOnlyDiagnostic('def f(n: int + str):\n    return n\ndef main():\n    return None\n')
        .code
    ).toBe('annotation.not_type');
    expect(
      assertOnlyDiagnostic('def f(n: len()):\n    return n\ndef main():\n    return None\n').code
    ).toBe('annotation.not_type');
    expect(
      assertOnlyDiagnostic('def f(n: 1[int]):\n    return n\ndef main():\n    return None\n').code
    ).toBe('annotation.not_type');
  });

  it('refuses a generic with the wrong number of type arguments', () => {
    expect(
      assertOnlyDiagnostic(
        'def f(xs: list[int, str]):\n    return xs\ndef main():\n    return None\n'
      ).code
    ).toBe('annotation.not_type');
    expect(
      assertOnlyDiagnostic('def f(d: dict[str]):\n    return d\ndef main():\n    return None\n')
        .code
    ).toBe('annotation.not_type');
  });

  it('requires an enum name to be imported, like any other name', () => {
    expect(
      assertOnlyDiagnostic(
        'def f(symbol: Element):\n    return symbol\ndef main():\n    return None\n'
      ).code
    ).toBe('name.helper_not_imported');
  });

  it('keeps lambda parameters unannotated', () => {
    expect(runPlain('def main():\n    return [(lambda x: x + 1)(1)]\n')).toEqual([2]);
  });
});
