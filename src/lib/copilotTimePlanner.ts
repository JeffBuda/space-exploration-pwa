/**
 * Bounded time advancement for the Ship Co-Pilot ("wait", "wait for energy", …).
 *
 * Without an explicit duration the wait runs to the end of the timer already running:
 * the warp hop, the orbital scan, the descent, one extraction cycle, or a full energy
 * recharge. An explicit duration is clamped to that same bound where overshoot would
 * be wasted (a hop, a scan, a descent, a recharge); mining keeps the full duration
 * because surplus time carries into the next cycle. The wait itself is one `TICK` —
 * the same action the autopilot solver's `wait` emits — previewed through the real
 * reducer, so contracts, probes and pirate ambushes advance exactly as in live play.
 */
import { timeToFullEnergySeconds } from '@/engine/energy';
import type { GameState } from '@/engine/gameStateMachine.types';
import { miningCycleSeconds } from '@/engine/mining';
import { actionPlan, blockedPlan, phaseLabel, systemNameOf } from './copilotPlanSupport';
import type { CopilotPlan } from './copilotTypes';

type WaitKind = 'transit' | 'scan' | 'descent' | 'mining' | 'recharge';

interface WaitTarget {
  readonly kind: WaitKind;
  readonly seconds: number;
  readonly purpose: string;
  readonly symbol?: string;
}

/** A timer the engine will simply run down: requested seconds clamp to what remains. */
function clampToRemaining(remaining: number, requested: number | undefined): number {
  return requested === undefined ? remaining : Math.min(requested, remaining);
}

function wrongScreen(state: GameState): string {
  return `Waiting works during a transit, an orbital scan, a descent or mining, or while you recharge. You are on the ${phaseLabel(state)} screen.`;
}

/**
 * How long a wait should run, and why. A string is the honest refusal instead.
 * A plain "wait" while idle is a recharge to full — the same bound the solver's
 * `waitForEnergy` targets — so there is never a no-op wait at full energy.
 */
function waitTarget(state: GameState, requested: number | undefined): WaitTarget | string {
  if (requested !== undefined && !(requested > 0)) {
    return 'How long should I wait? For example: "wait 30 seconds".';
  }
  switch (state.gamePhase) {
    case 'IN_TRANSIT':
      return transitTarget(state, requested);
    case 'ORBITING_BODY':
      return countdownTarget(
        'scan',
        state.scanRemainingSeconds,
        requested,
        'finish the orbital scan',
        'The orbital scan is already complete.'
      );
    case 'LANDING_APPROACH':
      return countdownTarget(
        'descent',
        state.descentRemainingSeconds,
        requested,
        'finish the landing descent',
        'The descent is already complete.'
      );
    case 'LANDED_MINING':
      return miningTarget(state, requested);
    case 'STAR_SYSTEM_HUB':
    case 'SPACEPORT_WELCOME':
    case 'SPACEPORT_MARKET':
      return rechargeTarget(state, requested);
    case 'INSTALL_GATE':
    case 'MINIGAME':
    case 'PIRATE_LOSS':
    case 'SPACEPORT_JOB_BOARD':
    case 'CODEX_VICTORY':
      return wrongScreen(state);
  }
}

function transitTarget(state: GameState, requested: number | undefined): WaitTarget | string {
  const hop = state.activeHop;
  if (!hop) return 'No warp transit is in progress.';
  if (hop.remainingSeconds <= 0) return 'The warp hop is already complete.';
  return {
    kind: 'transit',
    seconds: clampToRemaining(hop.remainingSeconds, requested),
    purpose: 'complete warp transit',
  };
}

/** A plain running timer (scan, descent): run it down, honestly refusing when spent. */
function countdownTarget(
  kind: 'scan' | 'descent',
  remaining: number,
  requested: number | undefined,
  purpose: string,
  doneMessage: string
): WaitTarget | string {
  if (remaining <= 0) return doneMessage;
  return { kind, seconds: clampToRemaining(remaining, requested), purpose };
}

function miningTarget(state: GameState, requested: number | undefined): WaitTarget | string {
  const symbol = state.miningElement;
  if (!symbol) return 'Select an element first — say "mine <element>".';
  const cycle = miningCycleSeconds(symbol);
  if (cycle <= 0) return `I can't time an extraction cycle for ${symbol}.`;
  const remaining = cycle - state.miningProgressSeconds;
  return {
    kind: 'mining',
    seconds: requested ?? (remaining > 0 ? remaining : cycle),
    symbol,
    purpose: requested === undefined ? `complete a ${symbol} extraction cycle` : `mine ${symbol}`,
  };
}

/** Idle phases: waiting recharges toward full, clamped to the missing energy. */
function rechargeTarget(state: GameState, requested: number | undefined): WaitTarget | string {
  if (state.currentEnergy >= state.maxEnergy) {
    return 'Energy is already full — there is nothing to wait for.';
  }
  const toFull = Math.max(1, Math.ceil(timeToFullEnergySeconds(state)));
  const seconds = clampToRemaining(toFull, requested);
  return {
    kind: 'recharge',
    seconds,
    purpose: seconds < toFull ? 'recharge' : 'recharge to full energy',
  };
}

function waitReply(state: GameState, next: GameState, target: WaitTarget, seconds: number): string {
  switch (target.kind) {
    case 'transit':
      if (next.gamePhase === 'MINIGAME') {
        return 'Pirates ambushed the ship before that time could pass.';
      }
      return next.activeHop
        ? `Warp advanced ${seconds}s. ${Math.ceil(next.activeHop.remainingSeconds)}s remaining.`
        : `Arrived at ${systemNameOf(next, next.currentLocationId)}.`;
    case 'scan': {
      const bodyId = state.selectedBodyId;
      return bodyId && next.scannedBodyIds.includes(bodyId)
        ? 'Orbital scan complete.'
        : `Scan advanced. ${Math.ceil(next.scanRemainingSeconds)}s remaining.`;
    }
    case 'descent':
      return 'Descent finished.';
    case 'mining': {
      const symbol = target.symbol ?? '';
      const gained = (next.cargo[symbol] ?? 0) - (state.cargo[symbol] ?? 0);
      return gained > 0 ? `Extracted ${gained} ${symbol}.` : `Mining advanced ${seconds}s.`;
    }
    case 'recharge':
      return `Energy recharged to ${Math.floor(next.currentEnergy)} EN.`;
  }
}

/** Plan a bounded wait of `requested` seconds (or to the end of the running timer). */
export function planWait(state: GameState, requested?: number): CopilotPlan {
  const target = waitTarget(state, requested);
  if (typeof target === 'string') return blockedPlan('Advance time', target);
  const seconds = Math.max(1, Math.ceil(target.seconds));
  const summary = `Advance time by ${seconds}s to ${target.purpose}`;
  return actionPlan(
    state,
    summary,
    [{ type: 'TICK', payload: { deltaMs: seconds * 1000, deltaSeconds: seconds } }],
    (next) => ({ text: waitReply(state, next, target, seconds) })
  );
}
