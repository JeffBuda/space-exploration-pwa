/** Mining Probe Lander's oracle pilot and its binding into the minigame framework. */
import { lookup } from '@/lib/records';
import { LANDER } from './constants';
import { LANDER_PARAMS } from './params';
import type { Course } from '@/engine/minigames/minigame.types';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame, type MinigameEntry, type PlannedInput } from '@/engine/minigames/bind';
import { LANDER_SIM } from './sim';
import { MILLI, STEP_X, landerConfigFor } from './config';
import type { LanderConfig, LanderInput, LanderProfile, LanderSimState } from './types';

/** The context that keys a body's attempts. */
export function landerContext(bodyId: string, profile: LanderProfile): string {
  return `${bodyId}|${profile.safety}|${profile.kind}`;
}

/** The course facts a run carries: what its body is. */
export const landerCourse = (profile: LanderProfile): Course => ({
  kind: profile.kind,
  safety: profile.safety,
});

// ── Oracle pilot ─────────────────────────────────────────────────────────────

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

function nearestPad(config: LanderConfig, x: number): { readonly cx: number; readonly y: number } {
  const centers = config.pads.map((pad) => ({ cx: (pad.x1 + pad.x2) / 2, y: pad.y }));
  return centers.reduce(
    (best, c) => (Math.abs(c.cx - x) < Math.abs(best.cx - x) ? c : best),
    centers[0]
  );
}

function ridgeBetween(config: LanderConfig, from: number, to: number): number {
  const lo = Math.min(from, to) - LANDER.PROBE_HALF_WIDTH - 20 * MILLI;
  const hi = Math.max(from, to) + LANDER.PROBE_HALF_WIDTH + 20 * MILLI;
  const heights = config.terrain.filter((_, i) => i * STEP_X >= lo && i * STEP_X <= hi);
  return Math.min(...heights);
}

/** The thrusters a steady pilot holds this step: line up with the nearest pad, then settle onto it. */
function pilotInput(config: LanderConfig, state: LanderSimState): LanderInput {
  const pad = nearestPad(config, state.x);
  const dx = (pad.cx - state.x) / MILLI;
  const vx = state.vx / MILLI;
  const aligned = Math.abs(dx) < 14 && Math.abs(vx) < 3;
  const gateY = aligned ? pad.y : ridgeBetween(config, state.x, pad.cx) - 25 * MILLI;
  const feetY = state.y + LANDER.PROBE_FOOT_OFFSET;
  const gapMeters = Math.max(0, (gateY - feetY) / MILLI / LANDER.UNITS_PER_METER);
  const vyLimit = Math.min((config.safeMaxVy / MILLI) * 0.7, 1 + 2.5 * Math.sqrt(gapMeters));
  const desiredVx = clamp(dx * 0.05, 5);
  return {
    left: vx > desiredVx + 0.5 ? 1 : 0,
    right: vx < desiredVx - 0.5 ? 1 : 0,
    up: state.vy / MILLI > vyLimit ? 1 : 0,
  };
}

const sameThrust = (a: LanderInput, b: LanderInput) =>
  a.left === b.left && a.right === b.right && a.up === b.up;

/** The inputs that fly the probe onto a pad: one event per change of held thrusters. */
export function planLanding(config: LanderConfig): readonly PlannedInput<LanderInput>[] {
  let state = LANDER_SIM.init(config);
  let plan: readonly PlannedInput<LanderInput>[] = [];
  while (!LANDER_SIM.isTerminal(state)) {
    const input = pilotInput(config, state);
    if (!sameThrust(input, state)) plan = [...plan, { step: state.step, input }];
    state = LANDER_SIM.step(config, state, input);
  }
  return plan;
}

// ── Outcomes ─────────────────────────────────────────────────────────────────

function selectedBody(state: GameState): CelestialBody | undefined {
  return lookup(state.universeBodies, state.currentLocationId)?.find(
    (body) => body.id === state.selectedBodyId
  );
}

/** The attempt counts against the selected body, with the profile its course is built from. */
function landerEntry(state: GameState): MinigameEntry {
  const body = selectedBody(state);
  const bodyId = body?.id ?? state.selectedBodyId ?? state.currentLocationId;
  const profile: LanderProfile = { kind: body?.kind ?? 'planet', safety: body?.safety ?? 'Safe' };
  return {
    context: landerContext(bodyId, profile),
    subject: bodyId,
    course: landerCourse(profile),
  };
}

/** A landing needs a body to land on, from orbit or the approach. */
function landerStartable(state: GameState): boolean {
  const inOrbit = state.gamePhase === 'ORBITING_BODY' || state.gamePhase === 'LANDING_APPROACH';
  return inOrbit && state.selectedBodyId !== null;
}

export const LANDER_BINDING = bindMinigame({
  kind: 'MINING_PROBE_LANDER',
  phase: 'MINIGAME',
  assistThreshold: LANDER.D100_SUCCESS_THRESHOLD,
  archetype: 'GATE',
  simRevision: 1,
  triggers: ['BODY_LANDING'],
  traits: { cadence: 'IDLE', onBody: true, routeLocked: false, inTransitFamily: false },
  entry: landerEntry,
  presentation: {
    title: 'Mining Probe Lander',
    log: {
      category: 'exploration',
      entered: 'Probe released over {body}',
      won: 'Landed the probe on {body}',
      lost: 'The probe crashed on landing',
      assistWon: 'the probe landed',
      assistLost: 'the probe was lost',
    },
  },
  startable: landerStartable,
  sim: LANDER_SIM,
  params: LANDER_PARAMS,
  configFor: landerConfigFor,
  solve: planLanding,
  outcomes: {
    win: [
      { kind: 'RETURN_TO', phase: 'LANDED_MINING' },
      { kind: 'MILESTONE', counter: 'safeLandingsCount' },
      { kind: 'DEFAULT_MINING_ELEMENT' },
    ],
    lose: [
      { kind: 'RETURN_TO', phase: 'ORBITING_BODY' },
      {
        kind: 'ENERGY_BY_SAFETY',
        delta: {
          Safe: -LANDER.FAILURE_ENERGY_COST.Safe,
          Unsafe: -LANDER.FAILURE_ENERGY_COST.Unsafe,
        },
      },
    ],
  },
});
