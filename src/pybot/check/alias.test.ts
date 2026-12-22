import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertOnlyDiagnostic,
  assertRejected,
  positionOf,
} from '../../../tests/pybot/support/checkAssert';

/**
 * Charter S2-8 (L1, LANGUAGE.md section 3, PB-125, PB-126, PB-040): PyBot copies a list or dict on every change, so Check
 * refuses any program in which Python would change one in place while something else could still see it.
 *   C1 Nested containers: a list or dict reached through an item (`ys = xs[0]`, `d["a"][0] = v`) is shared with its owner.
 *   C2 Loops: a loop variable is an item of what it loops over; a loop reads its list live while it runs.
 *   C3 Escapes: a name changed in place is never kept a second time (rebound, passed, stored, viewed), except by return.
 *   C4 Sources: only a local that holds new values may be changed (not a parameter, a call result, a module value).
 *   C5 Order: a change is not mixed into a statement that still holds the object.
 *   C6 memory: `memory[key]` may be changed in place, but nothing may keep a second reference to it.
 *   C7 Messages: each refusal names the binding or path and offers a fix that Check accepts.
 *   C8 Shapes that must stay legal, so the rule does not refuse ordinary scripts.
 * Oracle: hand-written expectations here; the parked golden and the CPython comparison are in vm/golden.test.ts and the
 * fuzzer (L4, held until S2-7).
 */

function main(...lines: readonly string[]): string {
  return `def main():\n${lines.map((line) => `    ${line}`).join('\n')}\n`;
}

function stateMain(...lines: readonly string[]): string {
  return `from pybot.state import ship, memory\n\ndef main():\n${lines
    .map((line) => `    ${line}`)
    .join('\n')}\n`;
}

const codesOf = (source: string): readonly string[] =>
  assertRejected(source).map((item) => item.code);

function assertRefusedOnly(source: string, code: string): void {
  expect(assertOnlyDiagnostic(source).code).toBe(code);
}

describe('C1 nested container aliasing', () => {
  it('refuses a list taken from an item and changed, because Python would change the owner too', () => {
    assertRefusedOnly(
      main('xs = [[1, 2]]', 'ys = xs[0]', 'ys.append(3)', 'return xs'),
      'alias.shared'
    );
  });

  it('names the item and the line the second name came from', () => {
    const message = assertOnlyDiagnostic(
      main('xs = [[1, 2]]', 'ys = xs[0]', 'ys.append(3)', 'return xs')
    ).message;
    expect(message).toContain('ys could be the same list or dict as xs[0] (line 3)');
  });

  it('refuses a dict item read into a name and then changed', () => {
    assertRefusedOnly(
      main('d = {"a": [1]}', 'row = d["a"]', 'row.append(2)', 'return d'),
      'alias.shared'
    );
  });

  it('refuses an item assignment through an alias of an item', () => {
    assertRefusedOnly(
      main('xs = [[1, 2]]', 'inner = xs[0]', 'inner[1] = 9', 'return xs'),
      'alias.shared'
    );
  });

  it('refuses an item assignment two levels down, xs[0][1] = v', () => {
    assertRefusedOnly(main('xs = [[1, 2]]', 'xs[0][1] = 9', 'return xs'), 'alias.nested');
  });

  it('refuses a nested dict and list store, d["a"][0] = v', () => {
    assertRefusedOnly(main('d = {"a": [1]}', 'd["a"][0] = 5', 'return d'), 'alias.nested');
  });

  it('refuses a method on an item, d["a"].append(v), and names the path', () => {
    const diagnostic = assertOnlyDiagnostic(main('d = {"a": [1]}', 'd["a"].append(2)', 'return d'));
    expect(diagnostic.code).toBe('alias.nested');
    expect(diagnostic.message).toContain("d['a'] is stored inside d");
  });

  it('refuses an augmented change to an item that may be a list, xs[0] += [v]', () => {
    assertRefusedOnly(main('xs = [[1]]', 'xs[0] += [2]', 'return xs'), 'alias.nested');
  });

  it('allows reading nested values and rewriting a whole item', () => {
    assertAccepted(
      main('xs = [[1, 2]]', 'first = xs[0][1]', 'xs[0] = xs[0] + [3]', 'return [first, xs]')
    );
  });
});

