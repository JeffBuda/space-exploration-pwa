/**
 * AutoPylot (`pybot`) intents: status, memory dump, activate/run/script, pause, resume,
 * abort/deactivate, test (read-only trial), reset memory, list scripts, and log.
 * Pure data merged into the catalog's `INTENTS`. Each one is reached only through
 * `copilotPybotParser`, which claims every line with "autopylot" or "pybot". They are
 * `exactOnly`, so the classifier never ranks them and none can change how another sentence is read.
 */
import type { IntentDefinition } from './copilotIntentCatalogContracts';

export const PYBOT_INTENTS: readonly IntentDefinition[] = [
  {
    id: 'pybot_status',
    examples: ['autopylot status', 'pybot status', 'is autopylot running', 'autopylot'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_status',
    exactOnly: true,
  },
  {
    id: 'pybot_dump',
    examples: ['autopylot dump', 'pybot dump', 'autopylot memory'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_dump',
    exactOnly: true,
  },
  {
    id: 'pybot_activate',
    examples: [
      'autopylot run',
      'autopylot script AutoBot Survey Charter',
      'pybot activate Auto-Miner & Port Seller',
    ],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_activate',
    exactOnly: true,
  },
  {
    id: 'pybot_launch_charter',
    examples: [
      'autopylot survey 3 systems',
      'autobot scan system',
      'autobot scan planets',
      'autobot route to Alpha Centauri and scan',
    ],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_launch_charter',
    exactOnly: true,
  },
  {
    id: 'pybot_orders',
    examples: [
      'autopylot keep 25 energy',
      'autobot max hops 12',
      'autobot stop on safe',
      'autobot d100 on',
    ],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_orders',
    exactOnly: true,
  },
  {
    id: 'pybot_pause',
    examples: ['autopylot pause', 'pause autopylot', 'pybot pause'],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_pause',
    exactOnly: true,
  },
  {
    id: 'pybot_resume',
    examples: ['autopylot resume', 'resume autopylot', 'pybot resume'],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_resume',
    exactOnly: true,
  },
  {
    id: 'pybot_deactivate',
    examples: ['autopylot quit', 'autopylot abort', 'pybot deactivate', 'autopylot stop'],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_deactivate',
    exactOnly: true,
  },
  {
    id: 'pybot_test',
    examples: ['autopylot test', 'pybot test', 'autopylot trial', 'pybot dry run'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_test',
    exactOnly: true,
  },
  {
    id: 'pybot_reset_memory',
    examples: ['autopylot reset memory', 'pybot reset memory', 'pybot clear memory'],
    aliases: [],
    readOnly: false,
    commandKind: 'pybot_reset_memory',
    exactOnly: true,
  },
  {
    id: 'pybot_list_scripts',
    examples: ['autopylot scripts', 'pybot scripts', 'pybot list scripts'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_list_scripts',
    exactOnly: true,
  },
  {
    id: 'pybot_log',
    examples: ['autopylot log', 'pybot log', 'autopylot console'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_log',
    exactOnly: true,
  },
  {
    id: 'pybot_help',
    examples: ['autopylot help', 'help autopylot', 'how does autopylot work'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_help',
    exactOnly: true,
  },
  {
    id: 'pybot_open',
    examples: ['autopylot edit', 'open autopylot', 'show autopylot tab'],
    aliases: [],
    readOnly: true,
    commandKind: 'pybot_open',
    exactOnly: true,
  },
];
