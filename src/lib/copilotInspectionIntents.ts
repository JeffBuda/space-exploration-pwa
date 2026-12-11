/**
 * Read-only inspection intents: what the player may ask about a system or body. Pure data, merged
 * into the catalog's `INTENTS`. Each intent answers through `copilotInspectionParser`, and every
 * one is read-only, so it never proposes a change.
 */
/** Fields shared by every location-scoped inspection intent: no aliases, a location slot, read-only. */
const inspectionIntentBase = {
  aliases: [],
  optionalSlots: ['location'],
  readOnly: true,
  commandKind: 'inspect',
} as const;

/** Fields for the single body-scoped inspection intent. */
const bodyIntentBase = {
  aliases: [],
  requiredSlots: ['body'],
  readOnly: true,
  commandKind: 'inspect_body',
} as const;

export const INSPECTION_INTENTS = [
  {
    id: 'inspect_planets',
    examples: [
      'what planets are here',
      'what planets are in {location}',
      'what planets are at {location}',
      'what bodies are here',
    ],
    ...inspectionIntentBase,
  },
  {
    id: 'inspect_base',
    examples: [
      'is there a space base here',
      'is there a space base at {location}',
      'is there a base at {location}',
    ],
    ...inspectionIntentBase,
  },
  {
    id: 'inspect_contracts',
    examples: [
      'what contracts are available here',
      'what contracts are available at {location}',
      'what jobs are available here',
    ],
    ...inspectionIntentBase,
  },
  {
    id: 'inspect_market',
    examples: [
      'what elements are for sale',
      'what elements are for sale here',
      'what elements are for sale at {location}',
    ],
    ...inspectionIntentBase,
  },
  {
    id: 'inspect_body',
    examples: ['tell me about {body}', 'what do we know about {body}'],
    ...bodyIntentBase,
  },
] as const;
