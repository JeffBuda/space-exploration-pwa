/**
 * Read-only local inspection for the Ship Co-Pilot: the bodies of the current
 * system, one body's details, and what can be mined here. Fog of war is the
 * whole point of these replies — an unscanned body is named with its kind only,
 * and its safety, resource hints and minable elements are never shown until the
 * player has scanned it. Pure: reads `state`, dispatches nothing.
 */
import { lookup } from '@/lib/records';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { ELEMENTS } from '@/lib/elements';
import {
  phaseLabel,
  plural,
  readOnlyPlan,
  selectedBodyOf,
  systemNameOf,
} from './copilotPlanSupport';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';

const LOCAL_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'local_bodies',
  'local_moons',
  'body_info',
  'minables_here',
  'colonies',
  'colony_status',
]);

/** True for the local-inspection questions, which are answered at once, never proposed. */
export function isLocalInfoCommand(command: CopilotCommand): boolean {
  return LOCAL_KINDS.has(command.kind);
}

function bodiesHere(state: GameState): readonly CelestialBody[] {
  return state.universeBodies[state.currentLocationId] ?? [];
}

function isScanned(state: GameState, body: CelestialBody): boolean {
  return state.scannedBodyIds.includes(body.id);
}

/** "Iron (Fe)", with an undiscovered marker when the Codex has no entry for it yet. */
function elementLabel(state: GameState, symbol: string): string {
  const element = ELEMENTS.find((candidate) => candidate.symbol === symbol);
  const name = element?.name ?? symbol;
  const discovered =
    element !== undefined && state.discoveredElementIds.includes(element.atomicNumber);
  return discovered ? `${name} (${symbol})` : `${name} (${symbol}, undiscovered)`;
}

function minablesLabel(state: GameState, symbols: readonly string[]): string {
  if (symbols.length === 0) return 'no minable elements charted';
  return symbols.map((symbol) => elementLabel(state, symbol)).join(', ');
}

/** One listing line per body. An unscanned body shows its kind only — nothing more is known. */
function bodyLine(state: GameState, body: CelestialBody): string {
  if (!isScanned(state, body)) return `${body.name} (${body.kind}) — unscanned`;
  return `${body.name} (${body.kind}) — scanned · Safety: ${body.safety} · Minables: ${minablesLabel(state, body.minableElements)}`;
}

function bodiesLabel(count: number): string {
  return count === 1 ? '1 body' : `${count} bodies`;
}

/**
 * The bodies of the current system: name, kind and scan state for each, nothing deeper. With
 * `only`, just the bodies of that kind ("list moons").
 */
export function planLocalBodies(state: GameState, only?: CelestialBody['kind']): CopilotPlan {
  const system = systemNameOf(state, state.currentLocationId);
  const node = lookup(state.universeNodes, state.currentLocationId);
  const bodies = bodiesHere(state).filter((body) => only === undefined || body.kind === only);
  const count = only === undefined ? bodiesLabel(bodies.length) : plural(bodies.length, only);
  const lines =
    bodies.length === 0
      ? [`No ${only === undefined ? 'bodies' : `${only}s`} charted here.`]
      : bodies.map((b) => bodyLine(state, b));
  const port = only === undefined ? `: spaceport ${node?.hasSpaceport ? 'here' : 'none'}` : '';
  const text = [`In ${system} (${count})${port}.`, ...lines.map((line) => `• ${line}`)].join('\n');
  return readOnlyPlan(only === undefined ? 'List bodies here' : `List ${only}s here`, { text });
}

interface LocatedBody {
  readonly body: CelestialBody;
  readonly systemId: string;
}

/** A body by id, searched in revealed systems only (current system first). */
function locateBody(state: GameState, bodyId: string): LocatedBody | undefined {
  const order = [
    state.currentLocationId,
    ...state.revealedNodeIds.filter((id) => id !== state.currentLocationId),
  ];
  for (const systemId of order) {
    const body = (state.universeBodies[systemId] ?? []).find(
      (candidate) => candidate.id === bodyId
    );
    if (body) return { body, systemId };
  }
  return undefined;
}

