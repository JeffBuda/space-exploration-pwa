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
  {
    id: 'continue_after_pirate_loss',
    examples: ['continue', 'acknowledge', 'ok', 'okay', 'resume'],
    aliases: ['continue', 'acknowledge', 'resume'],
    readOnly: false,
    commandKind: 'continue',
    phaseHints: ['PIRATE_LOSS'],
  },
] as const;
