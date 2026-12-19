import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { evaluateMain } from './run';
import { floatValue, intValue } from './values';

/**
 * Charter S2-4, imports at run time (L1, L2, L5, L6; LANGUAGE.md section 4). Check accepts `import` of the whitelisted
 * modules; the VM runs `math` only. `random` and `pybot` are refused at run time until S2-5 and S3-4.
 * Behaviours: `import math` binds the module so math.sqrt can be read; `from math import` binds each named member.
 * Hostile: `import random` and `from pybot import *` raise NotYetSupported; a name that math does not have is refused.
 * Oracle: the messages in imports.ts, which the golden corpus math_functions and charter S2-4 record.
 */

const outcomeOf = (source: string) => evaluateMain(assertAccepted(source));

describe('import math binds the module', () => {
  it('lets the script call math.sqrt through the module name', () => {
    const outcome = outcomeOf('import math\n\ndef main():\n    return math.sqrt(16)\n');
    expect(outcome).toEqual({ status: 'returned', value: floatValue(4) });
  });
});

describe('from math import binds each named member', () => {
  it('binds the named members with no module name in between', () => {
    const outcome = outcomeOf('from math import floor, pi\n\ndef main():\n    return floor(pi)\n');
    expect(outcome).toEqual({ status: 'returned', value: intValue(3) });
  });
});

describe('the modules PyBot does not run yet raise NotYetSupported', () => {
  it('refuses random until S2-5', () => {
    const outcome = outcomeOf('import random\n\ndef main():\n    return None\n');
    expect(outcome).toMatchObject({
      status: 'raised',
      error: { kind: 'NotYetSupported', message: 'PyBot does not run the random module yet' },
    });
  });

  it('refuses the pybot helper library until S3-4', () => {
    const outcome = outcomeOf('from pybot import *\n\ndef main():\n    return None\n');
    expect(outcome).toMatchObject({
      status: 'raised',
      error: {
        kind: 'NotYetSupported',
        message: 'PyBot does not run the pybot helper library yet',
      },
    });
  });
});
