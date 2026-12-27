/** The debug shell: the one module the chat loads on demand, so none of it is in the entry bundle. */
import { parseDebugLine } from './parse';
import { runDebug } from './run';
import type { DebugShellPort } from './types';

export const DEBUG_SHELL: DebugShellPort = {
  run: (line, input) => {
    const parsed = parseDebugLine(line, input.state);
    if (!parsed.ok) {
      return {
        text: parsed.error,
        view: input.view,
        actions: [],
        copyText: null,
        blocked: parsed.error,
        confirm: null,
        effect: null,
      };
    }
    return runDebug(parsed.value, { ...input, line: line.trim() });
  },
};
