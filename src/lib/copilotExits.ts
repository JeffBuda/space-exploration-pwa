/**
 * The `exits` read: where the ship is (phase plus the sub-state that matters) and
 * every StarBot phrase that moves it out of this phase, with the destination each
 * one reaches. Derived from the same guards the planners use, so an exit is listed
 * only when saying it would really run. The minigame destinations mirror each
 * binding's win/lose `RETURN_TO` phases in `src/minigames/<game>/def.ts`; a held
 * result's destination is previewed through the real reducer instead of guessed.
 */
import { getDeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { MinigameKind } from '@/engine/minigames/minigame.types';
import { lookup } from '@/lib/records';
import {
  applyActions,
  phaseLabel,
  readOnlyPlan,
  selectedBodyOf,
  systemNameOf,
} from './copilotPlanSupport';
import { routeSummaryOf } from './copilotRoutePlanner';
import type { CopilotPlan } from './copilotTypes';

interface ExitOption {
  readonly say: string;
  readonly does: string;
  readonly to: string;
}

/** Where each minigame sends the ship on a win / on a loss (its binding's outcomes). */
const MINIGAME_DESTINATIONS: Readonly<
  Record<
    MinigameKind,
    { readonly win: GameState['gamePhase']; readonly lose: GameState['gamePhase'] }
  >
> = {
  CAPITAL_ENCOUNTER: { win: 'STAR_SYSTEM_HUB', lose: 'STAR_SYSTEM_HUB' },
  CARGO_SNAG: { win: 'SPACEPORT_WELCOME', lose: 'SPACEPORT_WELCOME' },
  CORE_IGNITION: { win: 'STAR_SYSTEM_HUB', lose: 'STAR_SYSTEM_HUB' },
  MINING_PROBE_LANDER: { win: 'LANDED_MINING', lose: 'ORBITING_BODY' },
  ORBITAL_PLANET_SCANR: { win: 'ORBITING_BODY', lose: 'ORBITING_BODY' },
  PASSWORD_HAXR: { win: 'STAR_SYSTEM_HUB', lose: 'SPACEPORT_WELCOME' },
  SIGNAL_JAMMER: { win: 'IN_TRANSIT', lose: 'PIRATE_LOSS' },
  SOLDIERING_CIRCUIT: { win: 'STAR_SYSTEM_HUB', lose: 'STAR_SYSTEM_HUB' },
};

const MINIGAME_TITLES: Readonly<Record<MinigameKind, string>> = {
  CAPITAL_ENCOUNTER: 'Capital Encounter',
  CARGO_SNAG: 'Cargo Snag',
  CORE_IGNITION: 'Core Ignition',
  MINING_PROBE_LANDER: 'Mining Probe Lander',
  ORBITAL_PLANET_SCANR: 'Orbital Planet Scanr',
  PASSWORD_HAXR: 'Password Haxr',
  SIGNAL_JAMMER: 'Pirate Ambush (Signal Jammer)',
  SOLDIERING_CIRCUIT: 'Soldiering',
};

/** Player-facing label of a phase other than the current one, previewed through the reducer. */
function phaseLabelOf(state: GameState, phase: GameState['gamePhase']): string {
  const preview = applyActions({ ...state, gamePhase: phase }, []);
  return phaseLabel(preview);
}

function hasDeliverable(state: GameState): boolean {
  return state.activeContracts.some((contract) => getDeliveryBlocker(state, contract) === null);
}

function warpExit(state: GameState): ExitOption | null {
  const leg = routeSummaryOf(state).legs.at(0);
  if (!leg || leg.energyCost > state.currentEnergy) return null;
  return {
    say: 'warp',
    does: 'fly the first hop of your route',
    to: `transit toward ${leg.toNodeName}`,
  };
}

function hubExits(state: GameState): readonly ExitOption[] {
  const exits: ExitOption[] = [];
  const warp = warpExit(state);
  if (warp) exits.push(warp);
  if (lookup(state.universeNodes, state.currentLocationId)?.hasSpaceport)
    exits.push({ say: 'port', does: 'dock at the spaceport', to: 'the spaceport' });
  exits.push({ say: 'orbit <body>', does: 'fly to orbit a body here', to: 'orbit' });
  if (!state.scannedSystemIds.includes(state.currentLocationId))
    exits.push({
      say: 'scan',
      does: 'scan this system and chart its lanes',
      to: 'stays here, chart revealed',
    });
  if (hasDeliverable(state))
    exits.push({
      say: 'complete delivery',
      does: 'turn in a contract due here',
      to: 'stays here, paid',
    });
  exits.push({ say: 'wait', does: 'recharge energy to full', to: 'stays here, recharged' });
  return exits;
}

function welcomeExits(state: GameState): readonly ExitOption[] {
  const exits: ExitOption[] = [
    { say: 'market', does: 'open the spaceport market', to: 'the market' },
    { say: 'list contracts', does: 'open the job board', to: 'the job board' },
    { say: 'open bank', does: 'open the spaceport bank', to: 'the bank' },
    { say: 'play cargo snag', does: 'play Cargo Snag', to: 'the Cargo Snag minigame' },
    { say: 'undock', does: 'leave the spaceport', to: 'the star system' },
    { say: 'orbit <body>', does: 'undock and fly to orbit a body here', to: 'orbit' },
  ];
  const warp = warpExit(state);
  if (warp) exits.unshift(warp);
  if (hasDeliverable(state))
    exits.push({
      say: 'complete delivery',
      does: 'turn in a contract due here',
      to: 'stays here, paid',
    });
  return exits;
}

function orbitingExits(state: GameState): readonly ExitOption[] {
  const body = selectedBodyOf(state);
  const scanned = body !== undefined && state.scannedBodyIds.includes(body.id);
  const exits: ExitOption[] = [];
  if (body && !scanned)
    exits.push({
      say: 'scan',
      does: `run the Orbital Planet Scanr on ${body.name}`,
      to: 'the scan minigame',
    });
  if (body && scanned)
    exits.push({ say: 'land', does: `begin landing on ${body.name}`, to: 'the landing minigame' });
  exits.push({ say: 'back', does: 'leave orbit', to: 'the star system' });
  return exits;
}

function minigameExits(state: GameState): readonly ExitOption[] {
  const kind = state.minigames.active?.kind;
  if (state.minigames.pendingResult) {
    const settled = applyActions(state, [{ type: 'MINIGAME_ACKNOWLEDGE_RESULT' }]);
    return [
      {
        say: 'acknowledge result',
        does: 'settle the finished run',
        to: `the ${phaseLabel(settled)} screen`,
      },
    ];
  }
  if (kind === undefined)
    return [{ say: 'roll', does: 'take the d100 assist', to: 'a held result to acknowledge' }];
  const dest = MINIGAME_DESTINATIONS[kind];
  const title = MINIGAME_TITLES[kind];
  return [
    { say: 'roll', does: `take the d100 assist at ${title}`, to: 'a held result to acknowledge' },
    {
      say: 'abort',
      does: `give up ${title} and take the loss`,
      to: `a held loss, then the ${phaseLabelOf(state, dest.lose)} screen`,
    },
  ];
}

function endGameExits(state: GameState): readonly ExitOption[] {
  if (state.endGameOutcome?.outcome === 'BANKRUPTCY')
    return [
      {
        say: 'new run',
        does: 'erase this bankrupt run and start a new one',
        to: 'a new sector at Sol',
      },
    ];
  return [
    {
      say: 'continue endless',
      does: 'keep playing the same sector in Endless Mode',
      to: 'the star system at Sol',
    },
    { say: 'new run', does: 'erase this run and start a new one', to: 'a new sector at Sol' },
  ];
}

/** Every phrase that moves the ship out of its current phase (or settles its sub-state). */
export function exitsFor(state: GameState): readonly ExitOption[] {
  switch (state.gamePhase) {
    case 'INSTALL_GATE':
      return [{ say: 'start', does: 'finish the install and begin the run', to: 'Sol spaceport' }];
    case 'STAR_SYSTEM_HUB':
      return hubExits(state);
    case 'SPACEPORT_WELCOME':
      return welcomeExits(state);
    case 'SPACEPORT_MARKET':
      return [
        { say: 'port', does: 'leave the market', to: 'the spaceport' },
        { say: 'undock', does: 'leave the spaceport', to: 'the star system' },
        {
          say: 'buy <quantity> <element>',
          does: 'buy at the port price',
          to: 'stays here, cargo up',
        },
        { say: 'sell <quantity> <element>', does: 'sell from the hold', to: 'stays here, paid' },
        { say: 'wait', does: 'recharge energy to full', to: 'stays here, recharged' },
      ];
    case 'SPACEPORT_BANK':
      return [
        { say: 'port', does: 'leave the bank', to: 'the spaceport' },
        {
          say: 'loans',
          does: 'see what you owe and what each loan costs to pay off',
          to: 'stays here',
        },
        {
          say: 'take loan <number>',
          does: 'borrow at this port bank',
          to: 'stays here, credits up',
        },
        {
          say: 'payoff loan <number>',
          does: 'settle a loan early in full',
          to: 'stays here, loan closed',
        },
      ];
    case 'SPACEPORT_JOB_BOARD':
      return [
        { say: 'port', does: 'leave the job board', to: 'the spaceport' },
        { say: 'undock', does: 'leave the spaceport', to: 'the star system' },
        {
          say: 'accept contract <number>',
          does: 'take a job and pay its deposit',
          to: 'stays here, contract held',
        },
        ...(hasDeliverable(state)
          ? [
              {
                say: 'complete delivery',
                does: 'turn in a contract due here',
                to: 'stays here, paid',
              },
            ]
          : []),
      ];
    case 'IN_TRANSIT': {
      const hop = state.activeHop;
      return hop
        ? [
            {
              say: 'wait',
              does: `let the warp timer run out (${Math.ceil(hop.remainingSeconds)}s left)`,
              to: 'the destination system — or a pirate ambush minigame',
            },
          ]
        : [];
    }
    case 'PIRATE_LOSS':
      return [{ say: 'continue', does: 'accept the pirate toll', to: 'your transit, resumed' }];
    case 'ORBITING_BODY':
      return orbitingExits(state);
    case 'MINIGAME':
      return minigameExits(state);
    case 'LANDED_MINING': {
      const exits: ExitOption[] = [
        { say: 'take off', does: 'lift off back to orbit', to: 'orbit' },
      ];
      if (state.miningElement)
        exits.unshift({
          say: 'wait',
          does: `finish the ${state.miningElement} extraction cycle`,
          to: 'stays here, cargo up',
        });
      exits.push({
        say: 'mine <element>',
        does: 'mine an element this body offers',
        to: 'stays here, mining',
      });
      return exits;
    }
    case 'END_GAME':
      return endGameExits(state);
  }
}

/** The timed/locked clauses: transit leg, minigame run, finished run. */
function specialClause(state: GameState, system: string): string | null {
  if (state.gamePhase === 'IN_TRANSIT') {
    const hop = state.activeHop;
    return hop
      ? `in transit from ${systemNameOf(state, hop.fromNodeId)} to ${systemNameOf(state, hop.toNodeId)}`
      : `in transit in ${system}`;
  }
  if (state.gamePhase === 'MINIGAME') {
    const kind = state.minigames.active?.kind;
    const title = kind === undefined ? 'A minigame' : MINIGAME_TITLES[kind];
    return state.minigames.pendingResult
      ? `${system}, ${title} finished and its result is held`
      : `${system}, playing ${title}`;
  }
  if (state.gamePhase === 'END_GAME')
    return state.endGameOutcome?.outcome === 'BANKRUPTCY'
      ? `${system}, run ended in bankruptcy`
      : `${system}, Codex complete — victory`;
  return null;
}

/** Where the ship is, in one clause that names the sub-state gates the exits. */
function whereClause(state: GameState): string {
  const system = systemNameOf(state, state.currentLocationId);
  const special = specialClause(state, system);
  if (special !== null) return special;
  if (state.gamePhase === 'ORBITING_BODY') {
    const body = selectedBodyOf(state);
    return body ? `${system}, orbiting ${body.name}` : `${system}, orbiting`;
  }
  if (state.gamePhase === 'LANDED_MINING') {
    const body = selectedBodyOf(state);
    const place = body ? `${system} › ${body.name}` : system;
    return state.miningElement
      ? `${place}, mining ${state.miningElement}`
      : `${place}, on the surface`;
  }
  return system;
}

/** Plan the `exits` read: current state in one line, then every way out of it. */
export function planExits(state: GameState): CopilotPlan {
  const exits = exitsFor(state);
  const bullets = exits.map((exit) => `• Say "${exit.say}" — ${exit.does} (to ${exit.to}).`);
  const text = [
    `You are on the ${phaseLabel(state)} screen in ${whereClause(state)}.`,
    ...(exits.length > 0
      ? ['Ways out / things you can do:', ...bullets]
      : ['There is no way out by command.']),
  ].join('\n');
  const quickPrompts = exits
    .map((exit) => exit.say)
    .filter((say) => !say.includes('<'))
    .slice(0, 3);
  return readOnlyPlan('List exits from the current state', { text, quickPrompts });
}
