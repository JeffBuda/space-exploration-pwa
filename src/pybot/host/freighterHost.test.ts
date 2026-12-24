import { describe, expect, it } from 'vitest';
import { checkSource } from '../check/check';
import { FLUENT_MODULE_MEMBERS } from '../check/fluentNames';
import { FREIGHTER_VM_LIMITS, PROBE_VM_LIMITS } from '../limits';
import { DEFAULT_FREIGHTER_SOURCE } from '../reference/defaultFreighterScript';
import { seededRandom } from '../vm/random/mersenne';
import { runFreighterScript, type FreighterHostContext } from './freighterHost';

const RNG = seededRandom(7);

function contextAt(overrides: Partial<FreighterHostContext> = {}): FreighterHostContext {
  return {
    botId: 'fr-1',
    nodeId: 'sol',
    nodeName: 'Sol',
    cargoSymbol: null,
    cargoQty: 0,
    capacity: 40,
    quotes: [
      { symbol: 'IRON', bid: 12, ask: 14 },
      { symbol: 'WATER', bid: 3, ask: 4 },
    ],
    lanes: [
      {
        toNodeId: 'alpha-centauri',
        toName: 'Alpha Centauri',
        distanceLY: 4.3,
        travelSeconds: 7800,
      },
      { toNodeId: 'barnard', toName: 'Barnard', distanceLY: 5.9, travelSeconds: 6900 },
    ],
    ...overrides,
  };
}

function run(source: string, context: FreighterHostContext = contextAt(), memory = {}) {
  return runFreighterScript(context, source, { memory, rng: RNG });
}

function importing(body: string): string {
  return `from pybot.v1.freighter import log, notes, route, trade\n\ndef main():\n${body}\n`;
}

describe('runFreighterScript with the default route script', () => {
  it('buys a batch at the buy port when the hold is empty', () => {
    const result = run(DEFAULT_FREIGHTER_SOURCE);
    expect(result.fault).toBeNull();
    expect(result.command).toEqual({ kind: 'buy', symbol: 'IRON', qty: 12 });
  });

  it('departs for the next stop once it holds the batch', () => {
    const result = run(DEFAULT_FREIGHTER_SOURCE, contextAt({ cargoSymbol: 'IRON', cargoQty: 12 }));
    expect(result.command).toEqual({ kind: 'depart', toNodeId: 'alpha-centauri' });
    expect(result.logs.map((line) => line.message)).toEqual(['leaving sol for alpha-centauri']);
  });

  it('sells everything it holds at the sell port, then leaves with an empty hold', () => {
    const atSell = contextAt({ nodeId: 'barnard', cargoSymbol: 'IRON', cargoQty: 12 });
    expect(run(DEFAULT_FREIGHTER_SOURCE, atSell).command).toEqual({
      kind: 'sell',
      symbol: 'IRON',
      qty: 12,
    });
    const emptied = contextAt({ nodeId: 'barnard', cargoSymbol: null, cargoQty: 0 });
    expect(run(DEFAULT_FREIGHTER_SOURCE, emptied).command).toEqual({
      kind: 'depart',
      toNodeId: 'sol',
    });
  });

  it('faults at a port that is not on its documented route', () => {
    const result = run(DEFAULT_FREIGHTER_SOURCE, contextAt({ nodeId: 'vega' }));
    expect(result.ok).toBe(false);
    expect(result.command).toBeNull();
    expect(result.fault?.kind).toBe('ValueError');
  });

  it('is deterministic: the same inputs give the same result', () => {
    const context = contextAt({ cargoSymbol: 'IRON', cargoQty: 12 });
    expect(run(DEFAULT_FREIGHTER_SOURCE, context)).toEqual(run(DEFAULT_FREIGHTER_SOURCE, context));
  });
});

describe('what a freighter script can see', () => {
  it('reads only its own port: the quote and the cargo of this freighter', () => {
    const result = run(
      importing(
        [
          '    q = trade.quote("IRON")',
          '    cargo = trade.cargo()',
          '    return trade.buy("IRON", int(q.ask) - cargo.qty)',
        ].join('\n')
      )
    );
    expect(result.command).toEqual({ kind: 'buy', symbol: 'IRON', qty: 14 });
  });

  it('reads the travel time of a lane out of this port', () => {
    const result = run(
      importing(
        [
          '    if route.seconds_to("barnard") == 6900.0:',
          '        return route.depart("barnard")',
          '    return None',
        ].join('\n')
      )
    );
    expect(result.command).toEqual({ kind: 'depart', toNodeId: 'barnard' });
  });

  it('gets None for a commodity the port does not quote and a lane it does not have', () => {
    const result = run(
      importing(
        [
          '    if trade.quote("GOLD") is None and route.seconds_to("vega") is None:',
          '        return route.depart("barnard")',
          '    return None',
        ].join('\n')
      )
    );
    expect(result.command).toEqual({ kind: 'depart', toNodeId: 'barnard' });
  });

  it('lists the lanes out of the port and the free space left in the hold', () => {
    const result = run(
      importing(
        [
          '    lanes = route.lanes()',
          '    return trade.buy("WATER", len(lanes) + trade.free_space() - 1)',
        ].join('\n')
      ),
      contextAt({ cargoSymbol: 'IRON', cargoQty: 10 })
    );
    expect(result.command).toEqual({ kind: 'buy', symbol: 'WATER', qty: 31 });
  });

  it('keeps notes between turns', () => {
    const first = run(importing('    notes.increment("laps")\n    return None'));
    const second = run(
      importing('    notes.increment("laps")\n    return None'),
      contextAt(),
      first.memory
    );
    expect(second.memory).toEqual({ laps: 2 });
  });

  it('records log lines with their level and the script line', () => {
    const result = run(importing('    log.warn("low on iron")\n    return None'));
    expect(result.logs).toEqual([{ message: 'low on iron', level: 'warn', line: 4 }]);
  });

  it('waits when main returns None', () => {
    const result = run(importing('    return None'));
    expect(result.ok).toBe(true);
    expect(result.command).toBeNull();
  });
});

