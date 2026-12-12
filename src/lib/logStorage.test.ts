import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createLogStorage,
  logStorage,
  copyTextSyncSafe,
  copyTextToClipboard,
  type LogEntry,
} from './logStorage';

// Mock IndexedDB
const mockDB = {
  close: vi.fn(),
  transaction: vi.fn(() => ({
    objectStore: vi.fn(() => ({
      put: vi.fn(),
      get: vi.fn(),
      clear: vi.fn(),
    })),
    oncomplete: null as (() => void) | null,
    onerror: null as (() => void) | null,
  })),
};

const mockOpenRequest = {
  result: mockDB,
  onsuccess: null as (() => void) | null,
  onerror: null as (() => void) | null,
  onupgradeneeded: null as (() => void) | null,
  onblocked: null as (() => void) | null,
};

describe('logStorage', () => {
  let originalIndexedDB: typeof globalThis.indexedDB;

  beforeEach(() => {
    vi.clearAllMocks();
    originalIndexedDB = globalThis.indexedDB;
    // Mock indexedDB.open
    globalThis.indexedDB = {
      open: vi.fn(() => mockOpenRequest),
    } as unknown as IDBFactory;

    // Reset mockOpenRequest
    mockOpenRequest.onsuccess = null;
    mockOpenRequest.onerror = null;
    mockOpenRequest.onupgradeneeded = null;
    mockOpenRequest.onblocked = null;
    mockDB.transaction.mockClear();
  });

  afterEach(() => {
    globalThis.indexedDB = originalIndexedDB;
  });

  describe('createLogStorage', () => {
    it('creates storage with empty initial state', () => {
      const storage = createLogStorage();
      const snapshot = storage.getLogSnapshotSync();
      expect(snapshot.entries).toEqual([]);
      expect(snapshot.initialSnapshot).toBeNull();
      expect(snapshot.errors).toEqual([]);
    });

    it('appends entry to entries array', () => {
      const storage = createLogStorage();
      const entry: LogEntry = {
        seq: 1,
        timestampMs: Date.now(),
        action: { type: 'TICK' },
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'STAR_SYSTEM_HUB',
        stateDiff: {},
      };
      storage.appendEntry(entry);
      const snapshot = storage.getLogSnapshotSync();
      expect(snapshot.entries).toHaveLength(1);
      expect(snapshot.entries[0]).toEqual(entry);
    });

    it('maintains maximum 1000 entries (ring buffer)', () => {
      const storage = createLogStorage();
      for (let i = 0; i < 1005; i++) {
        storage.appendEntry({
          seq: i,
          timestampMs: Date.now() + i,
          action: { type: 'TICK' },
          fromPhase: 'STAR_SYSTEM_HUB',
          toPhase: 'STAR_SYSTEM_HUB',
          stateDiff: {},
        });
      }
      const snapshot = storage.getLogSnapshotSync();
      expect(snapshot.entries).toHaveLength(1000);
      // Should keep the last 1000 entries
      expect(snapshot.entries[0].seq).toBe(5);
      expect(snapshot.entries[999].seq).toBe(1004);
    });

    it('records error with timestamp', () => {
      const storage = createLogStorage();
      storage.recordError('Test error', 'error');
      const snapshot = storage.getLogSnapshotSync();
      expect(snapshot.errors).toHaveLength(1);
      expect(snapshot.errors[0].message).toBe('Test error');
      expect(snapshot.errors[0].type).toBe('error');
      expect(typeof snapshot.errors[0].timestampMs).toBe('number');
    });

    it('records unhandledrejection error type', () => {
      const storage = createLogStorage();
      storage.recordError('Unhandled rejection', 'unhandledrejection');
      const snapshot = storage.getLogSnapshotSync();
      expect(snapshot.errors[0].type).toBe('unhandledrejection');
    });

    it('maintains maximum 50 errors', () => {
      const storage = createLogStorage();
      for (let i = 0; i < 55; i++) {
        storage.recordError(`Error ${i}`);
      }
      const snapshot = storage.getLogSnapshotSync();
      expect(snapshot.errors).toHaveLength(50);
      expect(snapshot.errors[0].message).toBe('Error 5');
      expect(snapshot.errors[49].message).toBe('Error 54');
    });

    it('resets baseline snapshot', () => {
      const storage = createLogStorage();
      const baseline = { gamePhase: 'STAR_SYSTEM_HUB', credits: 100 };
      storage.resetBaseline(baseline);
      const snapshot = storage.getLogSnapshotSync();
      expect(snapshot.initialSnapshot).toEqual(baseline);
    });

    it('clears all logs', () => {
      const storage = createLogStorage();
      storage.appendEntry({
        seq: 1,
        timestampMs: Date.now(),
        action: { type: 'TICK' },
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'STAR_SYSTEM_HUB',
        stateDiff: {},
      });
      storage.recordError('Test error');
      storage.resetBaseline({ test: true });

      storage.clearLogs();

      const snapshot = storage.getLogSnapshotSync();
      expect(snapshot.entries).toEqual([]);
      expect(snapshot.initialSnapshot).toBeNull();
      expect(snapshot.errors).toEqual([]);
    });

    it('getLogSnapshotSync returns copies of arrays', () => {
      const storage = createLogStorage();
      const entry: LogEntry = {
        seq: 1,
        timestampMs: Date.now(),
        action: { type: 'TICK' },
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'STAR_SYSTEM_HUB',
        stateDiff: {},
      };
      storage.appendEntry(entry);

      const snapshot1 = storage.getLogSnapshotSync();
      const snapshot2 = storage.getLogSnapshotSync();

      expect(snapshot1.entries).not.toBe(snapshot2.entries);
      expect(snapshot1.errors).not.toBe(snapshot2.errors);
      expect(snapshot1.entries).toEqual(snapshot2.entries);
    });
  });

  describe('logStorage singleton', () => {
    it('exports a default instance', () => {
      expect(logStorage).toBeDefined();
      expect(typeof logStorage.appendEntry).toBe('function');
      expect(typeof logStorage.recordError).toBe('function');
      expect(typeof logStorage.resetBaseline).toBe('function');
      expect(typeof logStorage.clearLogs).toBe('function');
      expect(typeof logStorage.getLogSnapshotSync).toBe('function');
      expect(typeof logStorage.hydrate).toBe('function');
    });
  });

  describe('copyTextSyncSafe', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('uses navigator.clipboard.writeText when available', () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', {
        clipboard: { writeText: writeTextMock },
        userAgent: 'test-agent',
      });

      copyTextSyncSafe('test text');

      expect(writeTextMock).toHaveBeenCalledWith('test text');
    });

    it('falls back to textarea + execCommand when clipboard API unavailable', () => {
      vi.stubGlobal('navigator', { userAgent: 'test-agent' });
      const execCommandMock = vi.fn().mockReturnValue(true);
      const mockTextarea = {
        value: '',
        style: {},
        select: vi.fn(),
      };
      vi.stubGlobal('document', {
        createElement: vi.fn(() => mockTextarea),
        body: {
          appendChild: vi.fn(),
          removeChild: vi.fn(),
        },
        execCommand: execCommandMock,
      });

      copyTextSyncSafe('fallback text');

      expect(execCommandMock).toHaveBeenCalledWith('copy');
    });

    it('does nothing when document is undefined', () => {
      vi.stubGlobal('navigator', { clipboard: undefined, userAgent: 'test-agent' });
      vi.stubGlobal('document', undefined);

      expect(() => copyTextSyncSafe('test')).not.toThrow();
    });
  });

  describe('copyTextToClipboard', () => {
    function stubExecCommand(result: boolean) {
      const execCommandMock = vi.fn().mockReturnValue(result);
      const mockTextarea = { value: '', style: {}, select: vi.fn() };
      vi.stubGlobal('document', {
        createElement: vi.fn(() => mockTextarea),
        body: { appendChild: vi.fn(), removeChild: vi.fn() },
        execCommand: execCommandMock,
      });
      return execCommandMock;
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('resolves true when writeText resolves, issuing the write synchronously', async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { clipboard: { writeText: writeTextMock } });

      const outcome = copyTextToClipboard('chat log');

      expect(writeTextMock).toHaveBeenCalledWith('chat log');
      await expect(outcome).resolves.toBe(true);
    });

    it('falls back to execCommand when writeText rejects', async () => {
      const writeTextMock = vi.fn().mockRejectedValue(new Error('denied'));
      vi.stubGlobal('navigator', { clipboard: { writeText: writeTextMock } });
      const execCommandMock = stubExecCommand(true);

      await expect(copyTextToClipboard('chat log')).resolves.toBe(true);
      expect(execCommandMock).toHaveBeenCalledWith('copy');
    });

    it('resolves false when both the Clipboard API and the fallback fail', async () => {
      const writeTextMock = vi.fn().mockRejectedValue(new Error('denied'));
      vi.stubGlobal('navigator', { clipboard: { writeText: writeTextMock } });
      stubExecCommand(false);

      await expect(copyTextToClipboard('chat log')).resolves.toBe(false);
    });

    it('uses execCommand when the Clipboard API is unavailable', async () => {
      vi.stubGlobal('navigator', { userAgent: 'test-agent' });
      stubExecCommand(true);

      await expect(copyTextToClipboard('chat log')).resolves.toBe(true);
    });
  });
});
