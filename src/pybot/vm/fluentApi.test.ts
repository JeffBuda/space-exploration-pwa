import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { MINIGAME_KINDS } from '@/engine/minigames/minigame.types';
import { gameMinigameRegistry, gameReducer } from '@/game/gameReducer';
import { BLANK_CUSTOM_SCRIPT_SOURCE, RECON_PROBE_STARTER_SOURCE } from '@/lib/pybotPresets';
import { checkPyBotScript, runPyBotTrial } from '@/lib/pybotRuntime';
import { assertAccepted, assertOnlyDiagnostic } from '../../../tests/pybot/support/checkAssert';
import { plain } from '../../../tests/pybot/support/plain';
import { checkSource } from '../check/check';
import { ENUM_MODULE_MEMBERS, enumMemberValue } from '../check/enums';
import { FLUENT_MODULE_MEMBERS } from '../check/fluentNames';
import { isRegistryCallable } from '../host/intents';
import { runProbeScript, type ProbeHostContext } from '../host/probeHost';
import { runAndPlan } from '../host/runAndPlan';
import { DEFAULT_RECON_PROBE_SOURCE } from '../reference/defaultProbeScript';
import { verbNames } from '../verbs/table';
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

describe('pybot.v1.notes persistent memory API', () => {
  it('supports read, write, delete, write_if_max (with non-numeric overwrite), and increment', () => {
    const source = [
      'from pybot.v1 import notes',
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
        'from pybot.v1 import notes\ndef main():\n    return notes.write_if_max("k", True)\n',
        'TypeError',
      ],
      [
        'from pybot.v1 import notes\ndef main():\n    return notes.write_if_max("k", "5")\n',
        'TypeError',
      ],
      [
        'import math\nfrom pybot.v1 import notes\ndef main():\n    return notes.write_if_max("k", math.inf)\n',
        'MemoryTypeError',
      ],
      [
        'from pybot.v1 import notes\ndef main():\n    return notes.increment("k", True)\n',
        'TypeError',
      ],
      [
        'from pybot.v1 import notes\ndef main():\n    notes.write("k", "text")\n    return notes.increment("k")\n',
        'TypeError',
      ],
      ['from pybot.v1 import notes\ndef main():\n    return notes.read(123)\n', 'TypeError'],
      ['from pybot.v1 import notes\ndef main():\n    return notes.read("k", bad=1)\n', 'TypeError'],
      [
        'from pybot.v1 import notes\ndef main():\n    return notes.read("k", 1, key="k")\n',
        'TypeError',
      ],
      ['from pybot.v1 import notes\ndef main():\n    return notes.read("k", 1, 2)\n', 'TypeError'],
      ['from pybot.v1 import notes\ndef main():\n    return notes.read()\n', 'TypeError'],
      [
        'from pybot.v1 import notes\ndef main():\n    return notes.read("k", key="k", default=2)\n',
        'TypeError',
      ],
      ['from pybot.v1 import notes\ndef main():\n    return notes.write("k")\n', 'TypeError'],
      ['from pybot.v1 import notes\ndef main():\n    return notes.write(123, 1)\n', 'TypeError'],
      ['from pybot.v1 import notes\ndef main():\n    return notes.delete()\n', 'TypeError'],
      ['from pybot.v1 import notes\ndef main():\n    return notes.delete(123)\n', 'TypeError'],
      [
        'from pybot.v1 import notes\ndef main():\n    return notes.write_if_max("k")\n',
        'TypeError',
      ],
      [
        'from pybot.v1 import notes\ndef main():\n    return notes.write_if_max(123, 1)\n',
        'TypeError',
      ],
      ['from pybot.v1 import notes\ndef main():\n    return notes.increment()\n', 'TypeError'],
      ['from pybot.v1 import notes\ndef main():\n    return notes.increment(123)\n', 'TypeError'],
      [
        'from pybot.v1 import notes\ndef main():\n    notes.write("k", 9007199254740991)\n    return notes.increment("k", 1)\n',
        'OverflowError',
      ],
      [
        'from pybot.v1 import notes\ndef main():\n    notes.write("k", 1e308)\n    return notes.increment("k", 1e308)\n',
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

describe('pybot.v1 string-valued enums (Element, Phase, Safety, ProbeTier)', () => {
  it('resolves Element symbols & names, Phase, Safety, and ProbeTier to plain strings at runtime', () => {
    const source = [
      'from pybot.v1 import Element, Phase, ProbeTier, Safety',
      'from pybot.v1.enums import Element as E, Phase as P',
      'def main():',
      '    return [Element.Fe, Element.IRON, E.H, E.OGANESSON, Phase.STAR_SYSTEM_HUB, P.MINIGAME, Safety.SAFE, Safety.UNSAFE, ProbeTier.RECON_MK1]',
    ].join('\n');
    const report = runNotesScript(source);
    expect(report.outcome.status).toBe('returned');
    if (report.outcome.status === 'returned') {
      expect(plain(report.outcome.value)).toEqual([
        'Fe',
        'Fe',
        'H',
        'Og',
        'STAR_SYSTEM_HUB',
        'MINIGAME',
        'Safe',
        'Unsafe',
        'recon_mk1',
      ]);
    }
  });

  it('rejects enum typos statically at Check time', () => {
    expect(
      assertOnlyDiagnostic(
        'from pybot.v1 import Element\ndef main():\n    x = Element.Ironn\n    return None\n'
      ).code
    ).toBe('import.member');

    expect(
      assertOnlyDiagnostic(
        'from pybot.v1 import Phase\ndef main():\n    x = Phase.STAR_SYSTM_HUB\n    return None\n'
      ).code
    ).toBe('import.member');

    expect(
      assertOnlyDiagnostic(
        'from pybot.v1 import Safety\ndef main():\n    x = Safety.MAYBE\n    return None\n'
      ).code
    ).toBe('import.member');
  });
});

describe('pybot.v1 enums cover the well-known strings of the API (Verb, Direction, BodyKind, ...)', () => {
  it('resolves each enum member to the engine string it names', () => {
    const source = [
      'from pybot.v1 import BodyKind, Direction, RetireReason, Verb',
      'from pybot.v1.enums import ProbeStatus as S',
      'def main():',
      '    return [Verb.SCAN_SYSTEM, Verb.SKIP_TIME, Direction.NW, BodyKind.MOON, RetireReason.OUT_OF_RANGE, S.TRAVELING]',
    ].join('\n');
    const report = runNotesScript(source);
    expect(report.outcome.status).toBe('returned');
    if (report.outcome.status === 'returned') {
      expect(plain(report.outcome.value)).toEqual([
        'scan_system',
        'skip_time',
        'NW',
        'moon',
        'out_of_range',
        'traveling',
      ]);
    }
  });

  it('has one Verb member for every player verb in the verb table', () => {
    for (const name of verbNames()) {
      expect(enumMemberValue('pybot.v1.Verb', name.toUpperCase())).toBe(name);
    }
    expect(ENUM_MODULE_MEMBERS['pybot.v1.Verb']).toHaveLength(verbNames().length);
  });

  it('has one MinigameKind member for every registered minigame kind', () => {
    for (const kind of MINIGAME_KINDS) {
      expect(enumMemberValue('pybot.v1.MinigameKind', kind)).toBe(kind);
    }
    expect(ENUM_MODULE_MEMBERS['pybot.v1.MinigameKind']).toEqual([...MINIGAME_KINDS]);
  });

  it('reads a MinigameKind member as the kind string the game reports', () => {
    const source = [
      'from pybot.v1 import MinigameKind',
      'def main():',
      '    return MinigameKind.SIGNAL_JAMMER',
    ].join('\n');
    const report = runNotesScript(source);
    expect(report.outcome.status).toBe('returned');
    if (report.outcome.status === 'returned') {
      expect(plain(report.outcome.value)).toBe('SIGNAL_JAMMER');
    }
  });

  it('rejects a misspelt Verb or Direction member at Check time', () => {
    expect(
      assertOnlyDiagnostic(
        'from pybot.v1 import Verb\ndef main():\n    x = Verb.SCAN_SYSTM\n    return None\n'
      ).code
    ).toBe('import.member');
    expect(
      assertOnlyDiagnostic(
        'from pybot.v1 import Direction\ndef main():\n    x = Direction.NORTH\n    return None\n'
      ).code
    ).toBe('import.member');
  });

  it('keeps ship-only enums out of probe scripts and probe-only enums out of ship scripts', () => {
    const probeVerb = checkSource('from pybot.v1 import Verb\ndef main():\n    return None\n', {
      target: 'probe',
    });
    expect(probeVerb.ok).toBe(false);
    if (!probeVerb.ok) {
      expect(probeVerb.diagnostics[0]?.code).toBe('import.wrong_target');
    }

    const shipProbeStatus = checkSource(
      'from pybot.v1.enums import ProbeStatus\ndef main():\n    return None\n',
      { target: 'ship' }
    );
    expect(shipProbeStatus.ok).toBe(false);
    if (!shipProbeStatus.ok) {
      expect(shipProbeStatus.diagnostics[0]?.code).toBe('import.wrong_target');
    }

    expect(
      checkSource('from pybot.v1 import Direction, BodyKind\ndef main():\n    return None\n', {
        target: 'probe',
      }).ok
    ).toBe(true);
  });

  it('reports is_legal_action as needing the game host when a run has none', () => {
    const report = runNotesScript(
      'from pybot.v1 import is_legal_action, warp\ndef main():\n    return is_legal_action(warp())\n'
    );
    expect(report.outcome.status).toBe('raised');
    if (report.outcome.status === 'raised') {
      expect(report.outcome.error.kind).toBe('NotYetSupported');
    }
  });

  it('keeps is_legal_action a ship name: a probe script cannot import it', () => {
    const outcome = checkSource(
      'from pybot.v1 import is_legal_action\ndef main():\n    return None\n',
      { target: 'probe' }
    );
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.diagnostics[0]?.code).toBe('import.wrong_target');
    }
  });
});

describe('compile-time script target capability checking (ship vs probe)', () => {
  it('accepts matching target imports and shared notes/enums/debug/math modules', () => {
    const shipOk = checkSource(
      'import math\nfrom pybot.v1 import Element, Phase, cargo, exchange, flight, notes\ndef main():\n    return flight.handle_interrupts()\n',
      { target: 'ship' }
    );
    expect(shipOk.ok).toBe(true);

    const probeOk = checkSource(
      'from pybot.v1 import Element, Phase\nfrom pybot.v1.probe import log, notes, recon\ndef main():\n    return recon.scan_system_and_bodies()\n',
      { target: 'probe' }
    );
    expect(probeOk.ok).toBe(true);

    expect(checkSource(DEFAULT_RECON_PROBE_SOURCE, { target: 'probe' }).ok).toBe(true);
    expect(checkSource(RECON_PROBE_STARTER_SOURCE, { target: 'probe' }).ok).toBe(true);
    expect(checkSource(BLANK_CUSTOM_SCRIPT_SOURCE, { target: 'ship' }).ok).toBe(true);
  });

  it('rejects probe capabilities in ship scripts and ship capabilities in probe scripts at Check time', () => {
    const shipImportingProbe = checkSource(
      'from pybot.v1.probe import recon\ndef main():\n    return recon.advance()\n',
      { target: 'ship' }
    );
    expect(shipImportingProbe.ok).toBe(false);
    if (!shipImportingProbe.ok) {
      expect(shipImportingProbe.diagnostics[0]?.code).toBe('import.wrong_target');
      expect(shipImportingProbe.diagnostics[0]?.message).toContain('Recon Probe');
    }

    const probeImportingShip = checkSource(
      'from pybot.v1 import cargo\ndef main():\n    return cargo.sell_all("Fe")\n',
      { target: 'probe' }
    );
    expect(probeImportingShip.ok).toBe(false);
    if (!probeImportingShip.ok) {
      expect(probeImportingShip.diagnostics[0]?.code).toBe('import.wrong_target');
      expect(probeImportingShip.diagnostics[0]?.message).toContain('Ship AutoPylot');
    }

    const probeImportingRawVerb = checkSource(
      'from pybot.v1 import dock\ndef main():\n    return dock()\n',
      { target: 'probe' }
    );
    expect(probeImportingRawVerb.ok).toBe(false);
    if (!probeImportingRawVerb.ok) {
      expect(probeImportingRawVerb.diagnostics[0]?.code).toBe('import.wrong_target');
    }

    const shipImportingRawProbe = checkSource(
      'from pybot.v1.probe.recon import status\ndef main():\n    return status()\n',
      { target: 'ship' }
    );
    expect(shipImportingRawProbe.ok).toBe(false);
    if (!shipImportingRawProbe.ok) {
      expect(shipImportingRawProbe.diagnostics[0]?.code).toBe('import.wrong_target');
    }
  });

  it('catches unknown v1 submodule attributes statically at Check time', () => {
    const diag = assertOnlyDiagnostic(
      'from pybot.v1 import cargo\ndef main():\n    return cargo.teleport()\n'
    );
    expect(diag.code).toBe('import.member');
  });

  it('caches target-aware checkPyBotScript results separately per target', () => {
    const probeSrc = 'from pybot.v1.probe import recon\ndef main():\n    return recon.advance()\n';
    expect(checkPyBotScript(probeSrc, () => 0, 'probe').ok).toBe(true);
    expect(checkPyBotScript(probeSrc, () => 0, 'ship').ok).toBe(false);
  });
});

describe('pybot.v1 ship helpers & convenience predicates end-to-end with live GameState', () => {
  it('runs the Careful Trader v1 script, tracks best bid in notes, and sells cargo in open market', () => {
    const base = createInitialGameState('fluent-trader-seed');
    const inMarket = {
      ...base,
      gamePhase: 'SPACEPORT_MARKET',
      cargo: { ...base.cargo, Fe: 5 },
    } satisfies typeof base;
    const traderSource = [
      'from pybot.v1 import Element, cargo, exchange, flight, notes, ship',
      'def trade_best():',
      '    if not ship.in_market():',
      '        return None',
      '    top = exchange.highest_bid()',
      '    if top is not None and notes.write_if_max("best_bid", top.bid):',
      '        notes.write("best_symbol", top.symbol)',
      '    return cargo.sell_all(Element.Fe)',
      'def main():',
      '    return flight.first_action([flight.handle_interrupts, trade_best])',
    ].join('\n');
    const trial = runPyBotTrial(inMarket, traderSource);
    expect(trial.ok).toBe(true);
    expect(trial.commandText).toBe('sell("Fe", 5)');
    expect(trial.instructionsUsed).toBeLessThan(1500);
    expect(trial.memoryKeys).toContain('best_bid');
    expect(trial.memoryKeys).toContain('best_symbol');
  });

  it('evaluates every ship convenience state-checking predicate accurately across phases', () => {
    const base = createInitialGameState('ship-predicates-seed');
    const atPortHub = {
      ...base,
      gamePhase: 'STAR_SYSTEM_HUB',
      cargo: { ...base.cargo, Fe: 3 },
      activeRoute: ['alpha'],
    } satisfies typeof base;
    const script = [
      'from pybot.v1 import Element, cargo, exchange, flight, notes, ship',
      'def main():',
      '    notes.write("in_hub", ship.in_star_system_hub())',
      '    notes.write("docked", ship.is_docked())',
      '    notes.write("welcome", ship.in_spaceport_welcome())',
      '    notes.write("market", ship.in_market())',
      '    notes.write("sp_market", ship.in_spaceport_market())',
      '    notes.write("job_board", ship.in_job_board())',
      '    notes.write("sp_job_board", ship.in_spaceport_job_board())',
      '    notes.write("bank", ship.in_bank())',
      '    notes.write("sp_bank", ship.in_spaceport_bank())',
      '    notes.write("transit", ship.in_transit())',
      '    notes.write("pirate", ship.in_pirate_loss())',
      '    notes.write("orbiting", ship.is_orbiting())',
      '    notes.write("minigame", ship.in_minigame())',
      '    notes.write("mining", ship.is_mining())',
      '    notes.write("has_route", ship.has_route())',
      '    notes.write("has_cargo", ship.has_cargo())',
      '    notes.write("fe", ship.cargo_amount(Element.Fe))',
      '    notes.write("au", ship.cargo_amount(Element.GOLD))',
      '    notes.write("free", cargo.free_space())',
      '    notes.write("market_open", exchange.is_open())',
      '    notes.write("quote_none", exchange.quote(Element.Fe) is None)',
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
    expect(mem).toMatchObject({
      in_hub: true,
      docked: false,
      welcome: false,
      market: false,
      sp_market: false,
      job_board: false,
      sp_job_board: false,
      bank: false,
      sp_bank: false,
      transit: false,
      pirate: false,
      orbiting: false,
      minigame: false,
      mining: false,
      has_route: true,
      has_cargo: true,
      fe: 3,
      au: 0,
      market_open: false,
      quote_none: true,
      afford_here: true,
      ff: true,
    });
    expect(report.usage.instructions).toBeLessThan(1000);
  });

  it('raises TypeError for invalid ship method arguments and NotYetSupported when holding a ship method', () => {
    const base = createInitialGameState('ship-method-errors');
    const badArg = runPyBotTrial(
      base,
      'from pybot.v1 import ship\ndef main():\n    x = ship.cargo_amount(123)\n    return None\n'
    );
    expect(badArg.ok).toBe(false);
    expect(badArg.fault?.kind).toBe('TypeError');

    const badArity = runPyBotTrial(
      base,
      'from pybot.v1 import ship\ndef main():\n    x = ship.in_star_system_hub(1)\n    return None\n'
    );
    expect(badArity.ok).toBe(false);
    expect(badArity.fault?.kind).toBe('TypeError');

    const heldMethod = runPyBotTrial(
      base,
      'from pybot.v1 import ship\ndef main():\n    fn = ship.in_star_system_hub\n    return None\n'
    );
    expect(heldMethod.ok).toBe(false);
    expect(heldMethod.fault?.kind).toBe('NotYetSupported');
  });

  it('supports undock_if_docked, flight.survey, cargo.mine, and exchange.trade', () => {
    const base = createInitialGameState('fluent-actions-seed');
    const concourse = { ...base, gamePhase: 'SPACEPORT_WELCOME' } satisfies typeof base;
    const undockTrial = runPyBotTrial(
      concourse,
      'from pybot.v1 import flight\ndef main():\n    return flight.undock_if_docked()\n',
      gameReducer
    );
    expect(undockTrial.ok).toBe(true);
    expect(undockTrial.commandText).toBe('undock()');

    const tradeTrial = runPyBotTrial(
      concourse,
      'from pybot.v1 import Element, exchange\ndef main():\n    return exchange.trade(Element.Fe)\n',
      gameReducer
    );
    expect(tradeTrial.ok).toBe(true);
    expect(tradeTrial.commandText).toBe('enter_market()');

    const hub = { ...base, gamePhase: 'STAR_SYSTEM_HUB' } satisfies typeof base;
    const mineTrial = runPyBotTrial(
      hub,
      'from pybot.v1 import Element, cargo\ndef main():\n    return cargo.mine(Element.Fe, 4)\n',
      gameReducer
    );
    expect(mineTrial.ok).toBe(true);
    expect(mineTrial.commandText).toBeTruthy();

    const surveyTrial = runPyBotTrial(
      hub,
      'from pybot.v1 import flight\ndef main():\n    return flight.survey()\n',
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
        'from pybot.v1 import Element, cargo, exchange, notes',
        'def main():',
        '    notes.write("none_counter", None)',
        '    notes.write("bumped", notes.increment("none_counter"))',
        '    q = exchange.quote(Element.Fe)',
        '    notes.write("has_quote", q is not None)',
        '    return cargo.sell_all(Element.Fe)',
      ].join('\n'),
      gameReducer
    );
    expect(quoteAndSellTrial.ok).toBe(true);
    expect(quoteAndSellTrial.commandText).toBe('sell("Fe", 5)');
  });
});

describe('pybot.v1.probe end-to-end execution with runProbeScript', () => {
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
        'from pybot.v1.probe import log, notes, recon',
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

  it('rejects ship v1 imports in runProbeScript before execution', () => {
    const res = runProbeScript(
      makeProbeContext(),
      'from pybot.v1 import cargo\ndef main():\n    return cargo.sell_all("Fe")\n',
      { memory: {}, rng: seededRandom(1) }
    );
    expect(res.ok).toBe(false);
    expect(res.fault?.message).toContain('Ship AutoPylot');
  });
});

describe('pybot-stubs/pybot/v1 mirrors every live v1 export', () => {
  const leafModules: readonly (readonly [string, string])[] = [
    ['pybot.v1.notes', 'pybot-stubs/pybot/v1/notes.py'],
    ['pybot.v1.cargo', 'pybot-stubs/pybot/v1/cargo.py'],
    ['pybot.v1.exchange', 'pybot-stubs/pybot/v1/exchange.py'],
    ['pybot.v1.flight', 'pybot-stubs/pybot/v1/flight.py'],
    ['pybot.v1.probe.log', 'pybot-stubs/pybot/v1/probe/log.py'],
    ['pybot.v1.probe.recon', 'pybot-stubs/pybot/v1/probe/recon.py'],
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
