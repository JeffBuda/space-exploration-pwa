/**
 * Structured semantic intent catalog for the Ship Co-Pilot.
 *
 * The catalog separates intent identity from surface wording. Every intent has
 * a stable id, natural-language examples, entity slots, aliases, phase hints,
 * and a mapping to exactly one existing canonical command kind. It is pure
 * declarative data: it never parses, plans, or dispatches, and it never
 * duplicates planner rules. `parseCopilotCommand` plus the planners remain the
 * source of truth for what a command does against live state; this catalog only
 * documents how a player may ask for it.
 *
 * `readOnly` marks intents that can never propose an engine mutation. Phase
 * hints are ranking signals only — the planner for the current phase decides
 * what is legal.
 */

import { EXACT_INTENTS } from './copilotExactCommands';
import { LOCAL_INTENTS } from './copilotLocalIntents';
import { PRICE_INTENTS } from './copilotPriceIntents';
import { PHASE_INTENTS } from './copilotPhaseIntents';
import type { CopilotCommand } from './copilotTypes';
import {
  CONTRACT_INTENTS,
  SLOT_ENTITY_TYPE,
  type IntentDefinition,
  type SemanticIntentId,
} from './copilotIntentCatalogContracts';
import { INSPECTION_INTENTS } from './copilotInspectionIntents';
import { PROBE_INTENTS } from './copilotProbeIntents';

export type { IntentDefinition, SemanticIntentId };

