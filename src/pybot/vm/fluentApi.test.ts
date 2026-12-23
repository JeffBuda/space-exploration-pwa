import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { gameMinigameRegistry, gameReducer } from '@/game/gameReducer';
import { BLANK_CUSTOM_SCRIPT_SOURCE, RECON_PROBE_STARTER_SOURCE } from '@/lib/pybotPresets';
import { checkPyBotScript, runPyBotTrial } from '@/lib/pybotRuntime';
import { assertAccepted, assertOnlyDiagnostic } from '../../../tests/pybot/support/checkAssert';
import { plain } from '../../../tests/pybot/support/plain';
import { checkSource } from '../check/check';
import { FLUENT_MODULE_MEMBERS } from '../check/fluentNames';
import { isRegistryCallable } from '../host/intents';
import { runProbeScript, type ProbeHostContext } from '../host/probeHost';
import { runAndPlan } from '../host/runAndPlan';
import { DEFAULT_RECON_PROBE_SOURCE } from '../reference/defaultProbeScript';
import {
  jsonToValue,
  knownMapOf,
  observeWithRegistry,
  valueToJson,
  type JsonObject,
} from '../runner';
import { emptyMemory } from './memory';
import { seededRandom } from './random/mersenne';
import { runWithConsole } from './run';

function runNotesScript(source: string, initialMemory: JsonObject = {}) {
  const program = assertAccepted(source);
  return runWithConsole(program, seededRandom(1), jsonToValue(initialMemory));
}

function makeProbeContext(overrides: Partial<ProbeHostContext> = {}): ProbeHostContext {
  return {
    probeId: 'probe-1',
    tierId: 'recon_mk1',
    status: 'active',
    direction: 'E',
    resolvedDirection: 'E',
    currentNodeId: 'sol',
    currentSystemScanned: false,
    remainingRangeLY: 30,
    maxRangeLY: 40,
    turnIndex: 1,
    visitedNodeIds: ['sol'],
    currentSystemBodies: [
      {
        id: 'body-1',
        name: 'Sol I',
        kind: 'planet',
        scanned: false,
        elements: [],
        elementsCataloged: false,
        safety: null,
      },
    ],
    outgoingEdges: [
      { edgeId: 'e-1', toNodeId: 'alpha', bearing: 'E', distanceLY: 8, revealed: true },
    ],
    ...overrides,
  };
}

