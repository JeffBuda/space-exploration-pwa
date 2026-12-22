import { describe, it, expect } from 'vitest';
import {
  createLogNames,
  formatContractExpiredEntries,
  formatLogEntry,
  formatLogTimestamp,
  type LogNames,
  type RawLogEntry,
} from './logFormat';

const NAMES: LogNames = {
  system: (id) => ({ sol: 'Sol', kep: 'Kepler', arc: 'Arcturus' })[id] ?? id,
  body: (id) => ({ 'kep:b1': 'Kepler b', 'sol:p0': 'Earth' })[id] ?? id,
  lane: (id) =>
    id
      .split('--')
      .map((part) => NAMES.system(part))
      .join('–'),
};

const entry = (overrides: Partial<RawLogEntry> = {}): RawLogEntry => ({
  timestampMs: 1_000,
  fromPhase: 'STAR_SYSTEM_HUB',
  toPhase: 'STAR_SYSTEM_HUB',
  action: { type: 'SAVE_ROUTE_SLOT', payload: {} },
  context: { locationId: 'kep', selectedBodyId: 'kep:b1', hopFromId: null, hopToId: null },
  ...overrides,
});

const msg = (overrides: Partial<RawLogEntry> = {}) => formatLogEntry(entry(overrides), NAMES);

describe('formatLogEntry framing', () => {
  it('carries the timestamp, a pretty phase change, the message and its type', () => {
    const row = msg({
      timestampMs: 42,
      fromPhase: 'STAR_SYSTEM_HUB',
      toPhase: 'ORBITING_BODY',
      action: { type: 'SELECT_BODY', payload: { bodyId: 'kep:b1' } },
    });
    expect(row).toEqual({
      timestamp: 42,
      phase: 'Star System → Orbit',
      message: 'Entered orbit of Kepler b',
      category: 'exploration',
    });
  });

  it('shows just the phase when the action did not change it', () => {
    expect(msg()?.phase).toBe('Star System');
  });

  it('never shows raw phase ids, even for an unknown phase', () => {
    expect(msg({ fromPhase: 'SOME_NEW_PHASE', toPhase: 'STAR_SYSTEM_HUB' })?.phase).toBe(
      'Some New Phase → Star System'
    );
  });

  it('falls back to plain ids when no names are given', () => {
    const row = formatLogEntry(
      entry({ action: { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: 'kep' } } })
    );
    expect(row?.message).toBe('Charted the lane to kep');
  });

  it('labels an entry with no action as a system Transition', () => {
    expect(msg({ action: undefined })).toMatchObject({ message: 'Transition', category: 'system' });
  });

  it('humanizes unmapped actions instead of showing the raw type', () => {
    expect(msg({ action: { type: 'SAVE_ROUTE_SLOT' } })).toMatchObject({
      message: 'Save route slot',
      category: 'system',
    });
  });

  it('drops steady-state noise (taps, toggles, route edits) that changed nothing notable', () => {
    for (const type of [
      'TICK',
      'TIME_SKIP_CLICK',
      'TOGGLE_SYSTEM_MENU',
      'PLOT_ROUTE_NODE',
      'DISMISS_EXPIRED_CONTRACT_NOTICE',
    ]) {
      expect(msg({ action: { type, payload: {} }, stateDiff: {} }), type).toBeNull();
    }
  });
});

