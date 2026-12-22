import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { hostScope, type HostInput } from './hostScope';
import { NONE, type Value } from '../vm/values';

/**
 * Charter S3-1 (SPEC.md section 2, API.md section 2, SAFETY.md T5): the projection is fog-safe, read-only and built
 * from observe(), and its field list is the one API.md lists. Oracle: the engine's observe() and API.md's tables, minus
 * the fields the PR names as deferred (each waits for an observe() field or a later story).
 */

const SEED = 'sol-prime-001';
const RUNNER = { offlineSeconds: 0, runCount: 0 };
const HOST_NAMES = [
  'ship',
  'system',
  'universe',
  'market',
  'contracts',
  'loans',
  'probes',
  'codex',
  'finances',
  'minigame',
  'clock',
];

const inputOf = (state: GameState): HostInput => ({
  observation: observe(state, REGISTRY),
  runner: RUNNER,
  map: { systems: [], lanes: [] },
});

function started(): GameState {
  return gameReducer(createInitialGameState(SEED), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

/** A value's plain shape: a record keeps its name and its fields in order, so equal shapes mean equal projections. */
function shape(value: Value): unknown {
  if (value.type === 'record') {
    return {
      record: value.name,
      fields: [...value.fields].map(([key, item]) => [key, shape(item)]),
    };
  }
  if (value.type === 'list' || value.type === 'tuple') {
    return value.items.map(shape);
  }
  if (value.type === 'dict') {
    return [...value.entries].map(([key, item]) => [key, shape(item)]);
  }
  return 'value' in value ? value.value : value.type;
}

function projectionOf(state: GameState): string {
  const host = hostScope(inputOf(state));
  return JSON.stringify(HOST_NAMES.map((name) => shape(host(name) ?? { type: 'None' })));
}

function hiddenIds(state: GameState): string[] {
  return Object.keys(state.universeNodes).filter((id) => !state.revealedNodeIds.includes(id));
}

/** Every hidden field the engine keeps from the player, changed. The projection must not move for any of it. */
function scrambleHidden(state: GameState): GameState {
  const hidden = hiddenIds(state);
  return {
    ...state,
    universeNodes: Object.fromEntries(
      Object.entries(state.universeNodes).map(([id, node]) => [
        id,
        hidden.includes(id) ? { ...node, name: 'hidden', hasSpaceport: !node.hasSpaceport } : node,
      ])
    ),
    universeBodies: Object.fromEntries(
      Object.entries(state.universeBodies).map(([id, bodies]) => [
        id,
        hidden.includes(id)
          ? []
          : bodies.map((body) =>
              state.scannedBodyIds.includes(body.id)
                ? body
                : { ...body, safety: 'Unsafe' as const, minableElements: ['Zz'] }
            ),
      ])
    ),
  };
}

function fieldsOf(value: Value | undefined): readonly string[] {
  return value?.type === 'record' ? [...value.fields.keys()] : [];
}

function fieldOf(value: Value | undefined, key: string): Value | undefined {
  return value?.type === 'record' ? value.fields.get(key) : undefined;
}

describe('charter S3-1: scrambling every hidden field leaves the projection unchanged', () => {
  it('keeps every host global the same when the hidden systems and bodies change', () => {
    const state = started();
    expect(hiddenIds(state).length).toBeGreaterThan(0);
    expect(projectionOf(scrambleHidden(state))).toBe(projectionOf(state));
  });

  it('names no unrevealed system anywhere in the projection', () => {
    const state = started();
    const text = projectionOf(state);
    expect(hiddenIds(state).find((id) => text.includes(`"${id}"`))).toBeUndefined();
  });

  it('shows no minable element and no safety for a body the ship has not scanned', () => {
    const system = hostScope(inputOf(started()))('system');
    const bodies = fieldOf(system, 'bodies');
    const unscanned =
      bodies?.type === 'list'
        ? bodies.items.filter((body) => shape(fieldOf(body, 'scanned') ?? NONE) === false)
        : [];
    expect(unscanned.length).toBeGreaterThan(0);
    for (const body of unscanned) {
      expect(shape(fieldOf(body, 'minable') ?? NONE)).toEqual([]);
      expect(fieldOf(body, 'safety')?.type).toBe('None');
    }
  });
});

describe('charter S3-1: the field list equals API.md section 2', () => {
  const host = hostScope(inputOf(started()));

  it.each([
    [
      'ship',
      [
        'phase',
        'credits',
        'energy',
        'max_energy',
        'location',
        'last_port',
        'cargo',
        'cargo_used',
        'route',
        'saved_course',
        'hop',
        'mining_element',
        'endless',
      ],
    ],
    [
      'system',
      ['id', 'has_spaceport', 'scanned', 'bodies', 'selected_body', 'destination_has_spaceport'],
    ],
    ['universe', ['revealed', 'scanned_systems', 'systems', 'known_pirate_edges']],
    ['market', ['open', 'prices']],
    ['contracts', ['offers', 'active', 'deliverable', 'expired_notices']],
    ['loans', ['active_count', 'active']],
    ['probes', ['stock', 'active', 'retired_notice']],
    ['codex', ['discovered_elements', 'pending_discovery']],
    ['finances', ['maintenance_due', 'loan_payment_due', 'bankruptcy_limit']],
    ['minigame', ['active', 'result_pending', 'attempt']],
    ['clock', ['elapsed_seconds', 'offline_seconds', 'run_count']],
  ])('%s has the fields API.md lists, except the deferred ones', (name, expected) => {
    expect(fieldsOf(host(name))).toEqual(expected);
  });

  it('gives each body the fields API.md lists', () => {
    const bodies = fieldOf(host('system'), 'bodies');
    const first = bodies?.type === 'list' ? bodies.items[0] : undefined;
    expect(fieldsOf(first)).toEqual([
      'id',
      'name',
      'kind',
      'scanned',
      'resource_hints',
      'safety',
      'minable',
    ]);
  });

  it('gives the hop record its three fields, and reads a hop without totalSeconds as 0% progress', () => {
    const state = started();
    const hop = {
      fromNodeId: state.currentLocationId,
      toNodeId: 'x',
      remainingSeconds: 4,
      energyCost: 1,
    };
    const transit = { ...state, gamePhase: 'IN_TRANSIT' as const, activeHop: hop };
    const record = fieldOf(hostScope(inputOf(transit))('ship'), 'hop');
    expect(fieldsOf(record)).toEqual(['to', 'remaining_seconds', 'total_seconds']);
    expect(shape(fieldOf(record, 'total_seconds') ?? NONE)).toBe(4);
  });

  it('builds no global owned by the VM', () => {
    expect(host('memory')).toBeUndefined();
  });

  it('builds legal, the list of verbs the game accepts now (S3-2)', () => {
    expect(host('legal')?.type).toBe('list');
  });
});

describe('charter S3-1: records are frozen', () => {
  it('freezes every record it builds', () => {
    const host = hostScope(inputOf(started()));
    const everyFrozen = HOST_NAMES.every((name) => {
      const value = host(name);
      return value !== undefined && Object.isFrozen(value);
    });
    expect(everyFrozen).toBe(true);
  });

  it('reads the state it was given at build time only: a later change does not reach an earlier copy', () => {
    const state = started();
    const before = hostScope(inputOf(state))('ship');
    const after = hostScope(inputOf({ ...state, credits: state.credits + 1 }))('ship');
    expect(fieldOf(before, 'credits')).not.toEqual(fieldOf(after, 'credits'));
  });
});