const CORE: readonly IntentDefinition[] = [
  {
    id: 'navigate_to',
    examples: [
      'go to {destination}',
      'head to {destination}',
      'travel to {destination}',
      'fly to {destination}',
      'take me to {destination}',
      "i'd like to visit {destination}",
      "let's make {destination} our next stop",
      'can we head over to {destination}',
    ],
    aliases: ['navigate', 'travel', 'visit', 'head to', 'go to'],
    requiredSlots: ['destination'],
    readOnly: false,
    commandKind: 'select',
    phaseHints: ['STAR_SYSTEM_HUB'],
  },
  {
    id: 'deselect_route',
    examples: [
      'deselect',
      'deselect {destination}',
      'remove {destination} from the route',
      'unselect {destination}',
    ],
    aliases: ['deselect', 'unselect', 'drop'],
    optionalSlots: ['destination'],
    readOnly: false,
    commandKind: 'deselect',
    phaseHints: ['STAR_SYSTEM_HUB'],
  },
  {
    id: 'inspect_location',
    examples: [
      'tell me about {location}',
      'what is at {location}',
      'show me information about {location}',
      'what do we know about {location}',
      'how far away is {location}',
      'is there a spaceport at {location}',
    ],
    aliases: ['inspect', 'look up', 'telemetry', 'check out'],
    requiredSlots: ['location'],
    readOnly: true,
    commandKind: 'info',
  },
  {
    id: 'check_status',
    examples: ['status', 'check my status', 'how is the ship', 'ship status'],
    aliases: ['status'],
    readOnly: true,
    commandKind: 'status',
  },
  {
    id: 'check_location',
    examples: ['where am i', 'where are we', 'what system is this', 'check my location'],
    aliases: ['where', 'location'],
    readOnly: true,
    commandKind: 'where',
  },
  {
    id: 'check_cargo',
    examples: ['cargo', 'what is in my cargo hold', 'check cargo', 'show my inventory'],
    aliases: ['cargo', 'inventory'],
    readOnly: true,
    commandKind: 'cargo',
  },
  {
    id: 'check_energy',
    examples: ['energy', 'how much energy do i have', 'check my energy', 'am i low on energy'],
    aliases: ['energy', 'power', 'charge'],
    readOnly: true,
    commandKind: 'energy',
  },
  {
    id: 'check_probes',
    examples: ['probes', 'how many probes do i have', 'check probe inventory', 'probe count'],
    aliases: ['probes', 'probe count'],
    readOnly: true,
    commandKind: 'probes',
  },
  {
    id: 'check_codex',
    examples: ['codex', 'what is in the codex', 'check codex'],
    aliases: ['codex'],
    readOnly: true,
    commandKind: 'codex',
  },
  {
    id: 'check_objectives',
    examples: ['goals', 'what are my objectives', 'check my goals', 'show achievements'],
    aliases: ['goals', 'goal', 'achievements', 'objectives'],
    readOnly: true,
    commandKind: 'goals',
  },
  {
    id: 'check_help',
    examples: [
      'help',
      'what commands can i use',
      'list commands',
      'what can you do',
      'help me',
      'help navigation',
      'help mining',
      'help market',
      'help probes',
      'help contracts',
      'help all',
      'list all commands',
    ],
    aliases: ['help', 'commands'],
    readOnly: true,
    commandKind: 'help',
  },
  {
    id: 'export_transcript',
    examples: ['export', 'copy this chat', 'copy the chat log', 'copy our conversation'],
    aliases: ['export', 'copy'],
    readOnly: true,
    commandKind: 'export',
  },
  {
    id: 'download_transcript',
    examples: ['download transcript', 'export --file', 'save transcript to file'],
    aliases: ['download', 'save'],
    readOnly: true,
    commandKind: 'export_file',
  },
  {
    id: 'scan_current_area',
    examples: ['scan', 'scan the system', 'scan this system', 'accelerate the scan'],
    aliases: ['scan'],
    readOnly: false,
    commandKind: 'scan',
    phaseHints: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME', 'ORBITING_BODY'],
  },
  {
    id: 'scan_frontier',
    examples: ['scan frontier', 'scan frontier {destination}'],
    aliases: ['scan frontier'],
    // Required (not optional) so the resolved system entity outranks the bare
    // "scan" intent; the bare "scan frontier" still resolves through the verb.
    requiredSlots: ['destination'],
    readOnly: false,
    commandKind: 'scan_frontier',
    phaseHints: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'],
  },
  {
    id: 'orbit_body',
    examples: ['orbit {body}', 'orbit earth', 'select body {body}', 'fly to orbit {body}'],
    aliases: ['orbit'],
    requiredSlots: ['body'],
    readOnly: false,
    commandKind: 'orbit',
    phaseHints: ['STAR_SYSTEM_HUB'],
  },
  {
    id: 'land_on_body',
    examples: ['land', 'begin descent', 'land on this body', 'touch down'],
    aliases: ['land', 'descend'],
    readOnly: false,
    commandKind: 'land',
    phaseHints: ['ORBITING_BODY'],
  },
  {
    id: 'take_off',
    examples: ['take off', 'lift off', 'launch from the surface', 'return to orbit'],
    aliases: ['takeoff', 'take off', 'lift off'],
    readOnly: false,
    commandKind: 'takeoff',
    phaseHints: ['LANDED_MINING'],
  },
  {
    id: 'mine_element',
    examples: ['mine {element}', 'mine iron', 'extract {element}', 'start mining'],
    aliases: ['mine', 'extract'],
    requiredSlots: ['element'],
    readOnly: false,
    commandKind: 'mine',
    phaseHints: ['LANDED_MINING'],
  },
  {
    id: 'enter_spaceport',
    examples: ['port', 'spaceport', 'dock', 'enter spaceport'],
    aliases: ['port', 'spaceport', 'dock'],
    readOnly: false,
    commandKind: 'port',
    phaseHints: ['STAR_SYSTEM_HUB'],
  },
  {
    id: 'enter_market',
    examples: ['market', 'open the market', 'go to market'],
    aliases: ['market'],
    readOnly: false,
    commandKind: 'market',
    phaseHints: ['SPACEPORT_WELCOME'],
  },
  {
    id: 'buy_resource',
    examples: ['buy {element}', 'buy {quantity} {element}', 'buy 3 iron', 'purchase carbon'],
    aliases: ['buy', 'purchase'],
    requiredSlots: ['element'],
    optionalSlots: ['quantity'],
    readOnly: false,
    commandKind: 'buy',
    phaseHints: ['SPACEPORT_MARKET'],
  },
  {
    id: 'sell_resource',
    examples: ['sell {element}', 'sell {quantity} {element}', 'sell 2 fe'],
    aliases: ['sell'],
    requiredSlots: ['element'],
    optionalSlots: ['quantity'],
    readOnly: false,
    commandKind: 'sell',
    phaseHints: ['SPACEPORT_MARKET'],
  },
  {
    id: 'buy_probes',
    examples: ['buy {tier} probes', 'buy {quantity} {tier} probes', 'buy 2 recon probes'],
    aliases: ['buy probes'],
    requiredSlots: ['tier'],
    optionalSlots: ['quantity'],
    readOnly: false,
    commandKind: 'buy_probe',
    phaseHints: ['SPACEPORT_MARKET'],
  },
  {
    id: 'launch_probe',
    examples: ['launch {tier} probe {direction}', 'probe recon NE', 'launch survey probe east'],
    aliases: ['launch probe', 'probe'],
    requiredSlots: ['tier', 'direction'],
    readOnly: false,
    commandKind: 'probe',
    phaseHints: ['ORBITING_BODY'],
  },
  {
    id: 'engage_warp',
    examples: ['warp', 'engage warp', 'depart'],
    aliases: ['warp', 'engage', 'depart'],
    readOnly: false,
    commandKind: 'warp',
    phaseHints: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'],
  },
  {
    id: 'abort_current_action',
    examples: ['abort', 'abort landing', 'give up', 'abandon run'],
    aliases: ['abort', 'give up', 'abandon run'],
    readOnly: false,
    commandKind: 'abort',
    phaseHints: ['IN_TRANSIT', 'MINIGAME'],
  },
  {
    id: 'route_undo',
    examples: ['undo', 'remove the last stop', 'undo the last route stop'],
    aliases: ['undo', 'remove last'],
    readOnly: false,
    commandKind: 'undo',
    phaseHints: ['STAR_SYSTEM_HUB'],
  },
  {
    id: 'route_clear',
    examples: ['clear route', 'reset route', 'clear the route'],
    aliases: ['clear route', 'reset route'],
    readOnly: false,
    commandKind: 'clear_route',
    phaseHints: ['STAR_SYSTEM_HUB'],
  },
  ...CONTRACT_INTENTS,
  {
    id: 'route_save',
    examples: ['save route', 'store route', 'save the current route'],
    aliases: ['save route', 'store route'],
    readOnly: false,
    commandKind: 'save_route',
    phaseHints: ['STAR_SYSTEM_HUB'],
  },
  {
    id: 'route_load',
    examples: ['load route', 'load saved course'],
    aliases: ['load route', 'load saved course'],
    readOnly: false,
    commandKind: 'load_route',
    phaseHints: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'],
  },
];

