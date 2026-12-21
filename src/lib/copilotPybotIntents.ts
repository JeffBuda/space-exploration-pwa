/**
 * PyBot intents: status, activate, deactivate, test (read-only trial), reset memory, list scripts,
 * and log. Pure data merged into the catalog's `INTENTS`. Each one is reached only through
 * `copilotPybotParser`, which claims every line with the word "pybot". They are `exactOnly`, so
 * the classifier never ranks them and none can change how another sentence is read.
 */
import type { IntentDefinition } from './copilotIntentCatalogContracts';

export const PYBOT_INTENTS: readonly IntentDefinition[] = [
  {
    id: 'pybot_status',
    examples: ['pybot status', 'is pybot running', 'pybot'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_status',
    exactOnly: true,
  },
  {
    id: 'pybot_activate',
    examples: ['pybot activate Starter Miner', 'pybot run Starter Miner'],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_activate',
    exactOnly: true,
  },
  {
    id: 'pybot_deactivate',
    examples: ['pybot deactivate', 'pybot stop'],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_deactivate',
    exactOnly: true,
  },
  {
    id: 'pybot_test',
    examples: ['pybot test', 'pybot trial', 'pybot dry run'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_test',
    exactOnly: true,
  },
  {
    id: 'pybot_reset_memory',
    examples: ['pybot reset memory', 'pybot clear memory'],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_reset_memory',
    exactOnly: true,
  },
  {
    id: 'pybot_list_scripts',
    examples: ['pybot list scripts', 'pybot scripts'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_list_scripts',
    exactOnly: true,
  },
  {
    id: 'pybot_log',
    examples: ['pybot log', 'pybot console'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_log',
    exactOnly: true,
  },
];
