import { STARTER_SOURCE } from '../samples/starter';

/** What the IDE keeps between renders. CodeMirror owns the text; `revision` remounts it on a reset. */
export interface IdeState {
  readonly source: string;
  readonly revision: number;
}

export type IdeAction =
  { readonly type: 'edited'; readonly source: string } | { readonly type: 'reset' };

export const initialIdeState: IdeState = Object.freeze({ source: STARTER_SOURCE, revision: 0 });

export function ideReducer(state: IdeState, action: IdeAction): IdeState {
  switch (action.type) {
    case 'edited':
      return action.source === state.source ? state : { ...state, source: action.source };
    case 'reset':
      return { source: STARTER_SOURCE, revision: state.revision + 1 };
  }
}
