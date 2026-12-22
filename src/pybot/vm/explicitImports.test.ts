import { describe, expect, it } from 'vitest';
import { programWithoutCheck } from '../../../tests/pybot/support/bypassCheck';
import { assertAccepted, assertRejected } from '../../../tests/pybot/support/checkAssert';
import { emptyMemory } from './memory';
import { seededRandom } from './random/mersenne';
import { runProgram, runWithConsole } from './run';
import type { Host } from './state';
import { intValue, NONE, recordValue, strValue } from './values';

const fakeHost: Host = {
  global: (name) =>
    name === 'ship' ? recordValue('ship', new Map([['credits', intValue(250)]])) : undefined,
  query: () => strValue('sirius'),
};

describe('explicit-import enforcement: Check and defensive VM runtime FAULT', () => {
  it.each([
    'from pybot import *',
    'from pybot.sensors import *',
    'from pybot.nav import *',
    'from pybot.state import *',
    'from math import *',
    'from random import *',
  ])(
    'rejects wildcard import `%s` in Check AND faults with SyntaxError if Check is bypassed',
    (line) => {
      const source = `${line}\n\ndef main():\n    return None\n`;
      expect(assertRejected(source).some((d) => d.code === 'unsupported.star_import')).toBe(true);
      const report = runProgram(
        programWithoutCheck(source),
        seededRandom(0),
        emptyMemory(),
        fakeHost
      );
      expect(report.outcome).toMatchObject({ status: 'raised', error: { kind: 'SyntaxError' } });
    }
  );

  it.each(['import os', 'import sys', 'import importlib', 'from os import path'])(
    'rejects arbitrary/OS import `%s` in Check AND faults with ImportError if bypassed',
    (line) => {
      const source = `${line}\n\ndef main():\n    return None\n`;
      expect(assertRejected(source).some((d) => d.code === 'import.module')).toBe(true);
      const report = runProgram(
        programWithoutCheck(source),
        seededRandom(0),
        emptyMemory(),
        fakeHost
      );
      expect(report.outcome).toMatchObject({ status: 'raised', error: { kind: 'ImportError' } });
    }
  );

  it.each([
    ['ship.credits', 'pybot.state'],
    ['memory.get("k", 0)', 'pybot.state'],
    ['warp()', 'pybot.commands'],
    ['ping_status()', 'pybot.telemetry'],
    ['catalog_elements()', 'pybot.sensors'],
    ['next_hop_toward("N")', 'pybot.nav'],
    ['emit("hi")', 'pybot.log'],
    ['breakpoint()', 'pybot.debug'],
  ])(
    'rejects ambient `%s` in Check (suggesting %s) AND faults with NameError if Check is bypassed',
    (expr, expectedMod) => {
      const source = `def main():\n    return ${expr}\n`;
      const diagnostics = assertRejected(source);
      expect(diagnostics[0]?.code).toBe('name.helper_not_imported');
      expect(diagnostics[0]?.message).toContain(`from ${expectedMod} import`);
      const report = runWithConsole(
        programWithoutCheck(source),
        seededRandom(0),
        emptyMemory(),
        fakeHost
      );
      expect(report.outcome).toMatchObject({ status: 'raised', error: { kind: 'NameError' } });
    }
  );

  it('supports explicit submodule imports, aliases, and nested pybot.<submod>.<fn> access', () => {
    const scripts: readonly (readonly [string, string])[] = [
      [
        'from pybot.sensors import scan_system\ndef main():\n    return scan_system()\n',
        'scan_system',
      ],
      ['from pybot import sensors\ndef main():\n    return sensors.scan_system()\n', 'scan_system'],
      ['from pybot import sensors as s\ndef main():\n    return s.scan_body("b-1")\n', 'scan_body'],
      [
        'import pybot\ndef main():\n    return pybot.nav.next_hop_toward("NE")\n',
        'next_hop_toward',
      ],
      [
        'import pybot.sensors as ps\ndef main():\n    return ps.catalog_elements()\n',
        'catalog_elements',
      ],
      ['from pybot import warp\ndef main():\n    return warp()\n', 'warp'],
    ];
    for (const [source, expectedVerb] of scripts) {
      const report = runProgram(assertAccepted(source), seededRandom(0), emptyMemory(), fakeHost);
      expect(report.outcome).toMatchObject({
        status: 'returned',
        value: { type: 'command', verb: expectedVerb },
      });
    }
  });

  it('supports pybot.state attribute and alias imports without colliding with pybot.memory module', () => {
    const viaState = [
      'from pybot import state, memory',
      'def main():',
      '    memory.set("c", state.ship.credits)',
      '    return memory.get("c", 0)',
      '',
    ].join('\n');
    const report = runWithConsole(
      assertAccepted(viaState),
      seededRandom(0),
      emptyMemory(),
      fakeHost
    );
    expect(report.outcome).toEqual({ status: 'returned', value: intValue(250) });

    const viaRoot = ['import pybot', 'def main():', '    return pybot.ship.credits', ''].join('\n');
    const rootReport = runWithConsole(
      assertAccepted(viaRoot),
      seededRandom(0),
      emptyMemory(),
      fakeHost
    );
    expect(rootReport.outcome).toEqual({ status: 'returned', value: intValue(250) });
  });

  it('rejects unknown members on imported submodules in Check AND AttributeError at runtime', () => {
    const source = 'from pybot import sensors\ndef main():\n    return sensors.laser()\n';
    expect(assertRejected(source)[0]?.code).toBe('import.member');
    const report = runProgram(
      programWithoutCheck(source),
      seededRandom(0),
      emptyMemory(),
      fakeHost
    );
    expect(report.outcome).toMatchObject({ status: 'raised', error: { kind: 'AttributeError' } });
  });

  it('still allows Python builtins ambiently with no imports', () => {
    const report = runWithConsole(
      assertAccepted('def main():\n    return len([1, 2, 3]) + abs(-2)\n')
    );
    expect(report.outcome).toEqual({ status: 'returned', value: intValue(5) });
  });

  it('rejects aliasing a non-reserved import onto a reserved game name', () => {
    const source = 'from math import sqrt as ship\ndef main():\n    return None\n';
    expect(assertRejected(source)[0]?.code).toBe('name.reserved');
    const okSource = 'from pybot.state import ship as my_ship\ndef main():\n    return None\n';
    expect(
      runProgram(assertAccepted(okSource), seededRandom(0), emptyMemory(), fakeHost).outcome
    ).toEqual({
      status: 'returned',
      value: NONE,
    });
  });
});
