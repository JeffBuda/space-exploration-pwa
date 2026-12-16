/**
 * The reference of everything a player can type to StarBot. It is the single source for three
 * things: the table in `docs/starbot/COMMANDS.md`, the behavior test that runs every phrase
 * through the real parser and session, and the coverage test that fails when a verb phrase,
 * catalog intent or whole-line command has no entry here.
 */
import { AUTOBOT_ENTRIES } from './referenceAutobot';
import { FLIGHT_ENTRIES } from './referenceGame';
import { INFO_ENTRIES } from './referenceInfo';
import { SHIP_ENTRIES } from './referenceShip';
import { SURFACE_ENTRIES } from './referenceSurface';
import { TALK_ENTRIES } from './referenceTalk';
import type { ReferenceEntry, UnsupportedPhrase } from './referenceTypes';

export const REFERENCE_ENTRIES: readonly ReferenceEntry[] = [
  ...SHIP_ENTRIES,
  ...FLIGHT_ENTRIES,
  ...SURFACE_ENTRIES,
  ...INFO_ENTRIES,
  ...AUTOBOT_ENTRIES,
  ...TALK_ENTRIES,
];

/**
 * Phrases the catalog or a player may expect to work, which StarBot does not turn into a command.
 * The test fails when one starts to work, so it moves into an entry above.
 */
export const UNSUPPORTED_PHRASES: readonly UnsupportedPhrase[] = [
  {
    input: 'job board',
    scenario: 'board',
    why: 'a catalog alias for list contracts that is not parsed',
  },
  {
    input: 'what jobs are available here',
    scenario: 'board',
    why: 'a catalog example of "contracts of a system" that is not parsed',
  },
  {
    input: 'select body Earth',
    scenario: 'base',
    why: 'a catalog example of "orbit a body" that is not parsed',
  },
];