describe('C2 loop and comprehension bindings', () => {
  it('refuses to change a loop variable that is a row of what it loops over', () => {
    const source = main(
      'grid = [[1], [2]]',
      'for row in grid:',
      '    row.append(0)',
      'return grid'
    );
    expect(assertOnlyDiagnostic(source).code).toBe('alias.shared');
  });

  it('names the loop the item came from', () => {
    const source = main('grid = [[1]]', 'for row in grid:', '    row.append(0)', 'return grid');
    expect(assertOnlyDiagnostic(source).message).toContain(
      'an item of grid (the for loop on line 3)'
    );
  });

  it('refuses to change the loop variable after the loop has ended', () => {
    const source = main(
      'grid = [[1]]',
      'for row in grid:',
      '    pass',
      'row.append(0)',
      'return grid'
    );
    expect(assertOnlyDiagnostic(source).code).toBe('alias.shared');
  });

  it('accepts a list comprehension that copies items and rejects mutating a list while a comprehension iterates it', () => {
    assertAccepted(main('grid = [[1]]', 'rows = [r for r in grid]', 'return rows'));
    assertRefusedOnly(
      main('xs = [1]', 'ys = [xs.append(x) for x in xs]', 'return ys'),
      'alias.loop'
    );
  });

  it('refuses to change a list inside a for loop that reads it', () => {
    assertRefusedOnly(
      main('xs = [1]', 'for x in xs:', '    xs.append(x)', 'return xs'),
      'alias.loop'
    );
  });

  it('refuses an item store inside a loop over the same list', () => {
    assertRefusedOnly(
      main('xs = [1, 2]', 'for x in xs:', '    xs[1] = 9', 'return xs'),
      'alias.loop'
    );
  });

  it.each(['enumerate(xs)', 'reversed(xs)', 'zip(xs, xs)'])(
    'refuses a change while the loop reads %s lazily',
    (iterable) => {
      const source = main('xs = [1]', `for x in ${iterable}:`, '    xs.append(1)', 'return xs');
      expect(codesOf(source)).toContain('alias.loop');
    }
  );

  it('refuses a dict change inside a loop over its keys, items or itself', () => {
    const loops = ['d', 'd.keys()', 'd.items()', 'd.values()'];
    loops.forEach((iterable) => {
      const source = main('d = {"a": 1}', `for k in ${iterable}:`, '    d["b"] = 2', 'return d');
      expect(codesOf(source)).toContain('alias.loop');
    });
  });

  it('allows the change when the loop reads a copy or a number range', () => {
    assertAccepted(main('xs = [1]', 'for x in list(xs):', '    xs.append(x)', 'return xs'));
    assertAccepted(main('xs = [1]', 'for x in sorted(xs):', '    xs.append(x)', 'return xs'));
    assertAccepted(
      main('xs = [1]', 'for i in range(len(xs)):', '    xs[i] = xs[i] + 1', 'return xs')
    );
  });
});

