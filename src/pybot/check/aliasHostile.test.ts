import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertAcceptedBeyondAliasing,
  assertRejected,
} from '../../../tests/pybot/support/checkAssert';
import { plain, type Plain } from '../../../tests/pybot/support/plain';
import { evaluateMain } from '../vm/run';

/**
 * Charter S2-8 (L5, PB-125, PB-126): scripts written to slip a second reference past the rule. Each one hides the
 * sharing behind chained assignment, a swap, `or`, a helper that returns its argument, a dict or tuple or list display,
 * an item of a display, an item read, or a list that is stored in memory. The refusals are pinned to the exact code,
 * line and column, and for each refusal that CPython would answer differently the VM, run anyway, is shown to differ.
 * The accepted scripts are the ones that look the same but copy, and they must answer as CPython does.
 * Oracle: answers worked out by hand from Python's rules (a list is one shared object); no tool produced them.
 */

const KEEP = 'def keep(v):\n    return v\n\n';
const inMain = (body: string, helpers = ''): string =>
  `${helpers}def main():\n${body
    .split('\n')
    .map((line) => `    ${line}`)
    .join('\n')}\n`;

interface Refusal {
  readonly name: string;
  readonly source: string;
  readonly findings: readonly string[];
  /** What CPython answers, set only where the VM, run anyway, would answer differently. */
  readonly cpython?: Plain;
}

const REFUSALS: readonly Refusal[] = [
  {
    name: 'a chained assignment gives two names one list',
    source: inMain('a = b = []\na.append(1)\nreturn b'),
    findings: ['alias.shared@3:5'],
    cpython: [1],
  },
  {
    name: 'a swap of two names makes each a name that came from the other',
    source: inMain('a = []\nb = []\na, b = b, a\na.append(1)\nreturn b'),
    findings: ['alias.shared@5:5'],
  },
  {
    name: 'a or [] hands back the first list itself',
    source: inMain('a = [1]\nx = a or []\nx.append(2)\nreturn a'),
    findings: ['alias.shared@4:5'],
    cpython: [1, 2],
  },
  {
    name: 'a helper that returns its argument keeps a second reference',
    source: inMain('a = [1]\nb = keep(a)\na.append(2)\nreturn b', KEEP),
    findings: ['alias.escapes@6:14'],
    cpython: [1, 2],
  },
  {
    name: 'a dict display holds the list that is changed afterwards',
    source: inMain('a = [1]\nd = {"k": a}\na.append(2)\nreturn d'),
    findings: ['alias.escapes@3:15'],
    cpython: { dict: [['k', [1, 2]]] },
  },
  {
    name: 'a tuple display holds the list that is changed afterwards',
    source: inMain('a = [1]\nt = (a, 1)\na.append(2)\nreturn t'),
    findings: ['alias.escapes@3:10'],
    cpython: { tuple: [[1, 2], 1] },
  },
  {
    name: 'a list that is appended to itself',
    source: inMain('a = [1]\na.append(a)\nreturn a'),
    findings: ['alias.escapes@3:14'],
  },
  {
    name: 'a list that is stored into its own item',
    source: inMain('a = [1]\na[0] = a\nreturn a'),
    findings: ['alias.escapes@3:12'],
  },
  {
    name: 'a list in a display is changed through the display',
    source: inMain('a = [1]\nb = [a]\nb[0].append(2)\nreturn a'),
    findings: ['alias.nested@4:5'],
    cpython: [1, 2],
  },
  {
    name: 'a loop index reaches into the rows of a list',
    source: inMain('xs = [[1]]\nfor i in range(1):\n    xs[i].append(2)\nreturn xs'),
    findings: ['alias.nested@4:9'],
  },
  {
    name: 'an augmented change through the name of an item',
    source: inMain('a = [[1]]\nb = a[0]\nb += [2]\nreturn a'),
    findings: ['alias.augment@4:5'],
    cpython: [[1, 2]],
  },
  {
    name: 'a name set again to a fresh list is still a name that held another list',
    source: inMain('a = [1]\nb = a\nb = []\nb.append(1)\nreturn a'),
    findings: ['alias.shared@5:5'],
  },
  {
    name: 'a host list read into a name',
    source: inMain('a = ship.cargo\na.append(1)\nreturn a', 'from pybot.state import ship\n'),
    findings: ['alias.shared@4:5'],
  },
  {
    name: 'a list stored in memory that is also changed through its name',
    source: inMain(
      'a = [1]\nmemory["x"] = a\na.append(2)\nreturn None',
      'from pybot.state import memory\n'
    ),
    findings: ['alias.escapes@4:19'],
  },
];

