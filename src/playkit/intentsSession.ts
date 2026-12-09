/** Intents for the run itself: install, pirate and minigame outcomes, victory. */

import { speak } from './sanitizer';
import { inPhase } from './legalRules';
import type { LedgerEntry } from './types';

type SessionKey =
  | 'COMPLETE_INSTALL'
  | 'ACKNOWLEDGE_PIRATE_LOSS'
  | 'MINIGAME_ASSIST'
  | 'PIRATE_BREACH'
  | 'CONTINUE_ENDLESS_MODE'
  | 'RESET_NEW_RUN'
  | 'ACK_DISCOVERY';

export const SESSION_INTENTS: Readonly<Record<SessionKey, LedgerEntry>> = {
  COMPLETE_INSTALL: {
    name: 'Install',
    risk: 'navigate',
    examples: ['install', 'begin mission'],
    speechTemplate: () => speak('Install the ship software and start the mission.'),
    legal: (obs) => inPhase(obs, 'INSTALL_GATE'),
    plan: (_obs, args) =>
      args.isStandalone === true && typeof args.existingRun === 'boolean'
        ? [
            {
              type: 'COMPLETE_INSTALL',
              payload: { isStandalone: true, existingRun: args.existingRun },
            },
          ]
        : [],
  },
  ACKNOWLEDGE_PIRATE_LOSS: {
    name: 'Pay toll',
    risk: 'navigate',
    examples: ['pay the toll', 'pay toll'],
    speechTemplate: () => speak('Pay the pirate toll and resume the trip.'),
    legal: (obs) => inPhase(obs, 'PIRATE_LOSS'),
    plan: (obs) =>
      inPhase(obs, 'PIRATE_LOSS')
        ? [
            {
              type: 'ACKNOWLEDGE_PIRATE_LOSS',
              payload: { destinationHasSpaceport: obs.destinationHasSpaceport },
            },
          ]
        : [],
  },
  ACK_DISCOVERY: {
    name: 'Close discovery card',
    risk: 'navigate',
    examples: ['close discovery card', 'dismiss discovery'],
    speechTemplate: () => speak('Close the new element discovery card.'),
    legal: (obs) => obs.pendingDiscovery,
    plan: (obs) => (obs.pendingDiscovery ? [{ type: 'ACK_DISCOVERY' }] : []),
  },
  MINIGAME_ASSIST: {
    name: 'Assist',
    risk: 'risky',
    examples: ['assist', 'use assist', 'take the assist'],
    speechTemplate: () => speak('Take the assist. A dice roll decides the run.'),
    legal: (obs) => obs.activeMinigame !== null,
    plan: (obs) => (obs.activeMinigame !== null ? [{ type: 'MINIGAME_ASSIST' }] : []),
  },
  PIRATE_BREACH: {
    name: 'Abandon',
    risk: 'risky',
    examples: ['abandon run', 'give up', 'yield'],
    speechTemplate: () => speak('Abandon the run and take the loss.'),
    legal: (obs) => obs.activeMinigame !== null || inPhase(obs, 'PIRATE_ENCOUNTER'),
    plan: () => [{ type: 'PIRATE_BREACH' }],
  },
  CONTINUE_ENDLESS_MODE: {
    name: 'Continue endless',
    risk: 'navigate',
    examples: ['continue endless', 'keep playing'],
    speechTemplate: () => speak('Keep playing in endless mode.'),
    legal: (obs) => inPhase(obs, 'CODEX_VICTORY'),
    plan: () => [{ type: 'CONTINUE_ENDLESS_MODE' }],
  },
  RESET_NEW_RUN: {
    name: 'New run',
    risk: 'risky',
    examples: ['new run', 'start over'],
    speechTemplate: () => speak('Erase this run and start a new one.'),
    legal: (obs) => inPhase(obs, 'CODEX_VICTORY'),
    plan: () => [{ type: 'RESET_NEW_RUN' }],
  },
};