/**
 * Every `requiredSlot` (and `optionalSlot`) must map to an entity type in `SLOT_ENTITY_TYPE`.
 * Throws on the first offender, so a catalog typo fails at startup instead of being waived.
 */
export function validateIntentSlots(intents: readonly IntentDefinition[]): void {
  for (const intent of intents) {
    const slots = [...(intent.requiredSlots ?? []), ...(intent.optionalSlots ?? [])];
    for (const slot of slots) {
      if (!SLOT_ENTITY_TYPE.has(slot)) {
        throw new Error(
          `Intent "${intent.id}" declares slot "${slot}" with no entity type mapping`
        );
      }
    }
  }
}

/** Every intent: the core catalog plus the phase-plumbing, local and read-only inspection intents. */
export const INTENTS: readonly IntentDefinition[] = [
  ...CORE,
  ...PHASE_INTENTS,
  ...LOCAL_INTENTS,
  ...PRICE_INTENTS,
  ...INSPECTION_INTENTS,
  ...PROBE_INTENTS,
  ...EXACT_INTENTS,
];

validateIntentSlots(INTENTS);

/** All intents keyed by id. */
export const INTENT_BY_ID: ReadonlyMap<string, IntentDefinition> = new Map(
  INTENTS.map((intent) => [intent.id, intent])
);

/** Intents grouped by the command kind they map to. */
export const INTENTS_BY_COMMAND: ReadonlyMap<CopilotCommand['kind'], SemanticIntentId[]> = (() => {
  const grouped = new Map<CopilotCommand['kind'], SemanticIntentId[]>();
  for (const intent of INTENTS) {
    const ids = grouped.get(intent.commandKind);
    if (ids) ids.push(intent.id);
    else grouped.set(intent.commandKind, [intent.id]);
  }
  return grouped;
})();

/** Look up one intent by id. Returns `undefined` for an unknown id. */
export function intentOfId(id: string): IntentDefinition | undefined {
  return INTENT_BY_ID.get(id);
}

/** Every intent that maps to `kind`, in catalog order. */
export function intentsForCommand(kind: CopilotCommand['kind']): readonly IntentDefinition[] {
  return (INTENTS_BY_COMMAND.get(kind) ?? []).flatMap((id) => {
    const intent = INTENT_BY_ID.get(id);
    if (!intent) throw new Error(`catalog is missing intent "${id}"`);
    return [intent];
  });
}

/** Intents that can never propose an engine mutation. */
export function readOnlyIntents(): readonly IntentDefinition[] {
  return INTENTS.filter((intent) => intent.readOnly);
}

/** Intents that may propose an engine mutation and need confirmation. */
export function mutatingIntents(): readonly IntentDefinition[] {
  return INTENTS.filter((intent) => !intent.readOnly);
}

/** The command kinds the catalog covers, in catalog order. */
export function catalogCommandKinds(): readonly CopilotCommand['kind'][] {
  return [...INTENTS_BY_COMMAND.keys()];
}

/** Entity placeholders named in one example, in order of appearance. */
export function exampleSlots(example: string): readonly string[] {
  return [...example.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
}
