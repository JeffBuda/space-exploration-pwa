/**
 * Golden legacy upgrade contract.
 *
 * Every JSON file in `src/test/legacyFixtures/` is an append-only frozen snapshot of
 * real persisted browser stores from an earlier release. Each fixture MUST continue to:
 *   1. hydrate via `importSave` without silently discarding the player's run,
 *   2. survive `resolveOfflineProgression` without throwing,
 *   3. format every historical `space_idle_logs` entry cleanly via `buildLogEntries`
 *      and `formatContractExpiredEntries`,
 *   4. render `<App />` via SSR with those real historical logs injected (never `[]`),
 *   5. hydrate auxiliary stores (`pybot_vmlog_db`, `desktopPrefs`) without throwing.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { resolveOfflineProgression } from '@/engine/offlineProgression';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import { buildLogEntries } from '@/app/viewModels';
import { createLogNames, formatContractExpiredEntries } from '@/components/layout/drawer/logFormat';
import { minigameLogOf } from '@/game/minigamePresentation';
import { parseDesktopPrefs } from '@/lib/desktopPrefs';
import type { LogEntry as LogEntryRecord } from '@/lib/logStorage';
import { importSave } from '@/lib/persistence';
import { createPyBotProbeTurnEvaluator } from '@/lib/pybotProbeRunner';
import { hydratePyBotVmLog } from '@/lib/pybotVmLog';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

interface LegacyFixture {
  readonly fixtureVersion: number;
  readonly description: string;
  readonly expected: {
    readonly credits: number;
    readonly gamePhase: string;
    readonly currentLocationId: string;
    readonly migratedProbes: Readonly<Record<string, number>>;
    readonly expectedLogSubstrings: readonly string[];
  };
  readonly space_idle_db: {
    readonly schema: string;
    readonly lastTimestampMs: number;
    readonly state: unknown;
  };
  readonly space_idle_logs: readonly LogEntryRecord[];
  readonly pybot_vmlog_db?: readonly unknown[];
  readonly desktopPrefs?: string | null;
}

const FIXTURES_DIR = join(import.meta.dirname, 'legacyFixtures');
const FIXTURE_FILES = readdirSync(FIXTURES_DIR)
  .filter((name) => name.endsWith('.json'))
  .sort((a, b) => a.localeCompare(b));

function loadFixture(fileName: string): LegacyFixture {
  return JSON.parse(readFileSync(join(FIXTURES_DIR, fileName), 'utf8')) as LegacyFixture;
}

describe('golden legacy upgrade corpus (append-only)', () => {
  it('contains at least one frozen legacy fixture', () => {
    expect(FIXTURE_FILES.length).toBeGreaterThan(0);
  });

  describe.each(FIXTURE_FILES)('%s', (fileName) => {
    const fixture = loadFixture(fileName);

    it('migrates space_idle_db without losing progress and survives offline catch-up', () => {
      const restored = importSave(JSON.stringify(fixture.space_idle_db));
      expect(restored, 'legacy save must migrate cleanly instead of returning null').not.toBeNull();
      if (!restored) return;

      const { state } = restored;
      expect(state.credits).toBe(fixture.expected.credits);
      expect(state.gamePhase).toBe(fixture.expected.gamePhase);
      expect(state.currentLocationId).toBe(fixture.expected.currentLocationId);
      expect(state.probes).toEqual(fixture.expected.migratedProbes);
      expect(state.pybot).toEqual(INITIAL_PYBOT_SLICE);
      expect('autobot' in state).toBe(false);

      const resolution = resolveOfflineProgression(
        state,
        fixture.space_idle_db.lastTimestampMs + 60_000,
        fixture.space_idle_db.lastTimestampMs,
        false,
        createPyBotProbeTurnEvaluator(state, () => 0)
      );
      expect(resolution.state.originalSeed).toBe(state.originalSeed);
    });

    it('formats every persisted log entry and renders <App /> with the historical logs live', () => {
      const restored = importSave(JSON.stringify(fixture.space_idle_db));
      expect(restored).not.toBeNull();
      if (!restored) return;

      const names = createLogNames(
        restored.state.universeNodes,
        restored.state.universeBodies,
        minigameLogOf
      );
      const rows = buildLogEntries(fixture.space_idle_logs, names);
      const messages = rows.map((row) => row.message);
      for (const expectedLine of fixture.expected.expectedLogSubstrings) {
        expect(messages.some((msg) => msg.includes(expectedLine))).toBe(true);
      }

      for (const entry of fixture.space_idle_logs) {
        expect(() => formatContractExpiredEntries(entry, (n) => n.id)).not.toThrow();
      }

      vi.mocked(usePersistentGame).mockReturnValue({
        state: restored.state,
        dispatch: vi.fn(),
        hydrated: true,
        welcomeBack: null,
        acknowledgeWelcomeBack: vi.fn(),
        exportSave: () => '{}',
        importSave: () => false,
        getLogSnapshotSync: () => ({
          entries: fixture.space_idle_logs,
          errors: [],
          initialSnapshot: null,
        }),
        copyLogs: vi.fn(),
        copyError: vi.fn(),
        getDiagnosticBundle: () => '',
      });
      const html = renderToStaticMarkup(createElement(App));
      expect(html.length).toBeGreaterThan(0);
    });

    it('hydrates auxiliary stores (pybot_vmlog_db, desktopPrefs) safely', async () => {
      if (fixture.pybot_vmlog_db !== undefined) {
        const hydrated = await hydratePyBotVmLog({
          load: () => Promise.resolve(fixture.pybot_vmlog_db ?? null),
          save: () => undefined,
        });
        expect(hydrated.length).toBeGreaterThan(0);
      }
      if (fixture.desktopPrefs !== undefined) {
        const prefs = parseDesktopPrefs(fixture.desktopPrefs);
        expect(prefs.density).toMatch(/^(compact|dense)$/);
      }
    });
  });
});
