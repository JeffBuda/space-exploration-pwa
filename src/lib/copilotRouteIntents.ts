/**
 * Route-plumbing intent definitions for the Ship Co-Pilot catalog: saving the
 * plotted route and loading a saved one back. Plain data with the same shape as
 * `copilotIntentCatalog`'s entries; the catalog spreads these in, so this file
 * needs no import from the catalog.
 */
export const ROUTE_INTENTS = [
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
] as const;
