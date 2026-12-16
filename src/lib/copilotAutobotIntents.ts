/**
 * AutoBot intents: launching a charter, changing its standing orders, controlling it and asking for
 * its status. Pure data merged into the catalog's `INTENTS`. Each one is reached only through
 * `copilotAutobotParser`, which claims every line with the word "autobot". They are `exactOnly`, so
 * the classifier never ranks them and none can change how another sentence is read.
 */
import type { IntentDefinition } from './copilotIntentCatalogContracts';

export const AUTOBOT_INTENTS: readonly IntentDefinition[] = [
  {
    id: 'autobot_launch',
    examples: [
      'autobot survey {quantity} systems',
      'autobot scan system',
      'autobot scan planets',
      'autobot route to {destination} and scan',
    ],
    aliases: [],
    optionalSlots: ['quantity', 'destination'],
    readOnly: false,
    commandKind: 'autobot_launch',
    exactOnly: true,
  },
  {
    id: 'autobot_orders',
    examples: [
      'autobot keep {quantity} energy',
      'autobot stop on safe',
      'autobot bodies planets only',
      'autobot skip system scan',
    ],
    aliases: [],
    optionalSlots: ['quantity'],
    readOnly: false,
    commandKind: 'autobot_orders',
    exactOnly: true,
  },
  {
    id: 'autobot_control',
    examples: ['autobot pause', 'autobot hold', 'autobot resume', 'autobot stop'],
    aliases: [],
    readOnly: false,
    commandKind: 'autobot_control',
    exactOnly: true,
  },
  {
    id: 'autobot_status',
    examples: ['autobot status', 'is autobot running'],
    aliases: [],
    readOnly: true,
    commandKind: 'autobot_status',
    exactOnly: true,
  },
];