describe('C3 escape paths', () => {
  it('refuses a second name for a list that is changed, at the line that keeps it', () => {
    const source = main('a = [1]', 'b = a', 'a.append(2)', 'return b');
    const diagnostic = assertOnlyDiagnostic(source);
    expect(diagnostic.code).toBe('alias.escapes');
    expect(diagnostic.span.line).toBe(3);
    expect(diagnostic.message).toContain('changed in place on line 4');
  });

  it('refuses to change the second name instead', () => {
    assertRefusedOnly(main('a = [1]', 'b = a', 'b.append(2)', 'return a'), 'alias.shared');
  });

  it('refuses to pass a changed list to a function of the script', () => {
    const source =
      'def total(xs):\n    return len(xs)\n\n' +
      main('a = [1]', 'a.append(2)', 'n = total(a)', 'return n');
    assertRefusedOnly(source, 'alias.escapes');
  });

  it('allows a changed list to be handed to a helper in the returned value, because the def ends there', () => {
    const helper = 'def total(xs):\n    return len(xs)\n\n';
    assertAccepted(helper + main('a = [1]', 'a.append(2)', 'return total(a)'));
  });

  it.each([
    ['another list', 'grid = []', 'grid.append(row)'],
    ['a dict value', 'grid = {}', 'grid["k"] = row'],
    ['a list display', 'grid = []', 'grid = [row, 1]'],
    ['a tuple', 'grid = []', 'grid = (row, 1)'],
    ['a dict display', 'grid = []', 'grid = {"k": row}'],
  ])('refuses to store a changed list in %s', (_name, first, second) => {
    const source = main(first, 'row = [1]', 'row.append(2)', second, 'return grid');
    expect(codesOf(source)).toContain('alias.escapes');
  });

  it('refuses a live view of a changed dict kept in a name', () => {
    assertRefusedOnly(
      main('d = {"a": 1}', 'keys = d.keys()', 'd["z"] = 2', 'return list(keys)'),
      'alias.escapes'
    );
  });

  it('refuses a changed list given back by a or b', () => {
    assertRefusedOnly(main('a = [1]', 'a.append(2)', 'b = a or []', 'return b'), 'alias.escapes');
  });

  it('refuses a changed list returned inside a value that also changes it', () => {
    expect(codesOf(main('a = [1]', 'return [a, a.pop()]'))).toEqual(['alias.order']);
  });

  it('allows a copy to be kept, and a list to be returned or returned inside a value', () => {
    assertAccepted(main('a = [1]', 'b = list(a)', 'a.append(2)', 'return b'));
    assertAccepted(main('a = [1]', 'a.append(2)', 'return a'));
    assertAccepted(main('a = [1]', 'a.append(2)', 'return [a, 1]'));
    assertAccepted(main('a = [1]', 'g = []', 'g.append(list(a))', 'a.append(2)', 'return g'));
  });
});

describe('C4 sources that are not new', () => {
  it('refuses to change a parameter and says why', () => {
    const source = 'def add(items):\n    items.append(1)\n\n' + main('return None');
    const diagnostic = assertOnlyDiagnostic(source);
    expect(diagnostic.code).toBe('alias.parameter');
    expect(diagnostic.message).toContain('items is a parameter');
  });

  it('refuses an augmented change and a shuffle of a parameter', () => {
    const grown = 'def f(p):\n    p += [1]\n\n' + main('return None');
    assertRefusedOnly(grown, 'alias.augment');
    const shuffled = 'import random\n\ndef f(p):\n    random.shuffle(p)\n\n' + main('return None');
    assertRefusedOnly(shuffled, 'alias.parameter');
  });

  it('refuses to change a call result, and accepts it once copied', () => {
    const helper = 'def make():\n    return [1]\n\n';
    assertRefusedOnly(helper + main('xs = make()', 'xs.append(2)', 'return xs'), 'alias.shared');
    assertAccepted(helper + main('xs = list(make())', 'xs.append(2)', 'return xs'));
  });

  it('refuses a name set from another name', () => {
    assertRefusedOnly(
      main('fresh = []', 'alias = fresh', 'alias.append(1)', 'return fresh'),
      'alias.shared'
    );
  });

  it('refuses an augmented change through a second name, and keeping a name that is augmented', () => {
    assertRefusedOnly(main('x = []', 'y = x', 'y += [1]', 'return x'), 'alias.augment');
    assertRefusedOnly(main('x = []', 'x += [1]', 'y = x', 'return y'), 'alias.escapes');
  });

  it('refuses two names set by one assignment', () => {
    assertRefusedOnly(main('a = b = []', 'a.append(1)', 'return b'), 'alias.shared');
  });

  it('pairs a tuple unpack with its display, so only a name moved from another name is shared', () => {
    assertAccepted(main('a, b = [], []', 'a.append(1)', 'return [a, b]'));
    assertRefusedOnly(
      main('x = []', 'y = []', 'a, b = x, y', 'a.append(1)', 'return x'),
      'alias.shared'
    );
  });

  it('refuses a module-level list and a host list', () => {
    assertRefusedOnly(
      'ITEMS = [1]\n\n' + main('ITEMS.append(2)', 'return ITEMS'),
      'alias.module_level'
    );
    assertRefusedOnly(
      stateMain('cargo = ship.cargo', 'cargo.append(1)', 'return cargo'),
      'alias.shared'
    );
  });

  it('names x = x + y as the fix for a += that cannot be proved to be on a number', () => {
    const source = stateMain('e = ship.energy', 'f = ship.fuel', 'e += f', 'return e');
    const diagnostic = assertOnlyDiagnostic(source);
    expect(diagnostic.code).toBe('alias.augment');
    expect(diagnostic.message).toContain('Write e = e + ... instead');
    assertAccepted(stateMain('e = ship.energy', 'f = ship.fuel', 'e = e + f', 'return e'));
  });

  it('keeps += on a number legal when either side is known to be a number', () => {
    assertAccepted(stateMain('e = ship.energy', 'e += 1', 'return e'));
    assertAccepted(main('t = 0', 'for v in [1, 2]:', '    t += v', 'return t'));
    assertAccepted(stateMain('n = len(ship.cargo)', 'n += ship.energy', 'return n'));
  });

  it.each(['f - 1', 'f / 2', 'f // 2', 'f ** 2', '-f', 'not f'])(
    'knows %s is a number, so n += it cannot extend a list',
    (value) => {
      assertAccepted(stateMain('n = ship.energy', 'f = ship.fuel', `n += ${value}`, 'return n'));
    }
  );

  it('refuses n += f % 2, because % on text builds text that a list could be extended by', () => {
    assertRefusedOnly(
      stateMain('n = ship.energy', 'f = ship.fuel', 'n += f % 2', 'return n'),
      'alias.augment'
    );
  });

  it('allows a += on a name set from a + or a *, which always builds a new value', () => {
    assertAccepted(stateMain('n = ship.energy + ship.fuel', 'f = ship.fuel', 'n += f', 'return n'));
    assertAccepted(stateMain('n = ship.energy * 2', 'f = ship.fuel', 'n += f', 'return n'));
  });

  it('does not treat numbers and text as lists, so += on them is fine', () => {
    assertAccepted(
      main('total = 0', 'total += 1', 'name = "a"', 'name += "b"', 'return [total, name]')
    );
    assertAccepted(stateMain('n = ship.energy', 'n += 5', 'copy = n', 'return copy'));
  });

  it('allows a shuffle of a new list, through import random and from random import', () => {
    assertAccepted('import random\n\n' + main('xs = [1, 2]', 'random.shuffle(xs)', 'return xs'));
    assertAccepted(
      'from random import shuffle\n\n' + main('xs = [1, 2]', 'shuffle(xs)', 'return xs')
    );
  });
});

