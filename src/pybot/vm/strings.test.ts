import { describe, expect, it } from 'vitest';
import { evalPlain } from '../../../tests/pybot/support/plain';
import { faultOf } from '../../../tests/pybot/support/runAssert';

/**
 * Charter S2-3 strings (L1, LANGUAGE.md sections 3 and 5, PB-050).
 * Behaviours: a str is counted and indexed by code point, so an emoji is one character; text order is by code point;
 * `+`, `*`, `in` and `str()` of containers match CPython; each of the eight methods (join split upper lower strip
 * startswith endswith replace) takes positional arguments and matches CPython in every documented corner.
 * Non-behaviours: a method PyBot does not run is NotYetSupported when CPython has it and AttributeError when it does not.
 * Hostile: astral characters, empty strings and empty separators, a start past the end, whitespace CPython counts
 * that JavaScript does not, text longer than the cap.
 * Oracle: CPython 3.12 values and error types, pinned in the golden corpus; here the same cases are written out.
 */

describe('indexing and length count code points (charter: code points)', () => {
  it.each([
    ['len("héllo")', 5],
    ['len("a😀b")', 3],
    ['"a😀b"[1]', '😀'],
    ['"a😀b"[-1]', 'b'],
    ['"abc"[-3]', 'a'],
    ['"abc"[True]', 'b'],
  ])('gives %s = %j', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it.each([
    ['"abc"[3]', 'IndexError', 'string index out of range'],
    ['"abc"[-4]', 'IndexError', 'string index out of range'],
    ['"abc"[1.0]', 'TypeError', "string indices must be integers, not 'float'"],
    ['"abc"["a"]', 'TypeError', "string indices must be integers, not 'str'"],
  ])('faults on %s', (expression, kind, message) => {
    expect(faultOf(expression)).toMatchObject({ kind, message });
  });
});

describe('operators on text (charter: +, *, in, order)', () => {
  it.each([
    ['"ab" + "cd"', 'abcd'],
    ['"ab" * 3', 'ababab'],
    ['3 * "ab"', 'ababab'],
    ['"ab" * 0', ''],
    ['"ab" * -1', ''],
    ['"b" in "abc"', true],
    ['"" in "abc"', true],
    ['"d" not in "abc"', true],
    ['"😀" > "\\uffff"', true],
    ['"B" < "a"', true],
    ['"a" < "ab"', true],
  ])('gives %s = %j', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it.each([
    ['"a" + 1', 'TypeError', 'can only concatenate str (not "int") to str'],
    ['"a" * 1.5', 'TypeError', "can't multiply sequence by non-int of type 'float'"],
    ['"a" * "b"', 'TypeError', "can't multiply sequence by non-int of type 'str'"],
    ['1 in "abc"', 'TypeError', "'in <string>' requires string as left operand, not int"],
    ['"a" < 1', 'TypeError', "'<' not supported between instances of 'str' and 'int'"],
  ])('faults on %s', (expression, kind, message) => {
    expect(faultOf(expression)).toMatchObject({ kind, message });
  });
});

describe('str() of a collection is its repr (charter: str of containers)', () => {
  it.each([
    ['str([1, 2.5, "a", None, True])', "[1, 2.5, 'a', None, True]"],
    ['str((1,))', '(1,)'],
    ['str(())', '()'],
    ['str({"a": 1, 2: [3]})', "{'a': 1, 2: [3]}"],
    ['str(["it\'s"])', '["it\'s"]'],
    ['str([\'say "hi"\'])', '[\'say "hi"\']'],
    ['str(["both \' and \\""])', "['both \\' and \"']"],
    ['str(["a\\nb\\tc\\\\"])', "['a\\nb\\tc\\\\']"],
    ['str(["\\x00\\x7f"])', "['\\x00\\x7f']"],
    ['str(["é😀"])', "['é😀']"],
    ['str(["\\u200b\\xa0\\x85"])', "['\\u200b\\xa0\\x85']"],
    ['str({"a": 1}.keys())', "dict_keys(['a'])"],
    ['str({"a": 1}.values())', 'dict_values([1])'],
    ['str({"a": 1}.items())', "dict_items([('a', 1)])"],
    ['str("plain")', 'plain'],
  ])('gives %s', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });
});

describe('split (charter: split)', () => {
  it.each([
    ['"a b  c".split()', ['a', 'b', 'c']],
    ['"  a  ".split()', ['a']],
    ['"".split()', []],
    ['"a b c".split(None, 1)', ['a', 'b c']],
    ['" a b ".split(None, 1)', ['a', 'b ']],
    ['"  a b ".split(None, 0)', ['a b ']],
    ['"a,b,,c".split(",")', ['a', 'b', '', 'c']],
    ['"".split(",")', ['']],
    ['"a,b,c".split(",", 1)', ['a', 'b,c']],
    ['"a,b,c".split(",", 0)', ['a,b,c']],
    ['"a--b".split("--")', ['a', 'b']],
    ['"x\\x1cy\\x85z\\xa0w".split()', ['x', 'y', 'z', 'w']],
  ])('gives %s', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it('faults on an empty separator and on a separator that is not text', () => {
    expect(faultOf('"abc".split("")')).toMatchObject({
      kind: 'ValueError',
      message: 'empty separator',
    });
    expect(faultOf('"abc".split(1)').kind).toBe('TypeError');
    expect(faultOf('"abc".split(",", None)').kind).toBe('TypeError');
    expect(faultOf('"abc".split(",", 1, 2)').kind).toBe('TypeError');
  });
});

describe('join (charter: join)', () => {
  it.each([
    ['"-".join(["a", "b"])', 'a-b'],
    ['"-".join(("a",))', 'a'],
    ['"-".join([])', ''],
    ['"-".join("abc")', 'a-b-c'],
    ['",".join({"k": 1, "j": 2})', 'k,j'],
  ])('gives %s', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it('faults when an item is not text, naming its position', () => {
    expect(faultOf('",".join(["a", 1])')).toMatchObject({
      kind: 'TypeError',
      message: 'sequence item 1: expected str instance, int found',
    });
    expect(faultOf('",".join(5)').kind).toBe('TypeError');
  });
});

describe('strip, case and replace (charter: strip, upper, lower, replace)', () => {
  it.each([
    ['"  a b \\n".strip()', 'a b'],
    ['"xxaxx".strip("x")', 'a'],
    ['"xyaxy".strip("xy")', 'a'],
    ['"aaa".strip("a")', ''],
    ['"  a".strip(None)', 'a'],
    ['"abc".strip("")', 'abc'],
    ['"\\x1c\\x1fa\\x85".strip()', 'a'],
    ['"MiXed".upper()', 'MIXED'],
    ['"MiXed".lower()', 'mixed'],
    ['"straße".upper()', 'STRASSE'],
    ['"aaa".replace("a", "b", 2)', 'bba'],
    ['"aaa".replace("a", "b", 0)', 'aaa'],
    ['"aaa".replace("a", "b", -1)', 'bbb'],
    ['"abc".replace("", "-")', '-a-b-c-'],
    ['"abc".replace("", "-", 2)', '-a-bc'],
    ['"".replace("", "x")', 'x'],
    ['"😀".replace("", "|")', '|😀|'],
    ['"hello".replace("l", "")', 'heo'],
  ])('gives %s', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it('faults when an argument is not text', () => {
    expect(faultOf('"abc".replace("a", 1)')).toMatchObject({
      kind: 'TypeError',
      message: 'replace() argument 2 must be str, not int',
    });
    expect(faultOf('"abc".strip(1)').kind).toBe('TypeError');
  });
});

describe('startswith and endswith (charter: startswith, endswith)', () => {
  it.each([
    ['"hello".startswith("he")', true],
    ['"hello".startswith("")', true],
    ['"hello".startswith("hello!")', false],
    ['"hello".startswith(("x", "he"))', true],
    ['"hello".startswith(())', false],
    ['"hello".startswith("ll", 2)', true],
    ['"hello".startswith("", 5)', true],
    ['"hello".startswith("", 6)', false],
    ['"hello".startswith("he", 0, 1)', false],
    ['"hello".startswith("", 3, 2)', false],
    ['"hello".startswith("e", -4)', true],
    ['"hello".endswith("lo")', true],
    ['"hello".endswith("ll", 0, 4)', true],
    ['"hello".endswith("lo", -2)', true],
    ['"hello".endswith("h", 0, -4)', true],
    ['"hello".endswith("", 9)', false],
    ['"a😀b".startswith("😀", 1)', true],
    ['"hello".startswith("h", None)', true],
  ])('gives %s = %j', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it('faults when the prefix is not text or a tuple of text', () => {
    expect(faultOf('"a".startswith(1)')).toMatchObject({
      kind: 'TypeError',
      message: 'startswith first arg must be str or a tuple of str, not int',
    });
    expect(faultOf('"a".endswith(("a", 1))').kind).toBe('TypeError');
  });
});

describe('method lookup (charter: non-behaviours)', () => {
  it('refuses a str method CPython has but PyBot does not run, with NotYetSupported', () => {
    expect(faultOf('"a".title()')).toMatchObject({ kind: 'NotYetSupported' });
    expect(faultOf('"a".find("a")').kind).toBe('NotYetSupported');
  });

  it('raises AttributeError for a name Python has no such method for', () => {
    expect(faultOf('"a".nothing()')).toMatchObject({
      kind: 'AttributeError',
      message: "'str' object has no attribute 'nothing'",
    });
  });

  it('faults on a wrong argument count with CPython-style text', () => {
    expect(faultOf('"a".upper(1)').message).toBe('str.upper() takes no arguments (1 given)');
    expect(faultOf('"a".join()').message).toBe('str.join() takes exactly one argument (0 given)');
    expect(faultOf('"a".replace("a")').kind).toBe('TypeError');
  });
});
