import type { HackCommand } from './copilotHackTypes';

/**
 * Tester commands of the Ship Co-Pilot. Every one starts with the word `debug`: reads of the whole
 * sector (fog of war does not apply) and one teleport of the ship.
 */
export type DebugCommand =
  | { readonly kind: 'debug_help' }
  | { readonly kind: 'debug_freighters' }
  | { readonly kind: 'debug_colonies' }
  | { readonly kind: 'debug_find_element'; readonly symbol: string }
  | { readonly kind: 'debug_move'; readonly placeId: string };

/** The commands the core tables do not hold: the freighter hacks and the debug tools. */
export type ToolCommand = HackCommand | DebugCommand;