describe('pybot.fluent.v1.notes persistent memory API', () => {
  it('supports read, write, delete, write_if_max (with non-numeric overwrite), and increment', () => {
    const source = [
      'from pybot.fluent.v1 import notes',
      'def main():',
      '    missing = notes.read("absent", "fallback")',
      '    kw_default = notes.read("absent", default=7)',
      '    notes.write("explicit_none", None)',
      '    kept_none = notes.read("explicit_none", "fallback")',
      '    notes.write("best_bid", "not_a_number")',
      '    overwrote_str = notes.write_if_max("best_bid", 15)',
      '    rejected_lower = notes.write_if_max("best_bid", 10)',
      '    accepted_higher = notes.write_if_max("best_bid", 25.5)',
      '    notes.write("flag", True)',
      '    overwrote_bool = notes.write_if_max("flag", 0)',
      '    h1 = notes.increment("hops")',
      '    h2 = notes.increment("hops", 2)',
      '    h3 = notes.increment("hops", amount=0.5)',
      '    del_hit = notes.delete("explicit_none")',
      '    del_miss = notes.delete("explicit_none")',
      '    return [missing, kw_default, kept_none, overwrote_str, rejected_lower, accepted_higher, overwrote_bool, h1, h2, h3, del_hit, del_miss]',
    ].join('\n');
    const report = runNotesScript(source);
    expect(report.outcome.status).toBe('returned');
    if (report.outcome.status === 'returned') {
      expect(plain(report.outcome.value)).toEqual([
        'fallback',
        7,
        null,
        true,
        false,
        true,
        true,
        1,
        3,
        { float: 3.5 },
        true,
        false,
      ]);
    }
    expect(valueToJson(report.memory)).toEqual({ best_bid: 25.5, flag: 0, hops: 3.5 });
  });

  it('rejects bool, non-numeric, non-finite, and bad arguments cleanly and rolls back on fault', () => {
    const faultCases: readonly (readonly [string, string])[] = [
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.write_if_max("k", True)\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.write_if_max("k", "5")\n',
        'TypeError',
      ],
      [
        'import math\nfrom pybot.fluent.v1 import notes\ndef main():\n    return notes.write_if_max("k", math.inf)\n',
        'MemoryTypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.increment("k", True)\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    notes.write("k", "text")\n    return notes.increment("k")\n',
        'TypeError',
      ],
      ['from pybot.fluent.v1 import notes\ndef main():\n    return notes.read(123)\n', 'TypeError'],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.read("k", bad=1)\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.read("k", 1, key="k")\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.read("k", 1, 2)\n',
        'TypeError',
      ],
      ['from pybot.fluent.v1 import notes\ndef main():\n    return notes.read()\n', 'TypeError'],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.read("k", key="k", default=2)\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.write("k")\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.write(123, 1)\n',
        'TypeError',
      ],
      ['from pybot.fluent.v1 import notes\ndef main():\n    return notes.delete()\n', 'TypeError'],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.delete(123)\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.write_if_max("k")\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.write_if_max(123, 1)\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.increment()\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    return notes.increment(123)\n',
        'TypeError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    notes.write("k", 9007199254740991)\n    return notes.increment("k", 1)\n',
        'OverflowError',
      ],
      [
        'from pybot.fluent.v1 import notes\ndef main():\n    notes.write("k", 1e308)\n    return notes.increment("k", 1e308)\n',
        'MemoryTypeError',
      ],
    ];
    for (const [src, kind] of faultCases) {
      const report = runNotesScript(src);
      expect(report.outcome.status).toBe('raised');
      if (report.outcome.status === 'raised') {
        expect(report.outcome.error.kind).toBe(kind);
      }
      expect(report.memory).toEqual(emptyMemory());
    }
  });
});

describe('compile-time script target capability checking (ship vs probe)', () => {
  it('accepts matching target imports and shared notes/debug/math modules', () => {
    const shipOk = checkSource(
      'import math\nfrom pybot.fluent.v1.ship import cargo, exchange, flight, notes\ndef main():\n    return flight.handle_minigame()\n',
      { target: 'ship' }
    );
    expect(shipOk.ok).toBe(true);

    const probeOk = checkSource(
      'from pybot.fluent.v1.probe import log, notes, recon\ndef main():\n    return recon.scan_system_and_bodies()\n',
      { target: 'probe' }
    );
    expect(probeOk.ok).toBe(true);

    expect(checkSource(DEFAULT_RECON_PROBE_SOURCE, { target: 'probe' }).ok).toBe(true);
    expect(checkSource(RECON_PROBE_STARTER_SOURCE, { target: 'probe' }).ok).toBe(true);
    expect(checkSource(BLANK_CUSTOM_SCRIPT_SOURCE, { target: 'ship' }).ok).toBe(true);
  });

  it('rejects probe capabilities in ship scripts and ship capabilities in probe scripts at Check time', () => {
    const shipImportingProbe = checkSource(
      'from pybot.fluent.v1.probe import recon\ndef main():\n    return recon.advance()\n',
      { target: 'ship' }
    );
    expect(shipImportingProbe.ok).toBe(false);
    if (!shipImportingProbe.ok) {
      expect(shipImportingProbe.diagnostics[0]?.code).toBe('import.wrong_target');
      expect(shipImportingProbe.diagnostics[0]?.message).toContain('Recon Probe');
    }

    const probeImportingShip = checkSource(
      'from pybot.fluent.v1.ship import cargo\ndef main():\n    return cargo.sell_all("Fe")\n',
      { target: 'probe' }
    );
    expect(probeImportingShip.ok).toBe(false);
    if (!probeImportingShip.ok) {
      expect(probeImportingShip.diagnostics[0]?.code).toBe('import.wrong_target');
      expect(probeImportingShip.diagnostics[0]?.message).toContain('Ship AutoPylot');
    }

    const probeImportingRawVerb = checkSource(
      'from pybot import dock\ndef main():\n    return dock()\n',
      { target: 'probe' }
    );
    expect(probeImportingRawVerb.ok).toBe(false);
    if (!probeImportingRawVerb.ok) {
      expect(probeImportingRawVerb.diagnostics[0]?.code).toBe('import.wrong_target');
    }

    const shipImportingRawProbe = checkSource(
      'import pybot.telemetry as t\ndef main():\n    return t.current_node()\n',
      { target: 'ship' }
    );
    expect(shipImportingRawProbe.ok).toBe(false);
    if (!shipImportingRawProbe.ok) {
      expect(shipImportingRawProbe.diagnostics[0]?.code).toBe('import.wrong_target');
    }
  });

  it('catches unknown fluent submodule attributes statically at Check time', () => {
    const diag = assertOnlyDiagnostic(
      'from pybot.fluent.v1.ship import cargo\ndef main():\n    return cargo.teleport()\n'
    );
    expect(diag.code).toBe('import.member');
  });

  it('caches target-aware checkPyBotScript results separately per target', () => {
    const probeSrc =
      'from pybot.fluent.v1.probe import recon\ndef main():\n    return recon.advance()\n';
    expect(checkPyBotScript(probeSrc, () => 0, 'probe').ok).toBe(true);
    expect(checkPyBotScript(probeSrc, () => 0, 'ship').ok).toBe(false);
  });
});

