/**
 * Persistent IndexedDB library of PyBot scripts (SPEC.md section 7, PB-061).
 * Stored in its own database (`pybot_library_db`) separate from `space_idle_db`
 * so player scripts survive `RESET_NEW_RUN`. Synchronous in-memory mirror backs
 * `useSyncExternalStore` so UI components need zero `useEffect` calls.
 */
import { PYBOT_SOURCE_MAX_BYTES, utf8Bytes } from '@/engine/gameStateMachine.pybot';
import { isRecord, lookup } from '@/lib/records';
import { withStorageNamespace } from '@/lib/storageNamespace';
import {
  AUTOBOT_SURVEY_CHARTER_ID,
  AUTOBOT_SURVEY_CHARTER_SOURCE,
  BLANK_CUSTOM_SCRIPT_SOURCE,
  CONTRACT_TRADER_SOURCE,
  FULL_CODEX_EXPLORER_SOURCE,
  RECON_PROBE_STARTER_SOURCE,
  STARTER_MINER_SOURCE,
} from './pybotPresets';

export {
  AUTOBOT_SURVEY_CHARTER_ID,
  AUTOBOT_SURVEY_CHARTER_SOURCE,
  BLANK_CUSTOM_SCRIPT_SOURCE,
  CONTRACT_TRADER_SOURCE,
  FULL_CODEX_EXPLORER_SOURCE,
  RECON_PROBE_STARTER_SOURCE,
  STARTER_MINER_SOURCE,
};

export const PYBOT_LANGUAGE_VERSION = 1;

export interface PyBotLibraryScript {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly languageVersion: number;
  readonly updatedAtMs: number;
  readonly builtIn?: boolean;
}

export const STARTER_SCRIPTS: readonly PyBotLibraryScript[] = Object.freeze([
  {
    id: AUTOBOT_SURVEY_CHARTER_ID,
    name: 'AutoBot Survey Charter',
    source: AUTOBOT_SURVEY_CHARTER_SOURCE,
    languageVersion: PYBOT_LANGUAGE_VERSION,
    updatedAtMs: 0,
    builtIn: true,
  },
  {
    id: 'starter-miner',
    name: 'Auto-Miner & Port Seller',
    source: STARTER_MINER_SOURCE,
    languageVersion: PYBOT_LANGUAGE_VERSION,
    updatedAtMs: 0,
    builtIn: true,
  },
  {
    id: 'preset-contract-trader',
    name: 'Contract Runner / Trader',
    source: CONTRACT_TRADER_SOURCE,
    languageVersion: PYBOT_LANGUAGE_VERSION,
    updatedAtMs: 0,
    builtIn: true,
  },
  {
    id: 'preset-codex-explorer',
    name: 'Full Codex Explorer',
    source: FULL_CODEX_EXPLORER_SOURCE,
    languageVersion: PYBOT_LANGUAGE_VERSION,
    updatedAtMs: 0,
    builtIn: true,
  },
  {
    id: 'starter-recon-probe',
    name: 'Recon Probe Default',
    source: RECON_PROBE_STARTER_SOURCE,
    languageVersion: PYBOT_LANGUAGE_VERSION,
    updatedAtMs: 0,
    builtIn: true,
  },
]);

const DB_NAME = withStorageNamespace('pybot_library_db');
const STORE_NAME = 'scripts';
const DB_VERSION = 1;
const MAX_SCRIPTS = 50;

let cachedScripts: readonly PyBotLibraryScript[] = STARTER_SCRIPTS;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && Boolean(indexedDB);
}

function openDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDBAvailable()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

function isValidStoredScript(value: unknown): value is PyBotLibraryScript {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.trim() !== '' &&
    typeof value.name === 'string' &&
    value.name.trim() !== '' &&
    typeof value.source === 'string' &&
    utf8Bytes(value.source) <= PYBOT_SOURCE_MAX_BYTES &&
    typeof value.languageVersion === 'number' &&
    Number.isInteger(value.languageVersion) &&
    value.languageVersion >= 1 &&
    typeof value.updatedAtMs === 'number'
  );
}

function mergeWithStarters(stored: readonly PyBotLibraryScript[]): readonly PyBotLibraryScript[] {
  const byId = new Map<string, PyBotLibraryScript>();
  for (const starter of STARTER_SCRIPTS) byId.set(starter.id, starter);
  for (const script of stored) {
    const starter = byId.get(script.id);
    byId.set(script.id, starter?.builtIn ? { ...script, builtIn: true } : script);
  }
  return [...byId.values()].slice(0, MAX_SCRIPTS);
}

export function hydratePyBotLibrary(): Promise<readonly PyBotLibraryScript[]> {
  return openDb().then((db) => {
    if (!db) return cachedScripts;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => {
        const raw: unknown = request.result;
        const valid = Array.isArray(raw) ? raw.filter(isValidStoredScript) : [];
        cachedScripts = mergeWithStarters(valid);
        notify();
        resolve(cachedScripts);
      };
      request.onerror = () => resolve(cachedScripts);
      tx.oncomplete = () => db.close();
      tx.onerror = () => resolve(cachedScripts);
    });
  });
}

function persistScript(script: PyBotLibraryScript): void {
  void openDb().then((db) => {
    if (!db) return;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(script);
    tx.oncomplete = () => db.close();
  });
}

function removePersistedScript(id: string): void {
  void openDb().then((db) => {
    if (!db) return;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => db.close();
  });
}

export function subscribePyBotLibrary(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPyBotLibrarySnapshot(): readonly PyBotLibraryScript[] {
  return cachedScripts;
}

const LEGACY_SCRIPT_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'starter miner': 'starter-miner',
  'system scout': AUTOBOT_SURVEY_CHARTER_ID,
  autobot: AUTOBOT_SURVEY_CHARTER_ID,
  'survey charter': AUTOBOT_SURVEY_CHARTER_ID,
});

