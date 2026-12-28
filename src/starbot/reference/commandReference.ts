import { AUTOPYLOT_ENTRIES } from './referenceAutopylot';
import { FLIGHT_ENTRIES } from './referenceGame';
import { DEBUG_ENTRIES } from './referenceDebug';
import { HACK_ENTRIES } from './referenceHacks';
import { INFO_ENTRIES } from './referenceInfo';
import { SHIP_ENTRIES } from './referenceShip';
import { SURFACE_ENTRIES } from './referenceSurface';
import { TALK_ENTRIES } from './referenceTalk';
import type { ReferenceEntry, UnsupportedPhrase } from './referenceTypes';

export const REFERENCE_ENTRIES: readonly ReferenceEntry[] = [
  ...SHIP_ENTRIES,
  ...FLIGHT_ENTRIES,
  ...SURFACE_ENTRIES,
  ...HACK_ENTRIES,
  ...INFO_ENTRIES,
  ...AUTOPYLOT_ENTRIES,
  ...TALK_ENTRIES,
  ...DEBUG_ENTRIES,
];

/** The test fails once one of these works, so it moves into an entry. */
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
  {
    input: 'when does mining finish',
    scenario: 'landed',
    why: 'no command reports when a running timer ends, so StarBot says it cannot answer',
  },
  {
    input: 'when can i afford a probe',
    scenario: 'market',
    why: 'a timing question about the future; StarBot only answers what the game already records',
  },
  {
    input: 'when is contract 1 due',
    scenario: 'delivery',
    why: 'a contract named by number is not read as a timing question; ask "when is my contract due"',
  },
  {
    input: 'tell me when we arrive',
    scenario: 'flying',
    why: 'an order to wait for something, which StarBot never accepts; ask "when will we arrive"',
  },
];