/** One body's details. Safety and minables appear only once the body has been scanned. */
export function planBodyInfo(state: GameState, bodyId: string): CopilotPlan {
  const located = locateBody(state, bodyId);
  if (!located) {
    return readOnlyPlan('Inspect a body', {
      text: `“${bodyId}” isn't on my known charts.`,
    });
  }
  const { body, systemId } = located;
  const home = systemNameOf(state, systemId);
  if (!isScanned(state, body)) {
    const guidance =
      systemId === state.currentLocationId
        ? `Orbit ${body.name} and scan it first — Try saying: "orbit ${body.name}".`
        : `Travel to ${home} first, then orbit ${body.name} and scan it.`;
    return readOnlyPlan(`Inspect ${body.name}`, {
      text: `${body.name} is a ${body.kind} in ${home}. It hasn't been scanned yet, so I can't tell you its safety or what's minable there. ${guidance}`,
    });
  }
  return readOnlyPlan(`Inspect ${body.name}`, {
    text: `${body.name} is a ${body.kind} in ${home} (scanned). Safety: ${body.safety}. Minables: ${minablesLabel(state, body.minableElements)}.`,
  });
}

/** Minables for the body the ship is on or orbiting; the scan-first reply when it is unscanned. */
function planSelectedMinables(state: GameState, body: CelestialBody): CopilotPlan {
  if (!isScanned(state, body)) {
    return readOnlyPlan(`Minables on ${body.name}`, {
      text: `${body.name} hasn't been scanned yet, so I don't know what's minable there. Finish the orbital scan first — Try saying: "scan"`,
    });
  }
  const landed = state.gamePhase === 'LANDED_MINING';
  const where = landed ? `On ${body.name}` : `${body.name} (scanned)`;
  const first = body.minableElements.at(0);
  const nudge = landed && first ? ` Say "mine ${first}" to start.` : '';
  return readOnlyPlan(`Minables on ${body.name}`, {
    text: `${where}: minables are ${minablesLabel(state, body.minableElements)}.${nudge}`,
  });
}

/** Hub and docked minables: scanned bodies' known minables, plus a pointer at the first unscanned body. */
function planSystemMinables(state: GameState): CopilotPlan {
  const system = systemNameOf(state, state.currentLocationId);
  const bodies = bodiesHere(state);
  const scanned = bodies.filter((body) => isScanned(state, body));
  const unscanned = bodies.filter((body) => !isScanned(state, body));
  const lines: string[] = [];
  if (scanned.length > 0) {
    lines.push(
      `Known minables in ${system}:`,
      ...scanned.map((body) => `• ${body.name}: ${minablesLabel(state, body.minableElements)}`)
    );
  } else {
    lines.push(`Nothing scanned to mine in ${system} yet.`);
  }
  const firstUnscanned = unscanned.at(0);
  if (firstUnscanned) {
    lines.push(
      `${firstUnscanned.name} hasn't been scanned yet — orbit it and scan it to see what it holds.`
    );
  }
  return readOnlyPlan('Minables here', { text: lines.join('\n') });
}

/** What can be mined here, answered for the screen the ship is actually on. */
export function planMinablesHere(state: GameState): CopilotPlan {
  if (state.gamePhase === 'LANDED_MINING' || state.gamePhase === 'ORBITING_BODY') {
    const body = selectedBodyOf(state);
    if (body) return planSelectedMinables(state, body);
    return planSystemMinables(state);
  }
  if (
    state.gamePhase === 'STAR_SYSTEM_HUB' ||
    state.gamePhase === 'SPACEPORT_WELCOME' ||
    state.gamePhase === 'SPACEPORT_MARKET' ||
    state.gamePhase === 'SPACEPORT_JOB_BOARD'
  ) {
    return planSystemMinables(state);
  }
  return readOnlyPlan('Minables here', {
    text: `Mining happens on the surface of a scanned body. You are on the ${phaseLabel(state)} screen right now — orbit a body, scan it, and land there first, then ask me what you can mine.`,
  });
}
