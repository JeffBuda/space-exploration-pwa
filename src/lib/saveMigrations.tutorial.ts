import { isRecord } from './saveGuards';

/**
 * Save migration: runs saved before tutorial mode have no `tutorial` block. Default it to on with
 * no screen understood, so those saves keep loading and their tutorial starts as a new game's does.
 */
export function withTutorialDefaults(state: unknown): unknown {
  if (!isRecord(state)) return state;
  const saved = isRecord(state.tutorial) ? state.tutorial : {};
  const dismissed = Array.isArray(saved.dismissedScreenIds) ? saved.dismissedScreenIds : [];
  return {
    ...state,
    tutorial: {
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : true,
      dismissedScreenIds: dismissed.filter((id): id is string => typeof id === 'string'),
    },
  };
}