describe('C5 order of evaluation inside one statement', () => {
  it.each([
    'v = xs + [xs.pop()]',
    'xs.append(xs.pop())',
    'print(xs, xs.pop())',
    'xs[xs.pop()] = 1',
    'xs[0] += xs.pop()',
    'xs.index(xs.pop())',
  ])('refuses %s, where the first read of xs is still held', (line) => {
    expect(codesOf(main('xs = [1, 2, 3]', line, 'return xs'))).toContain('alias.order');
  });

  it.each([
    'v = [xs.pop(), xs.pop()]',
    'v = len(xs) + xs.pop()',
    'v = xs[0] + xs.pop()',
    'xs[0] = xs.pop()',
    'xs.extend(xs)',
    'xs.append(len(xs))',
  ])('allows %s, which Python and PyBot run in the same order', (line) => {
    assertAccepted(main('xs = [1, 2, 3]', line, 'return xs'));
  });
});

describe('C5 changes that are not behind a name', () => {
  it('refuses a change to a value another container holds, d.get(k).append(v)', () => {
    assertRefusedOnly(main('d = {"k": [1]}', 'd.get("k").append(2)', 'return d'), 'alias.unnamed');
  });

  it('leaves a change to a new temporary to the VM, which faults on it', () => {
    assertAccepted(main('[1, 2].append(3)', 'return None'));
  });
});

