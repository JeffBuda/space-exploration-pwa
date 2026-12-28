import { useCallback, useState } from 'react';
import {
  browserForceUpdateDeps,
  forceFreshInstall,
  type ForceUpdateOutcome,
} from '@/lib/forceUpdate';

/** `working` lasts until the page restarts; the others say why nothing changed. */
export type ForceUpdateState = 'idle' | 'working' | 'offline' | 'failed';

export interface UseForceUpdateReturn {
  state: ForceUpdateState;
  start: () => void;
}

const resetBundleCopy = (): Promise<ForceUpdateOutcome> =>
  forceFreshInstall(browserForceUpdateDeps(import.meta.env.BASE_URL));

/** React binding over the forced reset (injectable for tests and stories). */
export function useForceUpdate(
  reset: () => Promise<ForceUpdateOutcome> = resetBundleCopy
): UseForceUpdateReturn {
  const [state, setState] = useState<ForceUpdateState>('idle');
  const start = useCallback(() => {
    setState('working');
    void reset().then((outcome) => {
      if (outcome !== 'reloading') setState(outcome);
    });
  }, [reset]);
  return { state, start };
}
