/**
 * Catalog intent of the `debug` commands. Only `copilotDebugParser`, which claims a line that opens
 * with the word `debug` or `dbg`, can reach it, so the classifier never ranks it.
 */
import type { IntentDefinition } from './copilotIntentCatalogContracts';

export const DEBUG_INTENTS: readonly IntentDefinition[] = [
  {
    id: 'debug',
    examples: [
      'debug help',
      'debug ls colonies',
      'debug find iron',
      'dbg ls lanes then tail 3',
      'debug move sol',
      'debug ls contracts top 1 then move',
    ],
    aliases: [],
    readOnly: false,
    commandKind: 'debug',
    exactOnly: true,
  },
];