describe('what a freighter script is refused', () => {
  it('refuses the ship and probe modules with the freighter named in the message', () => {
    const ship = run('from pybot.v1 import cargo\ndef main():\n    return None\n');
    expect(ship.ok).toBe(false);
    expect(ship.fault?.message).toContain('Ship AutoPylot');
    const probe = run('from pybot.v1.probe import recon\ndef main():\n    return None\n');
    expect(probe.fault?.message).toContain('Recon Probe');
  });

  it('refuses the host globals and ship verbs, so it cannot reach player credits or other ports', () => {
    for (const name of ['ship', 'market', 'finances', 'warp', 'buy', 'travel']) {
      const result = run(`from pybot.v1 import ${name}\ndef main():\n    return None\n`);
      expect(result.ok, name).toBe(false);
      expect(result.fault?.message, name).toContain('Ship AutoPylot');
    }
  });

  it('refuses a freighter module in a ship script and in a probe script', () => {
    const source = 'from pybot.v1.freighter import route\ndef main():\n    return None\n';
    for (const target of ['ship', 'probe'] as const) {
      const checked = checkSource(source, { target });
      expect(checked.ok, target).toBe(false);
      expect(JSON.stringify(checked.ok ? [] : checked.diagnostics), target).toContain(
        'Freighter Bot'
      );
    }
  });

  it('rejects a zero or negative quantity as a command the freighter cannot execute', () => {
    for (const qty of ['0', '-3']) {
      const result = run(importing(`    return trade.buy("IRON", ${qty})`));
      expect(result.ok, qty).toBe(false);
      expect(result.fault?.kind, qty).toBe('CommandRejected');
    }
  });

  it('faults on a wrong argument type', () => {
    const result = run(importing('    return trade.buy("IRON", "twelve")'));
    expect(result.fault?.kind).toBe('TypeError');
  });

  it('stops a script that runs past its instruction budget', () => {
    const result = run(importing('    n = 0\n    while True:\n        n = n + 1\n    return None'));
    expect(result.ok).toBe(false);
    expect(result.fault?.kind).toBe('BudgetExceeded');
    expect(result.usage.instructions).toBeLessThanOrEqual(FREIGHTER_VM_LIMITS.instructions + 1);
  });

  it('keeps the previous memory when a run faults', () => {
    const result = run(importing('    notes.write("a", 1)\n    return 1 // 0'), contextAt(), {
      keep: true,
    });
    expect(result.ok).toBe(false);
    expect(result.memory).toEqual({ keep: true });
  });
});

describe('the freighter module tables', () => {
  it('runs under the same limits as a probe', () => {
    expect(FREIGHTER_VM_LIMITS).toEqual(PROBE_VM_LIMITS);
  });

  it('calls every exported member of every freighter module without a name error', () => {
    const calls: Readonly<Record<string, string>> = {
      'pybot.v1.freighter.route':
        'route.here() + str(len(route.lanes())) + str(route.seconds_to("barnard"))',
      'pybot.v1.freighter.trade':
        'str(trade.cargo().qty) + str(trade.quote("IRON").bid) + str(trade.held("IRON")) + str(trade.free_space())',
    };
    for (const body of Object.values(calls)) {
      const result = run(importing(`    log.info(${body})\n    return None`));
      expect(result.fault, body).toBeNull();
    }
    for (const module of ['route', 'trade', 'log', 'notes']) {
      expect(FLUENT_MODULE_MEMBERS[`pybot.v1.freighter.${module}`]?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('shares first_action with the ship flight and probe recon modules', () => {
    const source = [
      'from pybot.v1.freighter import route, trade',
      '',
      'def sell_step():',
      '    return trade.sell_all("IRON")',
      '',
      'def depart_step():',
      '    return route.depart("barnard")',
      '',
      'def main():',
      '    return route.first_action([sell_step, depart_step])',
      '',
    ].join('\n');
    const result = run(source);
    expect(result.fault).toBeNull();
    expect(result.command).toEqual({ kind: 'depart', toNodeId: 'barnard' });
  });
});
