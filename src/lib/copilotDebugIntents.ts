/**
 * Catalog intents of the `debug` commands. Only `copilotDebugParser`, which claims a line that opens
 * with the word `debug`, can reach them, so the classifier never ranks them.
 */
import type { IntentDefinition } from './copilotIntentCatalogContracts';

export const DEBUG_INTENTS: readonly IntentDefinition[] = [
  {
    id: 'debug_help',
    examples: ['debug', 'debug help'],
    aliases: [],
    readOnly: true,
    commandKind: 'debug_help',
    exactOnly: true,
  },
  {
    id: 'debug_list_freighters',
    examples: ['debug freighters', 'debug list freighters'],
    aliases: [],
    readOnly: true,
    commandKind: 'debug_freighters',
    exactOnly: true,
  },
  {
    id: 'debug_list_colonies',
    examples: ['debug colonies', 'debug list colonies'],
    aliases: [],
    readOnly: true,
    commandKind: 'debug_colonies',
    exactOnly: true,
  },
  {
    id: 'debug_find_element',
    examples: ['debug find iron', 'debug systems with gold'],
    aliases: [],
    readOnly: true,
    commandKind: 'debug_find_element',
    exactOnly: true,
  },
  {
    id: 'debug_move_player',
    examples: ['debug move sol', 'debug move earth in sol'],
    aliases: [],
    readOnly: false,
    commandKind: 'debug_move',
    exactOnly: true,
  },
];
