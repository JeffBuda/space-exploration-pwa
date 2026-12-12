import { useCallback, useReducer } from 'react';
import { VIEWPORT_EXPERIMENTS } from '@/lib/viewportExperiments';
import { markViewportTrace } from './useViewportDiagnostics';

export interface ExperimentOption {
  readonly id: string;
  readonly label: string;
  /** A toggle stays applied until tapped again; the others run once. */
  readonly toggle: boolean;
  readonly active: boolean;
}

/** The Debug view's experiment buttons: what each is called, whether it is on, and how to run it. */
export function useViewportExperiments(): {
  readonly options: readonly ExperimentOption[];
  readonly run: (id: string) => void;
} {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const run = useCallback((id: string): void => {
    VIEWPORT_EXPERIMENTS.find((experiment) => experiment.id === id)?.run({
      win: window,
      doc: document,
      log: markViewportTrace,
    });
    refresh();
  }, []);
  const options = VIEWPORT_EXPERIMENTS.map(({ id, label, isOn }) => ({
    id,
    label,
    toggle: isOn !== undefined,
    active: isOn?.(document) ?? false,
  }));
  return { options, run };
}
