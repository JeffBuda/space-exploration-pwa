import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertOnlyDiagnostic,
  assertRejected,
} from '../../../tests/pybot/support/checkAssert';

/**
 * Charter (LANGUAGE.md section 4, PB-144): host globals and the player verbs are always in scope and cannot be
 * assigned; allowed builtins are in scope; a helper or native query needs its import line; an undefined name
 * and an unavailable builtin are refused.
 */

const inMain = (body: string) => `def main():\n    ${body}\n`;

const HOST_GLOBALS = [
  'ship',
  'system',
  'universe',
  'market',
  'contracts',
  'loans',
  'probes',
  'codex',
  'finances',
  'clock',
  'minigame',
  'legal',
  'memory',
];

const VERBS = ['warp', 'buy', 'sell', 'skip_time', 'plot_route', 'dock', 'land', 'assist'];

const ALLOWED_BUILTINS = [
  'len',
  'abs',
  'min',
  'max',
  'sum',
  'range',
  'sorted',
  'int',
  'float',
  'str',
  'bool',
  'round',
  'list',
  'dict',
  'tuple',
  'any',
  'all',
  'zip',
  'reversed',
  'enumerate',
  'print',
];

const HELPERS = [
  'sort_by',
  'max_by',
  'min_by',
  'survey_step',
  'mine_step',
  'trade_step',
  'travel_step',
  'minigame_step',
];

const NATIVE_QUERIES = [
  'route_cost',
  'route_seconds',
  'reachable',
  'nearest_port',
  'best_sell',
  'cargo_value',
  'energy_for',
];

describe('host globals and verbs require explicit imports (PLAN.md §4.1)', () => {
  it.each(HOST_GLOBALS)(
    'refuses ambient host global %s and suggests pybot.state import',
    (name) => {
      const diagnostic = assertOnlyDiagnostic(inMain(`return ${name} is None`));
      expect(diagnostic.code).toBe('name.helper_not_imported');
      expect(diagnostic.message).toBe(
        `${name} comes from the pybot.state module. Add from pybot.state import ${name} at the top of the script.`
      );
    }
  );

  it.each(HOST_GLOBALS)('accepts host global %s once imported from pybot.state', (name) => {
    assertAccepted(`from pybot.state import ${name}\n${inMain(`return ${name} is None`)}`);
  });

  it.each(VERBS)('refuses ambient verb %s and suggests pybot.commands import', (name) => {
    const diagnostic = assertOnlyDiagnostic(inMain(`return ${name}()`));
    expect(diagnostic.code).toBe('name.helper_not_imported');
    expect(diagnostic.message).toBe(
      `${name} comes from the pybot.commands module. Add from pybot.commands import ${name} at the top of the script.`
    );
  });

  it.each(VERBS)('accepts verb %s once imported from pybot.commands', (name) => {
    assertAccepted(`from pybot.commands import ${name}\n${inMain(`return ${name}()`)}`);
  });
});

describe('host globals and verbs cannot be assigned (PB-144)', () => {
  it.each(HOST_GLOBALS)('refuses to assign the host global %s', (name) => {
    expect(assertOnlyDiagnostic(inMain(`${name} = 1\n    return None`)).code).toBe('name.reserved');
  });

  it.each(VERBS)('refuses to assign the verb %s', (name) => {
    expect(assertOnlyDiagnostic(inMain(`${name} = 1\n    return None`)).code).toBe('name.reserved');
  });

  it('refuses to bind a host name in a for loop', () => {
    expect(assertOnlyDiagnostic(inMain('for ship in []:\n        pass')).code).toBe(
      'name.reserved'
    );
  });

  it('refuses to bind a host name by augmented assignment', () => {
    expect(assertOnlyDiagnostic(inMain('memory += 1\n    return None')).code).toBe('name.reserved');
  });
});

describe('allowed builtins are in scope (LANGUAGE.md section 5, PB-139)', () => {
  it.each(ALLOWED_BUILTINS)('reads the builtin %s without an import', (name) => {
    assertAccepted(inMain(`return ${name}`));
  });
});

describe('helpers and native queries need an import line (PB-144)', () => {
  it.each([...HELPERS, ...NATIVE_QUERIES])(
    'refuses %s without an import and names the import',
    (name) => {
      const diagnostic = assertOnlyDiagnostic(inMain(`return ${name}()`));
      expect(diagnostic.code).toBe('name.helper_not_imported');
      expect(diagnostic.message).toBe(
        `${name} comes from the pybot module. Add from pybot import ${name} at the top of the script.`
      );
    }
  );

  it('refuses from pybot import * and accepts explicit imports of every helper and native query', () => {
    const names = [...HELPERS, ...NATIVE_QUERIES];
    expect(assertRejected(`from pybot import *\n${inMain('return None')}`)[0]?.code).toBe(
      'unsupported.star_import'
    );
    assertAccepted(
      `from pybot import ${names.join(', ')}\n${inMain(`return [${names.join(', ')}]`)}`
    );
  });

  it('binds only the names listed in a from-import, so an unlisted helper is still refused', () => {
    const diagnostic = assertOnlyDiagnostic(
      `from pybot import trade_step\n${inMain('return route_cost("Fe")')}`
    );
    expect(diagnostic.code).toBe('name.helper_not_imported');
  });

  it('a helper imported at the top is in scope in every def', () => {
    assertAccepted(
      `from pybot import trade_step\ndef helper():\n    return trade_step("Fe")\ndef main():\n    return helper()\n`
    );
  });
});

describe('names that are not in scope are refused', () => {
  it('refuses a name that nothing defines (CPython raises NameError at run time)', () => {
    expect(assertOnlyDiagnostic(inMain('return nothing_here')).code).toBe('name.undefined');
  });

  it('refuses a local of another def', () => {
    const diagnostics = assertRejected(
      'def first():\n    value = 1\n    return value\ndef main():\n    return value\n'
    );
    expect(diagnostics.map((item) => item.code)).toEqual(['name.undefined']);
  });

  it.each([
    'isinstance',
    'type',
    'getattr',
    'eval',
    'exec',
    'open',
    'input',
    '__import__',
    'globals',
    'locals',
    'vars',
    'dir',
    'id',
    'hash',
    'compile',
  ])('refuses the unavailable builtin %s', (name) => {
    expect(assertOnlyDiagnostic(inMain(`return ${name}`)).code).toBe('name.unavailable');
  });

  it('accepts a user def that shadows an unavailable builtin name', () => {
    assertAccepted('def type():\n    return 1\ndef main():\n    return type()\n');
  });

  it('accepts a local that shadows a module-level name', () => {
    assertAccepted('LIMIT = 5\ndef main():\n    LIMIT = 6\n    return LIMIT\n');
  });
});
