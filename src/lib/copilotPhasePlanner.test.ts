import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { isUndockGateTriggered } from '@/engine/gameStateMachine.minigames';
import type { GameState } from '@/engine/gameStateMachine.types';
import { planUndock } from './copilotPhasePlanner';
import { planFlightCommand } from './copilotFlightPlanner';

/** A docked Sol state whose next undock attempt is (or is not) password-gated. */
function docked(wantTriggered: boolean): GameState {
  for (let used = 0; used < 200; used += 1) {
    const state = buildCopilotState({
      gamePhase: 'SPACEPORT_WELCOME',
      minigames: {
        attempts: used > 0 ? { 'PASSWORD_HAXR::sol': used } : {},
        active: null,
        lastAssist: null,
      },
    });
    if (isUndockGateTriggered(state, used + 1) === wantTriggered) return state;
  }
  throw new Error(`no undock attempt in 200 for triggered=${String(wantTriggered)}`);
}

describe('planUndock', () => {
  it('says the ship undocked when the attempt is not gated', () => {
    const plan = planUndock(docked(false));
    expect(plan.blocked).toBeNull();
    expect(plan.reply?.text).toContain('You are in the star system now.');
  });

  it('says the hatch stays shut and the password run began when gated', () => {
    const plan = planUndock(docked(true));
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'UNDOCK_TO_ORBIT' }]);
    expect(plan.reply?.text).toContain('you forgot your ship power-up password');
  });

  it('orbit from a gated port undocks alone, without abandoning the password run', () => {
    const plan = planFlightCommand({ kind: 'orbit', bodyId: 'sol-earth' }, docked(true));
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'UNDOCK_TO_ORBIT' }]);
    expect(plan.reply?.text).toContain('you forgot your ship power-up password');
  });

  it('orbit from an ungated port still undocks and selects the body together', () => {
    const plan = planFlightCommand({ kind: 'orbit', bodyId: 'sol-earth' }, docked(false));
    expect(plan.blocked).toBeNull();
    expect(plan.actions.map((a) => a.type)).toEqual(['UNDOCK_TO_ORBIT', 'SELECT_BODY']);
  });
});
