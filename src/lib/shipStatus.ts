import { canDepart } from '@/engine/actionRules';
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';

export type ShipStatusTone = 'neutral' | 'caution' | 'danger';

/** What the map's status card says about the ship's situation, in the words of the buttons it names. */
export interface ShipStatusView {
  /** The game state in plain words: In star system, Docked, In orbit, Landed, Under warp, Ambushed. */
  readonly label: string;
  readonly tone: ShipStatusTone;
  readonly place: string;
  /** Commands on offer from here. */
  readonly canDo: readonly string[];
  /** Commands that wait until the ship is somewhere else, each with where. */
  readonly notFromHere: readonly string[];
  /** What charting a course does from here. */
  readonly chartNote: string;
}

type ShipStatusSource = Pick<
  GameState,
  | 'gamePhase'
  | 'currentLocationId'
  | 'selectedBodyId'
  | 'activeHop'
  | 'colonyEstablishments'
  | 'universeNodes'
  | 'universeBodies'
  | 'scannedSystemIds'
  | 'scannedBodyIds'
>;

const CHART_ANYWHERE = 'Click any known star to chart a course, whatever the ship is doing.';

function nameOfSystem(state: ShipStatusSource, id: string): string {
  return lookup(state.universeNodes, id)?.name ?? id;
}

function bodyPlace(state: ShipStatusSource): string {
  const bodies = lookup(state.universeBodies, state.currentLocationId) ?? [];
  const body = bodies.find((candidate) => candidate.id === state.selectedBodyId);
  return `${body?.name ?? 'Body'} · ${nameOfSystem(state, state.currentLocationId)}`;
}

function hubStatus(state: ShipStatusSource): ShipStatusView {
  const system = lookup(state.universeNodes, state.currentLocationId);
  const scanned = state.scannedSystemIds.includes(state.currentLocationId);
  return {
    label: 'In star system',
    tone: 'neutral',
    place: `${system?.name ?? state.currentLocationId}${scanned ? '' : ' · unscanned'}`,
    canDo: [
      ...(scanned ? [] : ['Scan System']),
      'Orbit a body',
      ...(system?.hasSpaceport ? ['Back to Spaceport'] : []),
      'Probes',
      'Begin Transit',
    ],
    notFromHere: [
      system?.hasSpaceport
        ? 'Trade, jobs and loans: dock at the Spaceport'
        : 'Trade: this system has no Spaceport',
      'Mining: orbit and land on a scanned body',
    ],
    chartNote: CHART_ANYWHERE,
  };
}

function dockedStatus(state: ShipStatusSource): ShipStatusView {
  return {
    label: 'Docked',
    tone: 'neutral',
    place: `${nameOfSystem(state, state.currentLocationId)} Spaceport`,
    canDo: ['Market', 'Job Board', 'Bank', 'Undock', 'Begin Transit'],
    notFromHere: ['Orbit and mining: undock first'],
    chartNote: `${CHART_ANYWHERE} Begin Transit undocks for you.`,
  };
}

function orbitStatus(state: ShipStatusSource): ShipStatusView {
  const scanned =
    state.selectedBodyId !== null && state.scannedBodyIds.includes(state.selectedBodyId);
  return {
    label: 'In orbit',
    tone: 'neutral',
    place: bodyPlace(state),
    canDo: [scanned ? 'Land' : 'Scan', 'Establish Colony', 'Back to System', 'Begin Transit'],
    notFromHere: ['Trade: dock at a Spaceport'],
    chartNote: `${CHART_ANYWHERE} Begin Transit leaves orbit for you.`,
  };
}

function landedStatus(state: ShipStatusSource): ShipStatusView {
  return {
    label: 'Landed · mining',
    tone: 'caution',
    place: bodyPlace(state),
    canDo: [
      'Pick an element',
      'Speed up',
      'Take Off',
      ...(canDepart(state) ? ['Begin Transit'] : []),
    ],
    notFromHere: ['Trade: dock at a Spaceport'],
    chartNote: canDepart(state)
      ? `${CHART_ANYWHERE} Begin Transit takes off for you.`
      : `${CHART_ANYWHERE} Take off first: leaving now would forfeit the colony build.`,
  };
}

function warpStatus(state: ShipStatusSource, ambushed: boolean): ShipStatusView {
  const hop = state.activeHop;
  const to = hop ? nameOfSystem(state, hop.toNodeId) : 'the next system';
  const from = hop
    ? nameOfSystem(state, hop.fromNodeId)
    : nameOfSystem(state, state.currentLocationId);
  return {
    label: ambushed ? 'Ambushed' : 'Under warp',
    tone: ambushed ? 'danger' : 'neutral',
    place: `${from} → ${to}`,
    canDo: ambushed ? ['Continue Transit'] : ['Speed up'],
    notFromHere: [
      ambushed ? 'Everything else: continue transit first' : 'Scan, orbit and dock: arrive first',
    ],
    chartNote: `Your onward course starts from ${to}. ${CHART_ANYWHERE}`,
  };
}

/** The status card's content for the map phases; null where the map is not on screen. */
export function describeShipStatus(state: ShipStatusSource): ShipStatusView | null {
  switch (state.gamePhase) {
    case 'STAR_SYSTEM_HUB':
      return hubStatus(state);
    case 'SPACEPORT_WELCOME':
    case 'SPACEPORT_MARKET':
    case 'SPACEPORT_JOB_BOARD':
    case 'SPACEPORT_BANK':
      return dockedStatus(state);
    case 'ORBITING_BODY':
      return orbitStatus(state);
    case 'LANDED_MINING':
      return landedStatus(state);
    case 'IN_TRANSIT':
      return warpStatus(state, false);
    case 'PIRATE_LOSS':
      return warpStatus(state, true);
    case 'MINIGAME':
    case 'INSTALL_GATE':
    case 'END_GAME':
      return null;
  }
}
