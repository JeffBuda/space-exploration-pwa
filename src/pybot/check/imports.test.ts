import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertOnlyDiagnostic,
  positionOf,
} from '../../../tests/pybot/support/checkAssert';

/**
 * Charter (LANGUAGE.md section 4, PB-048, PB-138, PB-144): only math, random and pybot import; math and random
 * expose only their v1 members; pybot exposes the helpers and native queries; an import sits at the top level;
 * a member read through a module name (math.sin) is checked the same way as a from-import.
 */

const expectImportRefused = (source: string, code: string, marker: string) => {
  const diagnostic = assertOnlyDiagnostic(source);
  expect(diagnostic.code).toBe(code);
  expect({ line: diagnostic.span.line, col: diagnostic.span.col }).toEqual(
    positionOf(source, marker)
  );
};

describe('the whitelisted modules import (PB-048, PB-144)', () => {
  it.each([
    ['import math', 'import math\ndef main():\n    return math.floor(2.5)\n'],
    ['import random', 'import random\ndef main():\n    return random.randint(1, 6)\n'],
    ['import pybot.v1 as v1', 'import pybot.v1 as v1\ndef main():\n    return v1.trade("Fe")\n'],
    [
      'from math import sqrt, floor',
      'from math import sqrt, floor\ndef main():\n    return sqrt(floor(4.0))\n',
    ],
    [
      'from random import choice',
      'from random import choice\ndef main():\n    return choice([1, 2])\n',
    ],
    [
      'from pybot.v1 import route_cost',
      'from pybot.v1 import route_cost\ndef main():\n    return route_cost("A")\n',
    ],
  ])('accepts %s', (_label, source) => {
    assertAccepted(source);
  });

  it.each(['os', 'sys', 'json', 'math.sqrt'])('refuses import %s', (name) => {
    const source = `import ${name}\n`;
    expectImportRefused(source, 'import.module', name);
  });

  it('refuses a from-import of a module that is not whitelisted', () => {
    expectImportRefused('from os import path\n', 'import.module', 'from os');
  });

  it('refuses a relative import', () => {
    expect(assertOnlyDiagnostic('from . import x\n').code).toBe('unsupported.relative_import');
  });
});

describe('the members of each module are the v1 members (LANGUAGE.md section 6, PB-138)', () => {
  it.each(['floor', 'ceil', 'sqrt', 'fabs', 'inf', 'pi'])('imports math.%s', (name) => {
    assertAccepted(`from math import ${name}\ndef main():\n    return ${name}\n`);
  });

  it.each(['random', 'uniform', 'randint', 'randrange', 'choice', 'shuffle', 'sample'])(
    'imports random.%s',
    (name) => {
      assertAccepted(`from random import ${name}\ndef main():\n    return ${name}\n`);
    }
  );

  it.each([
    ['from math import sin', 'sin', 'math'],
    ['from math import pow', 'pow', 'math'],
    ['from random import seed', 'seed', 'random'],
    ['from random import Random', 'Random', 'random'],
    ['from pybot.v1 import nope', 'nope', 'pybot.v1'],
  ])('refuses %s and lists the names the module has', (source, name, module) => {
    const diagnostic = assertOnlyDiagnostic(source);
    expect(diagnostic.code).toBe('import.member');
    expect(diagnostic.message.startsWith(`${module} has no ${name} in PyBot v1.`)).toBe(true);
  });

  it('refuses a math attribute read through the module name', () => {
    const source = 'import math\ndef main():\n    return math.sin(1)\n';
    expectImportRefused(source, 'import.member', 'math.sin');
  });

  it('refuses random.seed, because scripts cannot reset the generator (LANGUAGE.md section 6)', () => {
    const source = 'import random\ndef main():\n    return random.seed(1)\n';
    const diagnostic = assertOnlyDiagnostic(source);
    expect(diagnostic.code).toBe('import.member');
    expect(diagnostic.message).toBe(
      'random has no seed in PyBot v1. Its names are: random, uniform, randint, randrange, choice, shuffle, sample.'
    );
  });

  it('refuses an unknown pybot attribute through the module name', () => {
    const source = 'import pybot.v1 as v1\ndef main():\n    return v1.nope()\n';
    expectImportRefused(source, 'import.member', 'v1.nope');
  });

  it('does not check attributes of a local that shadows the module name', () => {
    assertAccepted('import math\ndef main():\n    math = 3\n    return math + 1\n');
  });
});

describe('imports and star imports sit at the top level (LANGUAGE.md section 2)', () => {
  it('refuses an import inside a def', () => {
    expectImportRefused(
      'def main():\n    import math\n    return None\n',
      'import.not_top_level',
      'import math'
    );
  });

  it('refuses a star import from any module, including pybot and random', () => {
    expect(assertOnlyDiagnostic('from random import *\n').code).toBe('unsupported.star_import');
    expect(assertOnlyDiagnostic('from pybot.v1 import *\n').code).toBe('unsupported.star_import');
    expect(assertOnlyDiagnostic('from pybot.v1.probe import *\n').code).toBe(
      'unsupported.star_import'
    );
  });

  it('accepts explicit as aliases on whitelisted module and submodule imports', () => {
    assertAccepted('import math as m\ndef main():\n    return m.sqrt(4)\n');
    assertAccepted('from math import sqrt as root\ndef main():\n    return root(4)\n');
    assertAccepted('from pybot.v1 import scan_system as s\ndef main():\n    return s()\n');
  });

  it('checks submodule attribute access on pybot.<submod> and imported submodules', () => {
    assertAccepted('import pybot.v1 as v1\ndef main():\n    return v1.cargo.amount("Fe")\n');
    assertAccepted('from pybot.v1 import cargo\ndef main():\n    return cargo.amount("Fe")\n');
    expectImportRefused(
      'from pybot.v1 import cargo\ndef main():\n    return cargo.bogus()\n',
      'import.member',
      'cargo.bogus'
    );
    expectImportRefused(
      'import pybot.v1 as v1\ndef main():\n    return v1.cargo.bogus()\n',
      'import.member',
      'v1.cargo.bogus'
    );
  });
});
