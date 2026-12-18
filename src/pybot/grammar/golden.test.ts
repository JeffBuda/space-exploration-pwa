import { describe, expect, it } from 'vitest';
import golden from '../../../tests/pybot/golden/ast.json';
import { parsedModule } from '../../../tests/pybot/support/astAssert';
import { toNormalForm } from '../../../tests/pybot/support/normalForm';
import { parseSource } from './parse';

const programs = golden.programs;

describe('golden: the PyBot AST equals CPython 3.12 ast.parse on the accepted subset (L2, L4, PB-040)', () => {
  it('commits the hand-written corpus and the seeded generated set, all from CPython 3.12', () => {
    expect(golden.python).toBe('3.12');
    expect(programs.filter((program) => program.origin === 'hand')).toHaveLength(41);
    expect(programs.filter((program) => program.origin === 'generated')).toHaveLength(150);
  });

  it.each(programs)('$name: the AST matches CPython and has no error', (program) => {
    const module = parsedModule(parseSource(program.source));
    expect(toNormalForm(module)).toEqual(program.ast);
  });

  it('keeps the chained comparison, underscore integers and is None forms of PB-137 in the golden', () => {
    const names = programs.map((program) => program.name);
    expect(names).toEqual(expect.arrayContaining(['chained_compare', 'underscores', 'is_none']));
  });
});
