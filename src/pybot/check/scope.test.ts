import { describe, expect, it } from 'vitest';
import golden from '../../../tests/pybot/golden/symtable.json';
import {
  assertAccepted,
  assertAcceptedBeyondAliasing,
} from '../../../tests/pybot/support/checkAssert';

/**
 * Charter (LANGUAGE.md section 4, PB-133): Check classifies each name of each def as parameter, local or global
 * the way CPython's symtable does, so the VM can raise UnboundLocalError for a local read before it is assigned.
 * The oracle is tests/pybot/golden/symtable.json, produced by CPython 3.12 (scripts/pybot/symtable_oracle.py).
 */

describe('scope golden: Check agrees with CPython 3.12 symtable (L2, PB-133)', () => {
  it('commits the scope corpus from CPython 3.12', () => {
    expect(golden.python).toBe('3.12');
    expect(golden.programs.length).toBeGreaterThanOrEqual(25);
  });

  it.each(golden.programs)(
    '$name: every script is accepted by Check, but for the aliasing rule',
    (program) => {
      assertAcceptedBeyondAliasing(program.source);
    }
  );

  it.each(golden.programs)(
    '$name: each def has the parameters, locals and globals CPython gives',
    (program) => {
      const checked = assertAcceptedBeyondAliasing(program.source);
      expect(
        checked.functions.map((scope) => ({
          name: scope.name,
          params: [...scope.params].sort(),
          locals: scope.locals,
          globals: scope.globals,
        }))
      ).toEqual(program.functions);
    }
  );

  it.each(golden.programs.filter((program) => !program.star))(
    '$name: the module-level names are the ones CPython binds',
    (program) => {
      const checked = assertAcceptedBeyondAliasing(program.source);
      expect(checked.bindings).toEqual(program.module);
    }
  );
});

describe('scope rules that the VM depends on (LANGUAGE.md section 4)', () => {
  it('classifies a name assigned anywhere in a def as local for the whole def, so an early read is UnboundLocalError', () => {
    const checked = assertAccepted(
      'X = 1\ndef main():\n    total = X + 1\n    print(X)\n    X = 2\n    return total\n'
    );
    const main = checked.functions.find((scope) => scope.name === 'main');
    expect(main?.locals).toEqual(['X', 'total']);
    expect(main?.globals).toEqual(['print']);
  });

  it('treats an augmented assignment as a binding, so total += 1 is local', () => {
    const checked = assertAccepted('def main():\n    total += 1\n    return total\n');
    expect(checked.functions[0]?.locals).toEqual(['total']);
  });

  it('does not bind a name for a subscript store, so the container stays global', () => {
    const checked = assertAcceptedBeyondAliasing(
      'CACHE = {}\ndef main():\n    CACHE["k"] = 1\n    return CACHE["k"]\n'
    );
    expect(checked.functions[0]?.locals).toEqual([]);
    expect(checked.functions[0]?.globals).toEqual(['CACHE']);
  });

  it('lists the parameters of a def and makes them local', () => {
    const checked = assertAccepted(
      'def helper(a, b):\n    return a + b\ndef main():\n    return None\n'
    );
    expect(checked.functions[0]).toMatchObject({
      params: ['a', 'b'],
      locals: ['a', 'b'],
      globals: [],
    });
  });

  it('gives a name bound in one def no meaning in another, so the other def reads the module name', () => {
    const checked = assertAccepted(
      't = 0\ndef first():\n    t = 1\n    return t\ndef second():\n    return t\ndef main():\n    return None\n'
    );
    expect(checked.functions.find((scope) => scope.name === 'second')).toMatchObject({
      locals: [],
      globals: ['t'],
    });
  });

  it('keeps a loop variable local even when it is read after the loop', () => {
    const checked = assertAccepted(
      'from pybot.state import ship\ndef main():\n    for item in ship.cargo:\n        pass\n    return item\n'
    );
    expect(checked.functions[0]?.locals).toEqual(['item']);
  });

  it('records a recursive call as a global read of its own name', () => {
    const checked = assertAccepted(
      'def fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\ndef main():\n    return fact(3)\n'
    );
    expect(checked.functions[0]).toMatchObject({ locals: ['n'], globals: ['fact'] });
  });

  it('lists the module-level names in bindings, sorted as CPython lists them', () => {
    const checked = assertAccepted(
      'def b():\n    return 1\ndef a():\n    return 2\ndef main():\n    return None\n'
    );
    expect(checked.bindings).toEqual(['a', 'b', 'main']);
  });
});
