import type { IdeState } from './ideState';
import { isDirty, mapScript, revertedEntry, savedEntry } from './scriptEntries';

export function saveScript(state: IdeState, id: string, source: string): IdeState {
  return { ...state, scripts: mapScript(state.scripts, id, (e) => savedEntry(e, source)) };
}

export function selectScript(state: IdeState, id: string): IdeState {
  if (!state.scripts.some((entry) => entry.record.id === id)) return state;
  if (id === state.activeId && state.openIds.includes(id)) return state;
  return {
    ...state,
    openIds: state.openIds.includes(id) ? state.openIds : [...state.openIds, id],
    activeId: id,
    revision: state.revision + 1,
  };
}

/** The tab that takes over when `id` closes: its left neighbour, else the next one, else none. */
function neighbourOf(openIds: readonly string[], id: string): string {
  const at = openIds.indexOf(id);
  return (at > 0 ? openIds.at(at - 1) : openIds.at(at + 1)) ?? '';
}

export function closeTab(state: IdeState, id: string, discard: boolean): IdeState {
  if (!state.openIds.includes(id)) return { ...state, dialog: null };
  const scripts = discard ? mapScript(state.scripts, id, revertedEntry) : state.scripts;
  const wasActive = id === state.activeId;
  return {
    ...state,
    scripts,
    openIds: state.openIds.filter((openId) => openId !== id),
    activeId: wasActive ? neighbourOf(state.openIds, id) : state.activeId,
    revision: wasActive ? state.revision + 1 : state.revision,
    dialog: null,
  };
}

export function askToClose(state: IdeState, id: string): IdeState {
  const entry = state.scripts.find((candidate) => candidate.record.id === id);
  if (entry === undefined || !isDirty(entry)) return closeTab(state, id, false);
  return { ...state, dialog: { kind: 'closeTab', id } };
}