describe('C6 memory round trips and boundaries', () => {
  it('allows memory[key] = value and changing the list stored at a key', () => {
    assertAccepted(
      stateMain(
        'memory["route"] = []',
        'memory["route"].append(1)',
        'memory["route"][0] = 2',
        'return None'
      )
    );
  });

  it('allows counters, and keys that are never changed in place, to hold any value', () => {
    assertAccepted(
      stateMain(
        'memory["count"] = memory.get("count", 0) + 1',
        'memory["n"] += 1',
        'memory["energy"] = ship.energy',
        'memory["route"].append(1)',
        'return None'
      )
    );
  });

  it('refuses to read the stored list into a name that is then changed', () => {
    assertRefusedOnly(
      stateMain('memory["route"] = []', 'x = memory["route"]', 'x.append(1)', 'return None'),
      'alias.shared'
    );
  });

  it('refuses to read a stored list into a name when the same key is changed in place', () => {
    const source = stateMain('memory["route"].append(1)', 'x = memory["route"]', 'return None');
    assertRefusedOnly(source, 'alias.memory_read');
  });

  it('refuses to keep the stored list in a list, a call or a return', () => {
    const lines = [
      'keep = [memory["route"]]',
      'return memory["route"]',
      'print(len(memory["route"]), helper(memory["route"]))',
    ];
    lines.forEach((line) => {
      const source =
        'from pybot.state import memory\ndef helper(v):\n    return v\n\n' +
        main('memory["route"].append(1)', line, 'return None');
      expect(codesOf(source)).toContain('alias.memory_read');
    });
  });

  it('allows reading a stored list as a copy, an item, a length or a loop', () => {
    assertAccepted(
      stateMain(
        'memory["route"].append(1)',
        'a = list(memory["route"])',
        'b = memory["route"][0]',
        'c = len(memory["route"])',
        'for x in memory["route"]:',
        '    a.append(x)',
        'return None'
      )
    );
  });

  it('refuses to store a list under a key that is changed in place unless the value is new', () => {
    const base = ['memory["route"].append(1)'];
    assertRefusedOnly(
      stateMain(...base, 'memory["route"] = ship.cargo', 'return None'),
      'alias.memory_value'
    );
    assertRefusedOnly(
      stateMain(...base, 'path = [1]', 'memory["route"] = path', 'return None'),
      'alias.memory_value'
    );
    assertAccepted(stateMain(...base, 'path = [1]', 'memory["route"] = list(path)', 'return None'));
    assertAccepted(stateMain(...base, 'memory["route"] = []', 'return None'));
  });

  it('refuses a changed local stored into memory, because memory would keep it', () => {
    assertRefusedOnly(
      stateMain('path = [1]', 'path.append(2)', 'memory["path"] = path', 'return None'),
      'alias.escapes'
    );
  });

  it.each(['x = memory', 'return memory', 'keep = [memory]', 'keep = helper(memory)'])(
    'refuses to assign, return or pass the whole of memory: %s',
    (line) => {
      const source =
        'from pybot.state import memory\ndef helper(v):\n    return v\n\n' +
        main(line, 'return None');
      expect(codesOf(source)).toContain('alias.memory_bare');
    }
  );

  it('refuses to change something two levels below memory', () => {
    assertRefusedOnly(
      stateMain('memory["a"] = [[1]]', 'memory["a"][0].append(2)', 'return None'),
      'alias.nested'
    );
  });

  it('refuses bulk reads of memory while a list in it is changed in place, and allows them otherwise', () => {
    const bulk = ['memory.update({"a": 1})', 'keep = list(memory.values())', 'copy = dict(memory)'];
    bulk.forEach((line) => {
      expect(codesOf(stateMain('memory["route"].append(1)', line, 'return None'))).toContain(
        'alias.memory_method'
      );
      assertAccepted(stateMain(line, 'return None'));
    });
  });

  it('refuses to change a stored list while a loop reads it', () => {
    assertRefusedOnly(
      stateMain('for x in memory["route"]:', '    memory["route"].append(x)', 'return None'),
      'alias.loop'
    );
  });

  it('treats a computed key as any key', () => {
    const source = stateMain(
      'k = "a"',
      'memory[k].append(1)',
      'v = memory["b"]',
      'w = v',
      'return None'
    );
    expect(codesOf(source)).toContain('alias.memory_read');
  });
});