describe('pybot.fluent.v1.ship end-to-end execution with live GameState', () => {
  it('runs the Careful Trader fluent script, tracks best bid in notes, and sells cargo in open market', () => {
    const base = createInitialGameState('fluent-trader-seed');
    const inMarket = {
      ...base,
      gamePhase: 'SPACEPORT_MARKET',
      cargo: { ...base.cargo, Fe: 5 },
    } satisfies typeof base;
    const traderSource = [
      'from pybot.fluent.v1.ship import cargo, exchange, flight, notes',
      'def trade_best():',
      '    top = exchange.highest_bid()',
      '    if top is not None and notes.write_if_max("best_bid", top.bid):',
      '        notes.write("best_symbol", top.symbol)',
      '    target = "Fe"',
      '    return cargo.sell_all(target)',
      'def main():',
      '    return flight.first_action([flight.handle_minigame, trade_best])',
    ].join('\n');
    const trial = runPyBotTrial(inMarket, traderSource);
    expect(trial.ok).toBe(true);
    expect(trial.commandText).toBe('sell("Fe", 5)');
    expect(trial.instructionsUsed).toBeLessThan(1500);
    expect(trial.memoryKeys).toContain('best_bid');
    expect(trial.memoryKeys).toContain('best_symbol');
  });

  it('covers ship.cargo, ship.exchange, ship.flight helpers and mixing with raw pybot.state', () => {
    const base = createInitialGameState('fluent-ship-helpers-seed');
    const atPortHub = {
      ...base,
      gamePhase: 'STAR_SYSTEM_HUB',
      cargo: { ...base.cargo, Fe: 3 },
    } satisfies typeof base;
    const script = [
      'from pybot.fluent.v1.ship import cargo, exchange, flight, notes',
      'from pybot.state import ship',
      'def main():',
      '    notes.write("held", cargo.amount("Fe"))',
      '    notes.write("free", cargo.free_space())',
      '    notes.write("market_open", exchange.is_open())',
      '    notes.write("quote_none", exchange.quote("Fe") is None)',
      '    notes.write("port", flight.nearest_port())',
      '    notes.write("afford_here", flight.can_afford_trip(ship.location))',
      '    notes.write("ff", flight.fast_forward() is None)',
      '    return flight.first_action([flight.handle_interrupts, flight.undock_if_docked, flight.dock_if_possible])',
    ].join('\n');
    const checked = checkSource(script, { target: 'ship' });
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    const { report } = runAndPlan(
      checked.program,
      {
        observation: observeWithRegistry(atPortHub, gameMinigameRegistry),
        runner: { offlineSeconds: 0, runCount: 1 },
        map: knownMapOf(atPortHub),
        changesGame: (planned) => planned.length > 0,
        callable: isRegistryCallable,
      },
      emptyMemory(),
      seededRandom(1)
    );
    expect(report.outcome.status).toBe('returned');
    const mem = valueToJson(report.memory);
    expect(mem.held).toBe(3);
    expect(mem.market_open).toBe(false);
    expect(mem.quote_none).toBe(true);
    expect(mem.afford_here).toBe(true);
    expect(mem.ff).toBe(true);
    expect(report.usage.instructions).toBeLessThan(1000);
  });

  it('supports undock_if_docked, survey_system, travel_to, mine_until, and exchange.trade', () => {
    const base = createInitialGameState('fluent-actions-seed');
    const concourse = { ...base, gamePhase: 'SPACEPORT_WELCOME' } satisfies typeof base;
    const undockTrial = runPyBotTrial(
      concourse,
      'from pybot.fluent.v1.ship import flight\ndef main():\n    return flight.undock_if_docked()\n',
      gameReducer
    );
    expect(undockTrial.ok).toBe(true);
    expect(undockTrial.commandText).toBe('undock()');

    const tradeTrial = runPyBotTrial(
      concourse,
      'from pybot.fluent.v1.ship import exchange\ndef main():\n    return exchange.trade("Fe")\n',
      gameReducer
    );
    expect(tradeTrial.ok).toBe(true);
    expect(tradeTrial.commandText).toBe('enter_market()');

    const hub = { ...base, gamePhase: 'STAR_SYSTEM_HUB' } satisfies typeof base;
    const mineTrial = runPyBotTrial(
      hub,
      'from pybot.fluent.v1.ship import cargo\ndef main():\n    return cargo.mine_until("Fe", 4)\n',
      gameReducer
    );
    expect(mineTrial.ok).toBe(true);
    expect(mineTrial.commandText).toBeTruthy();

    const surveyTrial = runPyBotTrial(
      hub,
      'from pybot.fluent.v1.ship import flight\ndef main():\n    return flight.survey_system()\n',
      gameReducer
    );
    expect(surveyTrial.ok).toBe(true);

    const openMarket = {
      ...base,
      gamePhase: 'SPACEPORT_MARKET',
      cargo: { ...base.cargo, Fe: 5 },
    } satisfies typeof base;
    const quoteAndSellTrial = runPyBotTrial(
      openMarket,
      [
        'from pybot.fluent.v1.ship import cargo, exchange, notes',
        'def main():',
        '    notes.write("none_counter", None)',
        '    notes.write("bumped", notes.increment("none_counter"))',
        '    q = exchange.quote("Fe")',
        '    notes.write("has_quote", q is not None)',
        '    return cargo.sell_all("Fe")',
      ].join('\n'),
      gameReducer
    );
    expect(quoteAndSellTrial.ok).toBe(true);
    expect(quoteAndSellTrial.commandText).toBe('sell("Fe", 5)');
  });
});

