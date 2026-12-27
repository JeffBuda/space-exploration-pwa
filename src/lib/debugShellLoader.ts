/** Fetches the debug shell chunk once, and plugs it in for the chat. Resolves false when it cannot be fetched. */
import { plugInDebugShell, pluggedDebugShell } from './debugShellSlot';

let loading: Promise<boolean> | null = null;

export function loadDebugShell(): Promise<boolean> {
  if (pluggedDebugShell() !== null) return Promise.resolve(true);
  loading ??= import('./debugShell')
    .then(({ DEBUG_SHELL }) => {
      plugInDebugShell(DEBUG_SHELL);
      return true;
    })
    .catch(() => {
      loading = null;
      return false;
    });
  return loading;
}