describe('C7 messages name the binding or path and offer a fix Check accepts', () => {
  const helper = 'def make():\n    return [1]\n\n';
  const cases: readonly (readonly [string, string, string, string])[] = [
    [
      'a parameter',
      'def f(items):\n    items.append(1)\n\n' + main('return None'),
      'items_copy = list(items)',
      'def f(items):\n    items_copy = list(items)\n    items_copy.append(1)\n\n' +
        main('return None'),
    ],
    [
      'a loop variable',
      main('grid = [[1]]', 'for row in grid:', '    row.append(0)', 'return grid'),
      'row_copy = list(row)',
      main(
        'grid = [[1]]',
        'for row in grid:',
        '    row_copy = list(row)',
        '    row_copy.append(0)',
        'return grid'
      ),
    ],
    [
      'a call result',
      helper + main('xs = make()', 'xs.append(2)', 'return xs'),
      'xs_copy = list(xs)',
      helper + main('xs = list(make())', 'xs.append(2)', 'return xs'),
    ],
    [
      'a second name',
      main('a = [1]', 'b = a', 'a.append(2)', 'return b'),
      'list(a)',
      main('a = [1]', 'b = list(a)', 'a.append(2)', 'return b'),
    ],
    [
      'a nested item',
      main('xs = [[1]]', 'xs[0].append(2)', 'return xs'),
      'xs[i] = xs[i] + [value]',
      main('xs = [[1]]', 'xs[0] = xs[0] + [2]', 'return xs'),
    ],
    [
      'a loop over the list itself',
      main('xs = [1]', 'for x in xs:', '    xs.append(x)', 'return xs'),
      'for item in list(xs):',
      main('xs = [1]', 'for x in list(xs):', '    xs.append(x)', 'return xs'),
    ],
    [
      'a module-level list',
      'ITEMS = [1]\n\n' + main('ITEMS.append(2)', 'return ITEMS'),
      'ITEMS_copy = list(ITEMS)',
      'ITEMS = [1]\n\n' + main('items = list(ITEMS)', 'items.append(2)', 'return items'),
    ],
    [
      'a += on a name that may hold a shared list',
      stateMain('e = ship.energy', 'f = ship.fuel', 'e += f', 'return e'),
      'e = e + ...',
      stateMain('e = ship.energy', 'f = ship.fuel', 'e = e + f', 'return e'),
    ],
    [
      'an order mix-up',
      main('xs = [1]', 'v = xs + [xs.pop()]', 'return v'),
      'a line of its own',
      main('xs = [1]', 'last = xs.pop()', 'v = xs + [last]', 'return v'),
    ],
    [
      'a change through a call',
      main('d = {"k": [1]}', 'd.get("k").append(2)', 'return d'),
      'd[key] = d[key] + [value]',
      main('d = {"k": [1]}', 'd["k"] = d["k"] + [2]', 'return d'),
    ],
    [
      'a memory list stored from a name',
      stateMain('memory["route"].append(1)', 'path = [1]', 'memory["route"] = path', 'return None'),
      "memory['route'] = list(value)",
      stateMain(
        'memory["route"].append(1)',
        'path = [1]',
        'memory["route"] = list(path)',
        'return None'
      ),
    ],
  ];

  it.each(cases)(
    '%s: the message offers the fix, and the fixed script is accepted',
    (_name, bad, hint, fixed) => {
      expect(
        assertRejected(bad)
          .map((item) => item.message)
          .join('\n')
      ).toContain(hint);
      assertAccepted(fixed);
    }
  );

  it('points the refusal at the line that changes the list', () => {
    const source = main('a = [1]', 'b = a', 'b.append(2)', 'return a');
    const diagnostic = assertOnlyDiagnostic(source);
    expect({ line: diagnostic.span.line, col: diagnostic.span.col }).toEqual(
      positionOf(source, 'b.append(2)')
    );
  });
});

describe('C8 ordinary scripts stay legal', () => {
  it('builds a list in a loop and returns it', () => {
    assertAccepted(main('xs = []', 'for i in range(3):', '    xs.append(i)', 'return xs'));
  });

  it('counts with a dict, sorts, and swaps items', () => {
    assertAccepted(
      main(
        'words = ["a", "b", "a"]',
        'counts = {}',
        'for w in words:',
        '    counts[w] = counts.get(w, 0) + 1',
        'xs = list(range(3))',
        'xs[0], xs[2] = xs[2], xs[0]',
        'xs.sort()',
        'return [counts, xs]'
      )
    );
  });

  it('uses numbers, text and tuples freely across names', () => {
    assertAccepted(
      main(
        'a = 1',
        'b = a',
        'b += 1',
        't = (1, 2)',
        'u = t',
        'u += (3,)',
        's = "x"',
        'r = s',
        'r += "y"',
        'return [a, b, u, r]'
      )
    );
  });

  it('keeps one list per def, so two defs may each change a list of the same name', () => {
    const source =
      'def a():\n    xs = []\n    xs.append(1)\n    return xs\n\ndef main():\n    xs = a()\n    return xs\n';
    assertAccepted(source);
  });
});