describe('pybot.fluent.v1.probe end-to-end execution with runProbeScript', () => {
  it('runs DEFAULT_RECON_PROBE_SOURCE across scan_system -> scan_body -> catalog -> advance within budget', () => {
    const step1 = runProbeScript(
      makeProbeContext({ currentSystemScanned: false }),
      DEFAULT_RECON_PROBE_SOURCE,
      {
        memory: {},
        rng: seededRandom(1),
      }
    );
    expect(step1.ok).toBe(true);
    expect(step1.command).toEqual({ kind: 'scan_system' });
    expect(step1.usage.instructions).toBeLessThan(500);
    expect(step1.logs.some((line) => line.level === 'info')).toBe(true);

    const step2 = runProbeScript(
      makeProbeContext({ currentSystemScanned: true }),
      DEFAULT_RECON_PROBE_SOURCE,
      { memory: step1.memory, rng: step1.rng }
    );
    expect(step2.ok).toBe(true);
    expect(step2.command).toEqual({ kind: 'scan_body', bodyId: 'body-1' });

    const step3 = runProbeScript(
      makeProbeContext({
        currentSystemScanned: true,
        currentSystemBodies: [
          {
            id: 'body-1',
            name: 'Sol I',
            kind: 'planet',
            scanned: true,
            elements: ['Fe'],
            elementsCataloged: false,
            safety: 'Safe',
          },
        ],
      }),
      DEFAULT_RECON_PROBE_SOURCE,
      { memory: step2.memory, rng: step2.rng }
    );
    expect(step3.ok).toBe(true);
    expect(step3.command).toEqual({ kind: 'catalog_elements' });

    const step4 = runProbeScript(
      makeProbeContext({
        currentSystemScanned: true,
        currentSystemBodies: [
          {
            id: 'body-1',
            name: 'Sol I',
            kind: 'planet',
            scanned: true,
            elements: ['Fe'],
            elementsCataloged: true,
            safety: 'Safe',
          },
        ],
      }),
      DEFAULT_RECON_PROBE_SOURCE,
      { memory: step3.memory, rng: step3.rng }
    );
    expect(step4.ok).toBe(true);
    expect(step4.command).toEqual({ kind: 'next_hop_toward', bearing: 'E' });
    expect(step4.memory.hops).toBe(1);
    expect(step4.usage.instructions).toBeLessThan(500);

    const step5 = runProbeScript(
      makeProbeContext({
        currentSystemScanned: true,
        remainingRangeLY: 0,
        currentSystemBodies: [],
        outgoingEdges: [],
      }),
      DEFAULT_RECON_PROBE_SOURCE,
      { memory: step4.memory, rng: step4.rng }
    );
    expect(step5.ok).toBe(true);
    expect(step5.command).toBeNull();
    expect(step5.logs.some((line) => line.level === 'warn')).toBe(true);

    const statusRun = runProbeScript(
      makeProbeContext({ currentSystemScanned: true }),
      [
        'from pybot.fluent.v1.probe import log, notes, recon',
        'def main():',
        '    st = recon.status()',
        '    notes.write("node", st.current_node)',
        '    notes.write("range", st.remaining_range)',
        '    log.error("probe alert")',
        '    return None',
      ].join('\n'),
      { memory: {}, rng: seededRandom(1) }
    );
    expect(statusRun.ok).toBe(true);
    expect(statusRun.memory).toEqual({ node: 'sol', range: 30 });
    expect(statusRun.logs.some((line) => line.level === 'error')).toBe(true);
  });

  it('rejects ship fluent imports in runProbeScript before execution', () => {
    const res = runProbeScript(
      makeProbeContext(),
      'from pybot.fluent.v1.ship import cargo\ndef main():\n    return cargo.sell_all("Fe")\n',
      { memory: {}, rng: seededRandom(1) }
    );
    expect(res.ok).toBe(false);
    expect(res.fault?.message).toContain('Ship AutoPylot');
  });
});