describe('action messages', () => {
  it('trades name the element, quantity, credits and port', () => {
    const buy = msg({
      action: {
        type: 'EXECUTE_TRADE',
        payload: { direction: 'BUY', symbol: 'Fe', quantity: 5, price: 10.5 },
      },
    });
    expect(buy).toMatchObject({
      message: 'Bought 5 Iron (Fe) for 52 CR at Kepler',
      category: 'trade',
    });
    const sell = msg({
      action: {
        type: 'EXECUTE_TRADE',
        payload: { direction: 'SELL', symbol: 'Zz', quantity: 1, price: 3 },
      },
      context: undefined,
    });
    expect(sell?.message).toBe('Sold 1 Zz for 3 CR');
  });

  it('warp names origin, destination and energy from the hop the action started', () => {
    const row = msg({
      fromPhase: 'STAR_SYSTEM_HUB',
      toPhase: 'IN_TRANSIT',
      action: { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 12, firstLegSeconds: 60 } },
      stateDiff: { activeHop: { prev: null, next: { fromNodeId: 'sol', toNodeId: 'kep' } } },
    });
    expect(row).toMatchObject({
      message: 'Engaged warp: Sol → Kepler (12 EN)',
      category: 'travel',
    });
    expect(
      msg({ action: { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 3 } } })?.message
    ).toBe('Engaged warp: route under way (3 EN)');
    expect(
      msg({
        action: { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 12, firstLegSeconds: 3600 } },
        stateDiff: {
          activeHop: { prev: null, next: { fromNodeId: 'sol', toNodeId: 'kep' } },
          credits: { prev: 100, next: 80 },
        },
      })?.message
    ).toBe('Engaged warp: Sol → Kepler (12 EN, -20 CR transit expense)');
  });

  it('docking, market and job board lines name the system', () => {
    expect(msg({ action: { type: 'ENTER_SPACEPORT' } })?.message).toBe(
      'Docked at Kepler spaceport'
    );
    expect(msg({ action: { type: 'UNDOCK_TO_ORBIT' } })?.message).toBe(
      'Undocked from Kepler spaceport'
    );
    expect(msg({ action: { type: 'ENTER_MARKET' } })?.message).toBe('Entered the Kepler market');
    expect(msg({ action: { type: 'LEAVE_MARKET' } })?.message).toBe('Left the market');
    expect(msg({ action: { type: 'ACK_DISCOVERY' } })?.message).toBe('Closed the discovery card');
    expect(msg({ action: { type: 'ENTER_JOB_BOARD' } })).toMatchObject({
      message: 'Opened the Kepler job board',
      category: 'contracts',
    });
    expect(msg({ action: { type: 'LEAVE_JOB_BOARD' } })?.message).toBe('Left the job board');
  });

  it('accepting a passenger contract names the passenger, route and bid', () => {
    const row = msg({
      action: {
        type: 'ACCEPT_CONTRACT',
        payload: {
          contract: {
            kind: 'passenger',
            passengerName: 'Ada Vance',
            originSystemId: 'sol',
            destinationSystemId: 'arc',
            bidCredits: 250,
          },
        },
      },
    });
    expect(row).toMatchObject({
      message: 'Accepted passenger Ada Vance, Sol → Arcturus (250 CR)',
      category: 'contracts',
    });
  });

  it('accepting a supply contract names the amount and element', () => {
    const row = msg({
      action: {
        type: 'ACCEPT_CONTRACT',
        payload: {
          contract: {
            kind: 'element_supply',
            elementSymbol: 'Au',
            elementQuantity: 4,
            originSystemId: 'sol',
            destinationSystemId: 'arc',
            bidCredits: 90,
          },
        },
      },
    });
    expect(row?.message).toBe('Accepted 4 Gold (Au), Sol → Arcturus (90 CR)');
  });

  it('delivering a contract names the cargo, the destination and the payout', () => {
    const delivered = {
      id: 'j1',
      kind: 'passenger',
      passengerName: 'Ada Vance',
      destinationSystemId: 'arc',
    };
    const row = msg({
      action: { type: 'COMPLETE_CONTRACT', payload: { contractId: 'j1' } },
      stateDiff: {
        activeContracts: { prev: [delivered], next: [] },
        credits: { prev: 100, next: 350 },
      },
    });
    expect(row).toMatchObject({
      message: 'Delivered passenger Ada Vance to Arcturus (+250 CR)',
      category: 'contracts',
    });
    const noPay = msg({
      action: { type: 'COMPLETE_CONTRACT', payload: { contractId: 'j1' } },
      stateDiff: { activeContracts: { prev: [delivered], next: [] } },
    });
    expect(noPay?.message).toBe('Delivered passenger Ada Vance to Arcturus');
    const unknown = msg({ action: { type: 'COMPLETE_CONTRACT', payload: { contractId: 'zz' } } });
    expect(unknown?.message).toBe('Delivered a contract');
  });

  it('body actions name the body', () => {
    expect(msg({ action: { type: 'SELECT_BODY', payload: {} } })?.message).toBe(
      'Entered orbit of Kepler b'
    );
    expect(
      msg({ action: { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: 'sol:p0' } } })?.message
    ).toBe('Scanning Earth');
    expect(msg({ action: { type: 'APPROACH_LANDING' } })?.message).toBe(
      'Began landing on Kepler b'
    );
    expect(msg({ action: { type: 'ABORT_LANDING' } })?.message).toBe('Aborted landing on Kepler b');
    expect(msg({ action: { type: 'TAKE_OFF' } })?.message).toBe('Took off from Kepler b');
    expect(msg({ action: { type: 'TAKE_OFF' }, context: undefined })?.message).toBe(
      'Took off from the body'
    );
  });

  it('mining and system actions', () => {
    expect(
      msg({ action: { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Fe' } } })
    ).toMatchObject({
      message: 'Switched mining to Iron (Fe)',
      category: 'mining',
    });
    expect(msg({ action: { type: 'SCAN_CURRENT_SYSTEM' } })?.message).toBe('Scanned System Kepler');
    expect(msg({ action: { type: 'RESET_NEW_RUN' } })).toMatchObject({
      message: 'New run started',
      category: 'system',
    });
    expect(msg({ action: { type: 'CONTINUE_ENDLESS_MODE' } })?.message).toBe(
      'Continued in Endless Mode'
    );
    expect(
      msg({ action: { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: 'arc' } } })?.message
    ).toBe('Charted the lane to Arcturus');
  });
});