export function findPyBotScriptByName(name: string): PyBotLibraryScript | undefined {
  const needle = name.trim().toLowerCase();
  if (needle === '') return undefined;
  const aliasId = lookup(LEGACY_SCRIPT_ALIASES, needle);
  return (
    cachedScripts.find((script) => script.name.toLowerCase() === needle) ??
    cachedScripts.find((script) => script.id.toLowerCase() === needle) ??
    (aliasId !== undefined ? cachedScripts.find((script) => script.id === aliasId) : undefined)
  );
}

/** Return the stock built-in definition for `id`, or undefined for custom scripts. */
export function getDefaultBuiltInScript(id: string): PyBotLibraryScript | undefined {
  return STARTER_SCRIPTS.find((starter) => starter.id === id);
}

/** True when a built-in preset's source differs from its stock default source. */
export function isPyBotScriptModified(script: PyBotLibraryScript): boolean {
  const stock = getDefaultBuiltInScript(script.id);
  return stock !== undefined && script.source !== stock.source;
}

/** Restore a built-in preset back to its stock default Python source. */
export function resetBuiltInPyBotScript(id: string): PyBotLibraryScript | null {
  const stock = getDefaultBuiltInScript(id);
  if (stock === undefined) return null;
  cachedScripts = cachedScripts.map((existing) => (existing.id === id ? stock : existing));
  removePersistedScript(id);
  notify();
  return stock;
}

/** Clone any library script (built-in or custom) into a new editable custom copy. */
export function clonePyBotScript(id: string, customName?: string): SaveScriptResult {
  const sourceScript = cachedScripts.find((script) => script.id === id);
  if (!sourceScript) return { ok: false, error: 'Script not found.' };
  const trimmed = customName?.trim();
  const name = trimmed !== undefined && trimmed !== '' ? trimmed : `${sourceScript.name} (Copy)`;
  return savePyBotScript({
    name,
    source: sourceScript.source,
    languageVersion: sourceScript.languageVersion,
  });
}

/** Create a brand-new editable custom Python script from a clean starter template. */
export function createBlankPyBotScript(name = 'Custom AutoPylot'): SaveScriptResult {
  return savePyBotScript({
    name,
    source: BLANK_CUSTOM_SCRIPT_SOURCE,
    languageVersion: PYBOT_LANGUAGE_VERSION,
  });
}

export type SaveScriptResult =
  | { readonly ok: true; readonly script: PyBotLibraryScript }
  | { readonly ok: false; readonly error: string };

export function savePyBotScript(input: {
  readonly id?: string;
  readonly name: string;
  readonly source: string;
  readonly languageVersion?: number;
}): SaveScriptResult {
  const name = input.name.trim();
  if (name === '') return { ok: false, error: 'Script name cannot be empty.' };
  const version = input.languageVersion ?? PYBOT_LANGUAGE_VERSION;
  if (version > PYBOT_LANGUAGE_VERSION) {
    return {
      ok: false,
      error: `Script targets language v${version}, newer than supported v${PYBOT_LANGUAGE_VERSION}.`,
    };
  }
  const normalizedSource = input.source.replace(/\r\n/g, '\n');
  if (utf8Bytes(normalizedSource) > PYBOT_SOURCE_MAX_BYTES) {
    return { ok: false, error: 'Script exceeds the 32 KB source limit.' };
  }
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const explicitId = input.id?.trim();
  const id =
    explicitId !== undefined && explicitId !== ''
      ? explicitId
      : `script-${slug !== '' ? slug : 'custom'}-${Date.now()}`;
  const isBuiltIn = STARTER_SCRIPTS.some((starter) => starter.id === id);
  const script: PyBotLibraryScript = {
    id,
    name,
    source: normalizedSource,
    languageVersion: version,
    updatedAtMs: Date.now(),
    ...(isBuiltIn ? { builtIn: true } : {}),
  };
  const existingIndex = cachedScripts.findIndex((existing) => existing.id === id);
  cachedScripts =
    existingIndex >= 0
      ? cachedScripts.map((existing, idx) => (idx === existingIndex ? script : existing))
      : [...cachedScripts, script].slice(0, MAX_SCRIPTS);
  persistScript(script);
  notify();
  return { ok: true, script };
}

export function deletePyBotScript(id: string): void {
  if (STARTER_SCRIPTS.some((starter) => starter.id === id)) return;
  cachedScripts = cachedScripts.filter((script) => script.id !== id);
  removePersistedScript(id);
  notify();
}

/** Import raw `.py` text or an exported PyBot JSON script bundle (from PyBotIDE or mobile). */
export function importPyBotScriptText(
  text: string,
  fallbackName = 'Imported Script'
): SaveScriptResult {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, error: 'Paste or choose a non-empty Python script.' };
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRecord(parsed) && typeof parsed.source === 'string') {
        const name =
          typeof parsed.name === 'string' && parsed.name.trim() !== '' ? parsed.name : fallbackName;
        const languageVersion =
          typeof parsed.languageVersion === 'number'
            ? parsed.languageVersion
            : PYBOT_LANGUAGE_VERSION;
        return savePyBotScript({ name, source: parsed.source, languageVersion });
      }
    } catch {
      // Fall through to treat as raw Python source.
    }
  }
  return savePyBotScript({ name: fallbackName, source: text });
}

/** Reset in-memory library mirror (used in tests). */
export function resetPyBotLibraryForTests(): void {
  cachedScripts = STARTER_SCRIPTS;
  notify();
}