describe('pybot-stubs/pybot/fluent/v1 mirrors every live fluent export', () => {
  const leafModules: readonly (readonly [string, string])[] = [
    ['pybot.fluent.v1.notes', 'pybot-stubs/pybot/fluent/v1/notes.py'],
    ['pybot.fluent.v1.ship.cargo', 'pybot-stubs/pybot/fluent/v1/ship/cargo.py'],
    ['pybot.fluent.v1.ship.exchange', 'pybot-stubs/pybot/fluent/v1/ship/exchange.py'],
    ['pybot.fluent.v1.ship.flight', 'pybot-stubs/pybot/fluent/v1/ship/flight.py'],
    ['pybot.fluent.v1.probe.log', 'pybot-stubs/pybot/fluent/v1/probe/log.py'],
    ['pybot.fluent.v1.probe.recon', 'pybot-stubs/pybot/fluent/v1/probe/recon.py'],
  ];

  it.each(leafModules)('%s stub declares every exported member in %s', (modName, relPath) => {
    const content = readFileSync(join(process.cwd(), relPath), 'utf8');
    const members = FLUENT_MODULE_MEMBERS[modName] ?? [];
    expect(members.length).toBeGreaterThan(0);
    for (const member of members) {
      expect(content).toContain(`def ${member}(`);
    }
  });
});