describe('time-driven entries read from the diff', () => {
  const tick = (overrides: Partial<RawLogEntry>) =>
    msg({ action: { type: 'TICK', payload: {} }, ...overrides });

  it('arriving into the system hub reads "Arrived at System <name>"', () => {
    expect(
      tick({
        fromPhase: 'IN_TRANSIT',
        toPhase: 'STAR_SYSTEM_HUB',
        stateDiff: { currentLocationId: { prev: 'sol', next: 'kep' } },
      })
    ).toMatchObject({ message: 'Arrived at System Kepler', category: 'travel' });
    expect(tick({ fromPhase: 'IN_TRANSIT', toPhase: 'SPACEPORT_WELCOME' })?.message).toBe(
      'Arrived at System Kepler'
    );
    expect(
      msg({
        action: { type: 'BACK_TO_SYSTEM' },
        fromPhase: 'ORBITING_BODY',
        toPhase: 'STAR_SYSTEM_HUB',
      })?.message
    ).toBe('Arrived at System Kepler');
  });

  it('a pirate loss that ends the hop at its destination still counts as an arrival', () => {
    const row = msg({
      action: { type: 'TIME_SKIP_CLICK', payload: {} },
      fromPhase: 'PIRATE_LOSS',
      toPhase: 'STAR_SYSTEM_HUB',
    });
    expect(row?.message).toBe('Arrived at System Kepler');
  });

  it('does not call a phase change without a context an arrival', () => {
    expect(
      tick({ fromPhase: 'IN_TRANSIT', toPhase: 'STAR_SYSTEM_HUB', context: undefined })
    ).toBeNull();
  });

  it('marks a lane a probe found pirated, but leaves ambushes to their own line', () => {
    const diff = { knownPirateEdgeIds: { prev: ['kep--arc'], next: ['kep--arc', 'sol--kep'] } };
    expect(tick({ stateDiff: diff })).toMatchObject({
      message: 'Pirates marked on lane Sol–Kepler',
      category: 'pirates',
    });
    expect(
      tick({ stateDiff: diff, fromPhase: 'IN_TRANSIT', toPhase: 'MINIGAME' })?.message
    ).not.toContain('Pirates marked');
    const unchanged = { knownPirateEdgeIds: { prev: ['kep--arc'], next: ['kep--arc'] } };
    expect(tick({ stateDiff: unchanged })).toBeNull();
    const first = { knownPirateEdgeIds: { prev: undefined, next: ['kep--arc'] } };
    expect(tick({ stateDiff: first })?.message).toBe('Pirates marked on lane Kepler–Arcturus');
    expect(tick({ stateDiff: { knownPirateEdgeIds: { prev: [], next: 'x' } } })).toBeNull();
  });

  it('the pirates overpowering you, and no line for a plain departure', () => {
    expect(tick({ fromPhase: 'MINIGAME', toPhase: 'PIRATE_LOSS' })).toMatchObject({
      message: 'The pirates overpowered you',
      category: 'pirates',
    });
    expect(tick({ fromPhase: 'SPACEPORT_WELCOME', toPhase: 'IN_TRANSIT' })).toBeNull();
  });

  it('pirates taking cargo name the stolen units; an empty hold costs energy', () => {
    const stolen = msg({
      action: { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} },
      stateDiff: {
        cargo: {
          prev: { units: 14, keys: ['Fe', 'Au'], items: { Fe: 10, Au: 4 } },
          next: { units: 12, keys: ['Fe', 'Au'], items: { Fe: 10, Au: 2 } },
        },
      },
    });
    expect(stolen).toMatchObject({ message: 'Pirates stole 2 Gold (Au)', category: 'pirates' });
    const empty = msg({
      action: { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} },
      stateDiff: { currentEnergy: { prev: 50, next: 45 } },
    });
    expect(empty?.message).toBe('Pirates damaged the thrusters (−5 EN)');
    expect(msg({ action: { type: 'PIRATE_BREACH' } })?.message).toBe('Pirates breached the hold');
  });

  it('landing lines name the body', () => {
    expect(tick({ fromPhase: 'MINIGAME', toPhase: 'LANDED_MINING' })?.message).toBe(
      'Landed on Kepler b'
    );
  });

  it('a completed scan names the scanned body', () => {
    expect(
      tick({
        fromPhase: 'ORBITING_BODY',
        toPhase: 'ORBITING_BODY',
        stateDiff: { scannedBodyIds: { prev: [], next: ['sol:p0'] } },
      })
    ).toMatchObject({ message: 'Scan complete: Earth', category: 'exploration' });
  });

  it('mining a unit names the amount, the element and the body', () => {
    const cargo = {
      prev: { units: 1, keys: ['Fe'], items: { Fe: 1 } },
      next: { units: 3, keys: ['Fe'], items: { Fe: 3 } },
    };
    expect(
      tick({ fromPhase: 'LANDED_MINING', toPhase: 'LANDED_MINING', stateDiff: { cargo } })
    ).toMatchObject({ message: 'Mined 2 Iron (Fe) on Kepler b', category: 'mining' });
    const discovery = tick({
      fromPhase: 'LANDED_MINING',
      toPhase: 'LANDED_MINING',
      stateDiff: { cargo, discoveredElementIds: { prev: [1], next: [1, 26] } },
    });
    expect(discovery?.message).toBe('Mined 2 Iron (Fe) on Kepler b · new codex entry');
  });

  it('ignores a cargo change with no per-element detail or no gain', () => {
    const legacy = { prev: { units: 0, keys: [] }, next: { units: 2, keys: ['Fe'] } };
    expect(tick({ stateDiff: { cargo: legacy } })).toBeNull();
    const loss = {
      prev: { units: 3, keys: ['Fe'], items: { Fe: 3 } },
      next: { units: 1, keys: ['Fe'], items: { Fe: 1 } },
    };
    expect(tick({ stateDiff: { cargo: loss } })).toBeNull();
  });

  it('an expired contract names its title and route', () => {
    const notice = {
      id: 'j1',
      expiredAtTick: 9,
      title: 'Ada Vance',
      originSystemId: 'sol',
      destinationSystemId: 'arc',
    };
    expect(
      tick({ stateDiff: { recentExpiredContracts: { prev: [], next: [notice] } } })
    ).toMatchObject({
      message: 'Contract expired: Ada Vance, Sol → Arcturus',
      category: 'contracts',
    });
    expect(
      tick({ stateDiff: { recentExpiredContracts: { prev: [notice], next: [notice] } } })
    ).toBeNull();
    // A notice with no title or route still yields a line rather than throwing.
    expect(
      tick({ stateDiff: { recentExpiredContracts: { prev: [], next: [{ id: 'j2' }] } } })?.message
    ).toMatch(/^Contract expired: delivery/);
  });
});

