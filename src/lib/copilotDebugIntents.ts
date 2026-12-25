/**
 * Catalog intents of the `debug` commands. Only `copilotDebugParser`, which claims a line that opens
 * with the word `debug`, can reach them, so the classifier never ranks them.
 */
import type { IntentDefinition, SemanticIntentId } from './copilotIntentCatalogContracts';
import type { DebugCommand } from './copilotDebugTypes';

type DebugRow = readonly [
  id: SemanticIntentId,
  kind: DebugCommand['kind'],
  readOnly: boolean,
  examples: readonly string[],
];

const DEBUG_ROWS: readonly DebugRow[] = [
  ['debug_help', 'debug_help', true, ['debug', 'debug help']],
  [
    'debug_list_freighters',
    'debug_freighters',
    true,
    ['debug freighters', 'debug list freighters'],
  ],
  ['debug_list_colonies', 'debug_colonies', true, ['debug colonies', 'debug list colonies']],
  [
    'debug_find_element',
    'debug_find_element',
    true,
    ['debug find iron', 'debug systems with gold'],
  ],
  ['debug_move_player', 'debug_move', false, ['debug move sol', 'debug move earth in sol']],
];

export const DEBUG_INTENTS: readonly IntentDefinition[] = DEBUG_ROWS.map(
  ([id, commandKind, readOnly, examples]) => ({
    id,
    examples,
    aliases: [],
    readOnly,
    commandKind,
    exactOnly: true,
  })
);