describe('charter S2-8 (L5): Check refuses each way of hiding a second reference', () => {
  it.each(REFUSALS)('refuses $name', ({ source, findings }) => {
    const found = assertRejected(source).map(
      (item) => `${item.code}@${item.span.line}:${item.span.col}`
    );
    expect(found).toEqual(findings);
  });
});

const DIVERGENCES = REFUSALS.flatMap(({ name, source, cpython }) =>
  cpython === undefined ? [] : [{ name, source, cpython }]
);

describe('charter S2-8 (L5): where CPython answers differently, the VM run anyway would be wrong', () => {
  it.each(DIVERGENCES)('differs from CPython on $name', ({ source, cpython }) => {
    const outcome = evaluateMain(assertAcceptedBeyondAliasing(source));
    expect(outcome.status).toBe('returned');
    expect(outcome.status === 'returned' ? plain(outcome.value) : undefined).not.toEqual(cpython);
  });
});

interface Accepted {
  readonly name: string;
  readonly source: string;
  readonly cpython: Plain;
}

const ACCEPTED: readonly Accepted[] = [
  {
    name: 'a + [] makes a new list',
    source: inMain('a = [1]\nb = a + []\nb.append(2)\nreturn a'),
    cpython: [1],
  },
  {
    name: 'a * 1 makes a new list',
    source: inMain('a = [1]\nb = a * 1\nb.append(2)\nreturn a'),
    cpython: [1],
  },
  {
    name: 'list(a) makes a copy that is kept',
    source: inMain('a = [1]\nb = list(a)\na.append(2)\nreturn b'),
    cpython: [1],
  },
  {
    name: 'sorted(a) makes a new list',
    source: inMain('a = [2, 1]\nb = sorted(a)\nb.append(3)\nreturn a'),
    cpython: [2, 1],
  },
  {
    name: 'list(reversed(a)) makes a new list',
    source: inMain('a = [2, 1]\nb = list(reversed(a))\nb.append(3)\nreturn a'),
    cpython: [2, 1],
  },
  {
    name: 'dict(a) makes a new dict',
    source: inMain('a = {"k": 1}\nb = dict(a)\nb["z"] = 2\nreturn a'),
    cpython: { dict: [['k', 1]] },
  },
  {
    name: 'list(a.keys()) is a copy of the keys',
    source: inMain('a = {"k": 1}\nk = list(a.keys())\na["z"] = 2\nreturn k'),
    cpython: ['k'],
  },
  {
    name: 'two lists set by one unpacking',
    source: inMain('a, b = [1], [2]\na.append(b[0])\nreturn a'),
    cpython: [1, 2],
  },
  {
    name: 'a number taken from an item and changed',
    source: inMain('n = [1]\nm = n[0]\nm += 1\nreturn m'),
    cpython: 2,
  },
];

describe('charter S2-8 (L5): scripts that look alike but copy are accepted and answer as CPython does', () => {
  it.each(ACCEPTED)('accepts and answers for $name', ({ source, cpython }) => {
    const outcome = evaluateMain(assertAccepted(source));
    expect(outcome.status).toBe('returned');
    expect(outcome.status === 'returned' ? plain(outcome.value) : undefined).toEqual(cpython);
  });
});
