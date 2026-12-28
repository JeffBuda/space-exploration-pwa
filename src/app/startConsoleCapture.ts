import { installConsoleBuffer } from '@/lib/consoleBuffer';

/** Reading `localStorage` throws when the browser blocks storage; capture then simply keeps nothing across reloads. */
function blockableStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/**
 * Starts the Debug tab's console capture. `main.tsx` imports this module first: imports run in
 * order before the rest of the entry, so a message logged while the app's own modules are still
 * loading is caught too. Warnings and errors survive the reload that usually follows a crash.
 */
installConsoleBuffer({ errorTarget: window, now: () => Date.now(), storage: blockableStorage() });
