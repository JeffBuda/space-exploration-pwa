/**
 * Element-price intent data for the Ship Co-Pilot catalog: "what does iron
 * cost?". Read-only — the planner quotes live Bid/Ask only at the Spaceport
 * Market. Spliced into `INTENTS` by `copilotIntentCatalog`.
 */

export const PRICE_INTENTS = [
  {
    id: 'element_price',
    examples: [
      'what does {element} cost',
      'price of {element}',
      'how much is {element} worth',
      'what does {element} cost at {location}',
    ],
    aliases: [],
    requiredSlots: ['element'],
    optionalSlots: ['location'],
    readOnly: true,
    commandKind: 'element_price',
    phaseHints: ['SPACEPORT_MARKET'],
  },
] as const;