describe('probe log messages', () => {
  const base = { timestampMs: 1, fromPhase: 'STAR_SYSTEM_HUB', toPhase: 'STAR_SYSTEM_HUB' };
  const notice = {
    id: 'retired-p1',
    tierId: 'recon_mk2',
    direction: 'NE',
    systemsRevealedCount: 2,
    bodiesScannedCount: 3,
    elementsCatalogedCount: 1,
    lastSystemId: 'sys-9',
    lastSystemName: 'Kepler',
    reason: 'dead_end',
  };
  const probe = (overrides: Partial<RawLogEntry>) =>
    formatLogEntry({ ...base, ...overrides } as RawLogEntry);

  it('formats BUY_PROBE, LAUNCH_PROBE, DISMISS_PROBE_NOTICE, UPDATE_PROBE_SCRIPT, PROBE_STEP, and PROBE_CLEAR_FAULT as probe', () => {
    expect(
      probe({ action: { type: 'BUY_PROBE', payload: { tierId: 'recon_mk1' } } })
    ).toMatchObject({
      message: 'Bought Recon Probe Mk I (45 CR)',
      category: 'probe',
    });
    expect(
      probe({
        action: { type: 'LAUNCH_PROBE', payload: { tierId: 'recon_mk2', direction: 'SW' } },
      })
    ).toMatchObject({
      message: 'Launched Recon Probe Mk II toward SW',
      category: 'probe',
    });
    expect(probe({ action: { type: 'DISMISS_PROBE_NOTICE' } })).toMatchObject({
      message: 'Dismissed probe report',
      category: 'probe',
    });
    expect(
      probe({
        action: {
          type: 'UPDATE_PROBE_SCRIPT',
          payload: { probeId: 'probe-1', scriptName: 'Deep Scout' },
        },
      })
    ).toMatchObject({
      message: 'Updated probe probe-1 script: Deep Scout',
      category: 'probe',
    });
    expect(
      probe({
        action: {
          type: 'PROBE_STEP',
          payload: {
            probeId: 'probe-1',
            fault: { kind: 'ValueError', line: 9, message: 'bad bearing' },
          },
        },
      })
    ).toMatchObject({
      message: 'Probe probe-1 faulted: ValueError at line 9 — bad bearing',
      category: 'probe',
    });
    expect(
      probe({
        action: {
          type: 'PROBE_STEP',
          payload: {
            probeId: 'probe-1',
            fault: null,
            logs: [{ atSeconds: 10, level: 'info', message: 'Scanning Kepler' }],
          },
        },
      })
    ).toMatchObject({
      message: 'Probe probe-1: Scanning Kepler',
      category: 'probe',
    });
    expect(
      probe({
        action: { type: 'PROBE_STEP', payload: { probeId: 'probe-1', fault: null, logs: [] } },
      })
    ).toBeNull();
    expect(
      probe({ action: { type: 'PROBE_CLEAR_FAULT', payload: { probeId: 'probe-1' } } })
    ).toMatchObject({
      message: 'Cleared fault on probe probe-1',
      category: 'probe',
    });
  });

  it('turns a probe retirement on a TICK into its probe report line with bodies and elements preserved', () => {
    const row = probe({
      action: { type: 'TICK', payload: {} },
      stateDiff: { latestRetiredProbeNotice: { prev: null, next: notice } },
    });
    expect(row).toMatchObject({
      category: 'probe',
      message:
        'Recon Probe Mk II (NE) lost contact at Kepler after mapping 2 systems (3 bodies scanned, 1 element cataloged).',
    });
  });

  it('turns newly revealed systems on a TICK into a probe discovery milestone', () => {
    const row = probe({
      action: { type: 'TICK', payload: {} },
      stateDiff: { revealedNodeIds: { prev: ['sol', 'a'], next: ['sol', 'a', 'b', 'c'] } },
    });
    expect(row).toMatchObject({
      category: 'probe',
      message: 'Probe charted 2 systems',
    });
  });

  it('does not call a ship move a probe discovery', () => {
    const moved = probe({
      action: { type: 'TICK', payload: {} },
      stateDiff: {
        currentLocationId: { prev: 'sol', next: 'a' },
        revealedNodeIds: { prev: ['sol'], next: ['sol', 'a'] },
      },
    });
    expect(moved).toBeNull();
    const arrival = probe({
      toPhase: 'SPACEPORT_WELCOME',
      action: { type: 'TICK', payload: {} },
      stateDiff: { revealedNodeIds: { prev: ['sol'], next: ['sol', 'a'] } },
    });
    expect(arrival).toBeNull();
  });

  it('formats legacy pre-Phase-1 probe log entries (recon/survey) without throwing', () => {
    expect(probe({ action: { type: 'BUY_PROBE', payload: { tierId: 'recon' } } })).toMatchObject({
      message: 'Bought Recon Probe Mk I (45 CR)',
      category: 'probe',
    });
    expect(probe({ action: { type: 'BUY_PROBE', payload: { tierId: 'survey' } } })).toMatchObject({
      message: 'Bought Recon Probe Mk II (110 CR)',
      category: 'probe',
    });
    expect(
      probe({
        action: { type: 'LAUNCH_PROBE', payload: { tierId: 'recon', direction: 'NE' } },
      })
    ).toMatchObject({
      message: 'Launched Recon Probe Mk I toward NE',
      category: 'probe',
    });
    expect(
      probe({
        action: { type: 'TICK', payload: {} },
        stateDiff: {
          latestRetiredProbeNotice: {
            prev: null,
            next: { ...notice, tierId: 'survey' },
          },
        },
      })
    ).toMatchObject({
      category: 'probe',
      message:
        'Recon Probe Mk II (NE) lost contact at Kepler after mapping 2 systems (3 bodies scanned, 1 element cataloged).',
    });
    expect(
      probe({
        action: { type: 'TICK', payload: {} },
        stateDiff: { latestRetiredProbeNotice: { prev: null, next: 'corrupted' } },
      })
    ).toBeNull();
  });

  it('ignores diffs that hold no probe milestone', () => {
    const tick = { type: 'TICK' };
    expect(probe({ action: tick, stateDiff: {} })).toBeNull();
    expect(probe({ action: tick })).toBeNull();
    expect(
      probe({ action: tick, stateDiff: { revealedNodeIds: { prev: ['sol'], next: ['sol'] } } })
    ).toBeNull();
    expect(
      probe({ action: tick, stateDiff: { revealedNodeIds: { prev: 'x', next: 'y' } } })
    ).toBeNull();
    expect(
      probe({ action: tick, stateDiff: { revealedNodeIds: { prev: null, next: ['a'] } } })?.message
    ).toBe('Probe charted 1 system');
  });
});

