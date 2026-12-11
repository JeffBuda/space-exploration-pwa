/**
 * Phase-plumbing intent definitions for the Ship Co-Pilot catalog: starting a run,
 * undocking, returning from orbit, and accepting a pirate toll. Plain data with the
 * same shape as `copilotIntentCatalog`'s entries; the catalog spreads these in and
 * annotates the combined list, so this file needs no import from the catalog.
 */

export const PHASE_INTENTS = [
  {
    id: 'start_run',
    examples: ['start', 'begin', 'start run', 'start game', 'finish install', 'new game'],
    aliases: ['start', 'begin', 'finish install', 'complete install', 'new game'],
    readOnly: false,
    commandKind: 'start',
    phaseHints: ['INSTALL_GATE'],
  },
  {
    id: 'undock_spaceport',
    examples: ['undock', 'leave spaceport', 'leave port', 'depart spaceport', 'exit spaceport'],
    aliases: ['undock', 'leave spaceport', 'leave port', 'depart spaceport', 'exit spaceport'],
    readOnly: false,
    commandKind: 'undock',
    phaseHints: ['SPACEPORT_WELCOME', 'SPACEPORT_MARKET', 'SPACEPORT_JOB_BOARD'],
  },
  {
    id: 'back_to_system',
    examples: ['back', 'back to system', 'return to system', 'leave orbit', 'exit orbit'],
    aliases: ['back', 'back to system', 'return to system', 'leave orbit', 'exit orbit'],
    readOnly: false,
    commandKind: 'back',
    phaseHints: ['ORBITING_BODY'],
  },
  // 'accelerate' / 'fast forward' are aliases only, never examples: as examples they
  // would tie with scan's 'accelerate the scan' example and stall as ambiguous.
  {
    id: 'advance_time',
    examples: [
      'wait',
      'wait for energy',
      'wait for recharge',
      'recharge',
      'advance time',
      'wait {seconds} seconds',
      'wait {minutes} minutes',
    ],
    aliases: [
      'wait',
      'wait for energy',
      'wait for recharge',
      'recharge',
      'accelerate',
      'fast forward',
      'advance time',
    ],
    optionalSlots: ['seconds', 'minutes'],
    readOnly: false,
    commandKind: 'wait',
    phaseHints: [
      'IN_TRANSIT',
      'ORBITING_BODY',
      'LANDING_APPROACH',
      'LANDED_MINING',
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
      'SPACEPORT_MARKET',
    ],
  },
  {
    id: 'continue_after_pirate_loss',
    examples: ['continue', 'acknowledge', 'ok', 'okay', 'resume'],
    aliases: ['continue', 'acknowledge', 'resume'],
    readOnly: false,
    commandKind: 'continue',
    phaseHints: ['PIRATE_LOSS'],
  },
  {
    id: 'minigame_assist',
    examples: [
      'roll',
      'roll d100',
      'd100',
      'take the d100 assist',
      'take the d100',
      'assist',
      'minigame assist',
      'auto resolve',
    ],
    aliases: [
      'roll',
      'roll d100',
      'd100',
      'take d100 assist',
      'take d100',
      'assist',
      'minigame assist',
      'auto resolve',
    ],
    readOnly: false,
    commandKind: 'roll',
    phaseHints: ['MINIGAME'],
  },
] as const;
