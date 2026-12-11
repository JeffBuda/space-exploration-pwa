/**
 * Local-inspection intent definitions for the Ship Co-Pilot catalog: listing the
 * bodies of the current system, inspecting one body, and asking what can be mined
 * here. Plain data with the same shape as `copilotIntentCatalog`'s entries; the
 * catalog spreads these in and annotates the combined list, so this file needs no
 * import from the catalog. All three are read-only: they can be asked as questions
 * and never propose a change.
 */

export const LOCAL_INTENTS = [
  {
    id: 'list_local_bodies',
    examples: [
      "what's here",
      'what is here',
      'what is at this system',
      "what's in this system",
      'what planets are here',
      'what bodies are here',
      'list bodies',
      'list planets',
    ],
    aliases: ["what's here", 'what is here', 'what bodies are here', 'list bodies', 'list planets'],
    readOnly: true,
    commandKind: 'local_bodies',
    phaseHints: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME', 'ORBITING_BODY', 'LANDED_MINING'],
  },
  {
    id: 'inspect_body',
    examples: ['tell me about {body}', 'inspect {body}', 'info on {body}'],
    aliases: ['inspect', 'info on'],
    requiredSlots: ['body'],
    readOnly: true,
    commandKind: 'body_info',
  },
  {
    id: 'check_minables_here',
    examples: [
      'what can i mine here',
      'what can i mine',
      'what elements can i mine here',
      'what resources are here',
      'what elements are here',
      'available elements',
    ],
    aliases: ['what can i mine here', 'what resources are here', 'available elements'],
    readOnly: true,
    commandKind: 'minables_here',
    phaseHints: [
      'LANDED_MINING',
      'ORBITING_BODY',
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
      'SPACEPORT_MARKET',
    ],
  },
] as const;