describe('formatLogTimestamp', () => {
  it('is a concise local "Mon D HH:MM:SS"', () => {
    expect(formatLogTimestamp(new Date(2026, 11, 6, 14, 32, 7).getTime())).toBe('Dec 6 14:32:07');
    expect(formatLogTimestamp(new Date(2027, 0, 15, 3, 4, 5).getTime())).toBe('Jan 15 03:04:05');
  });
});

describe('createLogNames', () => {
  const names = createLogNames(
    { sol: { name: 'Sol' } },
    { sol: [{ id: 'sol:p0', name: 'Earth' }], kep: [{ id: 'kep:b1', name: 'Kepler b' }] }
  );

  it('resolves system and body names, falling back to the id', () => {
    expect(names.system('sol')).toBe('Sol');
    expect(names.system('nowhere')).toBe('nowhere');
    expect(names.body('sol:p0')).toBe('Earth');
    expect(names.body('kep:b1')).toBe('Kepler b');
    expect(names.body('gone')).toBe('gone');
  });
});

describe('formatContractExpiredEntries', () => {
  const notice = (id: string, expiredAtTick: number) => ({ id, expiredAtTick });
  const raw = (diff?: { prev: unknown; next: unknown }): RawLogEntry => ({
    timestampMs: 1234,
    fromPhase: 'STAR_SYSTEM_HUB',
    toPhase: 'STAR_SYSTEM_HUB',
    action: undefined,
    stateDiff: diff ? { recentExpiredContracts: diff } : {},
  });

  it('emits one CONTRACT_EXPIRED entry per notice the transition added', () => {
    const entries = formatContractExpiredEntries(
      raw({ prev: [notice('a', 1)], next: [notice('a', 1), notice('b', 5)] }),
      (n) => `expired ${n.id}`
    );
    expect(entries).toEqual([
      { id: 'b@5', timestamp: 1234, kind: 'CONTRACT_EXPIRED', message: 'expired b' },
    ]);
  });

  it('treats a re-expired contract (same id, later tick) as new', () => {
    const entries = formatContractExpiredEntries(
      raw({ prev: [notice('a', 1)], next: [notice('a', 9)] }),
      (n) => n.id
    );
    expect(entries.map((e) => e.id)).toEqual(['a@9']);
  });

  it('ignores transitions that did not touch the notices (and malformed diffs)', () => {
    expect(formatContractExpiredEntries(raw(), (n) => n.id)).toEqual([]);
    expect(formatContractExpiredEntries({ timestampMs: 1 }, (n) => n.id)).toEqual([]);
    expect(formatContractExpiredEntries(raw({ prev: 'x', next: 'y' }), (n) => n.id)).toEqual([]);
    expect(
      formatContractExpiredEntries(raw({ prev: [null], next: [null, 'bad'] }), (n) => n.id)
    ).toEqual([]);
  });
});
