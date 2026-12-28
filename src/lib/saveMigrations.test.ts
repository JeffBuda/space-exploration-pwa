/**
 * Unit tests for Phase 1 save migrations (`withAutobotRemoved`, `withProbeDefaults`)
 * and `migrateSave` chain hydration.
 */
import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import { withAutobotRemoved, withProbeDefaults } from './saveMigrations';
import { migrateSave } from './saveMigrationChain';

describe('withAutobotRemoved', () => {
  it('strips legacy autobot key without mutating input', () => {
    const legacy = Object.freeze({ credits: 100, autobot: { mode: 'ACTIVE', id: 'old' } });
    const next = withAutobotRemoved(legacy) as Record<string, unknown>;
    expect(next).toEqual({ credits: 100 });
    expect('autobot' in next).toBe(false);
    expect('autobot' in legacy).toBe(true);
  });

  it('passes non-objects through safely', () => {
    expect(withAutobotRemoved(null)).toBeNull();
    expect(withAutobotRemoved('invalid')).toBe('invalid');
  });
});

describe('withProbeDefaults', () => {
  it('migrates legacy { recon, survey } counts to { recon_mk1, recon_mk2, recon_mk3 }', () => {
    const migrated = withProbeDefaults({
      probes: { recon: 4, survey: 2 },
    }) as Record<string, unknown>;
    expect(migrated.probes).toEqual({ recon_mk1: 4, recon_mk2: 2, recon_mk3: 0 });
    expect(migrated.activeProbes).toEqual([]);
    expect(migrated.nextNpcSeqId).toBe(1);
    expect(migrated.latestRetiredProbeNotice).toBeNull();
    expect(migrated.lostProbes).toEqual([]);
  });

  it('keeps an existing lost-probe history as it is', () => {
    const lostProbes = [{ id: 'lost-1' }];
    expect((withProbeDefaults({ lostProbes }) as Record<string, unknown>).lostProbes).toBe(
      lostProbes
    );
  });

  it('backfills new ActiveProbe fields and advances nextNpcSeqId past migrated probes', () => {
    const migrated = withProbeDefaults({
      probes: { recon: 0, survey: 1 },
      activeProbes: [
        {
          id: 'p1',
          tierId: 'survey',
          direction: 'NE',
          originNodeId: 'sol',
          currentNodeId: 'sol',
          legToNodeId: 'b',
          legEdgeId: 'sol~b',
          legDistanceLY: 10,
          legRemainingSeconds: 50,
          remainingRangeLY: 60,
          visitedNodeIds: ['sol'],
          discoveredCount: 0,
        },
      ],
    }) as { activeProbes: readonly Record<string, unknown>[]; nextNpcSeqId: number };

    expect(migrated.activeProbes[0]).toMatchObject({
      id: 'p1',
      seqId: 1,
      tierId: 'recon_mk2',
      resolvedDirection: 'NE',
      status: 'traveling',
      maxRangeLY: 65,
      bodiesScannedCount: 0,
      elementsCatalogedCount: 0,
      turnIndex: 0,
      scriptName: 'Recon Default',
      source: '',
      lastVerifiedSnapshot: '',
      memory: {},
      rng: { words: [], index: 0 },
      fault: null,
      logs: [],
    });
    expect(migrated.nextNpcSeqId).toBe(2);
  });
});

describe('migrateSave chain', () => {
  it('hydrates a legacy save with autobot + old probes + missing pybot to clean defaults (never auto-enabled)', () => {
    const base = createInitialGameState('migrate-chain-seed');
    const { pybot: _dropPybot, nextNpcSeqId: _dropSeq, ...rest } = base;
    expect(_dropPybot).toEqual(INITIAL_PYBOT_SLICE);
    expect(_dropSeq).toBe(1);
    const legacy = {
      ...rest,
      autobot: { mode: 'ACTIVE', id: 'old-charter' },
      probes: { recon: 1, survey: 2 },
    };

    const migrated = migrateSave(legacy) as Record<string, unknown>;
    expect('autobot' in migrated).toBe(false);
    expect(migrated.probes).toEqual({ recon_mk1: 1, recon_mk2: 2, recon_mk3: 0 });
    expect(migrated.nextNpcSeqId).toBe(1);
    expect(migrated.pybot).toEqual(INITIAL_PYBOT_SLICE);
  });
});
