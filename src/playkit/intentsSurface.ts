/** Intents for bodies: orbit, scan, landing, and mining. */

import type { GameAction } from '@/engine/gameStateMachine.types';
import { labelArg, strArg, type Args } from './intentArgs';
import { bodyById, inPhase, selectedBody } from './legalRules';
import { speak } from './sanitizer';
import type { LedgerEntry, Observation } from './types';

type SurfaceKey =
  | 'SELECT_BODY'
  | 'START_OR_ADVANCE_SCAN'
  | 'APPROACH_LANDING'
  | 'BACK_TO_SYSTEM'
  | 'SELECT_MINING_ELEMENT'
  | 'TAKE_OFF'
  | 'ESTABLISH_COLONY'
  | 'FINISH_COLONY'
  | 'REMOVE_COLONY';

const canPickBody = (obs: Observation): boolean =>
  inPhase(obs, 'STAR_SYSTEM_HUB') && obs.bodies.length > 0;

function bodyPlan(
  type: 'SELECT_BODY' | 'START_OR_ADVANCE_SCAN',
  obs: Observation,
  args: Args
): readonly GameAction[] {
  const body = bodyById(obs, strArg(args, 'bodyId'));
  return body ? [{ type, payload: { bodyId: body.id } }] : [];
}

function mineablePlan(obs: Observation, args: Args): readonly GameAction[] {
  const elementSymbol = strArg(args, 'elementSymbol');
  const minable = selectedBody(obs)?.minableElements ?? [];
  if (!inPhase(obs, 'LANDED_MINING') || elementSymbol === undefined) return [];
  return minable.includes(elementSymbol)
    ? [{ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol } }]
    : [];
}

export const SURFACE_INTENTS: Readonly<Record<SurfaceKey, LedgerEntry>> = {
  SELECT_BODY: {
    name: 'Orbit',
    risk: 'navigate',
    examples: ['orbit <body>', 'fly to <body>'],
    speechTemplate: (args) => speak(`Orbit ${labelArg(args, 'that body')}.`),
    legal: canPickBody,
    plan: (obs, args) => (canPickBody(obs) ? bodyPlan('SELECT_BODY', obs, args) : []),
  },
  START_OR_ADVANCE_SCAN: {
    name: 'Scan body',
    risk: 'navigate',
    examples: ['scan body <body>'],
    speechTemplate: (args) => speak(`Scan ${labelArg(args, 'that body')}.`),
    legal: (obs) => (canPickBody(obs) || inPhase(obs, 'ORBITING_BODY')) && obs.bodies.length > 0,
    plan: (obs, args) => bodyPlan('START_OR_ADVANCE_SCAN', obs, args),
  },
  APPROACH_LANDING: {
    name: 'Land',
    risk: 'navigate',
    examples: ['land', 'land on <body>'],
    speechTemplate: () => speak('Begin landing on the selected body.'),
    legal: (obs) => inPhase(obs, 'ORBITING_BODY') && selectedBody(obs)?.scanned === true,
    plan: (obs) =>
      inPhase(obs, 'ORBITING_BODY') && selectedBody(obs)?.scanned === true
        ? [{ type: 'APPROACH_LANDING' }]
        : [],
  },
  BACK_TO_SYSTEM: {
    name: 'Back to system',
    risk: 'navigate',
    examples: ['back to system', 'leave orbit'],
    speechTemplate: () => speak('Return to the star system screen.'),
    legal: (obs) => inPhase(obs, 'ORBITING_BODY'),
    plan: () => [{ type: 'BACK_TO_SYSTEM' }],
  },
  SELECT_MINING_ELEMENT: {
    name: 'Mine',
    risk: 'navigate',
    examples: ['mine <symbol>'],
    speechTemplate: (args) => speak(`Mine ${strArg(args, 'elementSymbol') ?? 'that element'}.`),
    legal: (obs) =>
      inPhase(obs, 'LANDED_MINING') && (selectedBody(obs)?.minableElements.length ?? 0) > 0,
    plan: mineablePlan,
  },
  TAKE_OFF: {
    name: 'Take off',
    risk: 'navigate',
    examples: ['take off'],
    speechTemplate: () => speak('Lift off and return to orbit.'),
    legal: (obs) => inPhase(obs, 'LANDED_MINING'),
    plan: () => [{ type: 'TAKE_OFF' }],
  },
  ESTABLISH_COLONY: {
    name: 'Establish mining colony',
    risk: 'spend',
    examples: ['establish colony'],
    speechTemplate: () => speak('Establish a mining colony on this body.'),
    legal: (obs) => inPhase(obs, 'ORBITING_BODY') && selectedBody(obs) !== undefined,
    plan: (obs) => {
      const body = selectedBody(obs);
      return body ? [{ type: 'ESTABLISH_COLONY', payload: { bodyId: body.id } }] : [];
    },
  },
  FINISH_COLONY: {
    name: 'Finish colony',
    risk: 'navigate',
    examples: ['finish colony'],
    speechTemplate: () => speak('Lock in the colony profit share.'),
    legal: (obs) => inPhase(obs, 'ORBITING_BODY') && selectedBody(obs) !== undefined,
    plan: (obs) => {
      const body = selectedBody(obs);
      return body ? [{ type: 'FINISH_COLONY', payload: { bodyId: body.id } }] : [];
    },
  },
  REMOVE_COLONY: {
    name: 'Remove mining colony',
    risk: 'risky',
    examples: ['remove colony'],
    speechTemplate: () => speak('Remove the mining colony, or cancel its build, on this body.'),
    legal: (obs) => inPhase(obs, 'ORBITING_BODY') && selectedBody(obs) !== undefined,
    plan: (obs) => {
      const body = selectedBody(obs);
      return body ? [{ type: 'REMOVE_COLONY', payload: { bodyId: body.id } }] : [];
    },
  },
};
