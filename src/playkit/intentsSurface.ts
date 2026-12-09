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
  | 'ADVANCE_LANDING'
  | 'ABORT_LANDING'
  | 'SELECT_MINING_ELEMENT'
  | 'TAKE_OFF';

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
    plan: () => [{ type: 'APPROACH_LANDING' }],
  },
  BACK_TO_SYSTEM: {
    name: 'Back to system',
    risk: 'navigate',
    examples: ['back to system', 'leave orbit'],
    speechTemplate: () => speak('Return to the star system screen.'),
    legal: (obs) => inPhase(obs, 'ORBITING_BODY'),
    plan: () => [{ type: 'BACK_TO_SYSTEM' }],
  },
  ADVANCE_LANDING: {
    name: 'Touch down',
    risk: 'navigate',
    examples: ['touch down', 'start landing run'],
    speechTemplate: () => speak('Finish the descent and start the landing run.'),
    legal: (obs) => inPhase(obs, 'LANDING_APPROACH') && obs.descentRemainingSeconds <= 0,
    plan: (obs) =>
      inPhase(obs, 'LANDING_APPROACH') && obs.descentRemainingSeconds <= 0
        ? [{ type: 'ADVANCE_LANDING' }]
        : [],
  },
  ABORT_LANDING: {
    name: 'Abort landing',
    risk: 'risky',
    examples: ['abort landing'],
    speechTemplate: () => speak('Abort the descent and return to orbit.'),
    legal: (obs) => inPhase(obs, 'LANDING_APPROACH', 'MINING_PROBE_LANDER'),
    plan: () => [{ type: 'ABORT_LANDING' }],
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
};
