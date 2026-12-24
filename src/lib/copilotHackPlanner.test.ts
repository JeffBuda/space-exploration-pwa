import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { armedScriptOf, validateHackBotScript } from '@/engine/hackBotExecutor';
import { disabledHackBotScript, createSeededHackBot } from '@/engine/hackBotTemplates';
import {
  HACK_BREACH_CHANCE_PERCENT,
  HACK_BREACH_COST_CREDITS,
  rollHackBreach,
} from '@/engine/hackBreach';
import { buildCopilotState } from '@/test/copilotFixture';
import { planCopilotCommand } from './copilotPlanner';

const LABEL = 'ACCT-ABC-904';

function freighter(overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      route: ['sol', 'alpha-ring-port'],
      phaseSeconds: 0,
      homePortId: 'sol-earth-port',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: LABEL,
      batchQty: 5,
    }),
    ...overrides,
  };
}

function withBots(...bots: HackBotRecord[]): GameState {
  return buildCopilotState({ hackBots: bots });
}

describe('hack breach command', () => {
  it('says so when no freighter is at the node', () => {
    const plan = planCopilotCommand({ kind: 'hack_breach' }, withBots());
    expect(plan.blocked).toBe('No freighter is drifting here. Fly to a node where one is.');
    expect(plan.actions).toEqual([]);
  });

  it('refuses a breach the player cannot pay for', () => {
    const plan = planCopilotCommand(
      { kind: 'hack_breach' },
      buildCopilotState({ hackBots: [freighter()], credits: HACK_BREACH_COST_CREDITS - 1 })
    );
    expect(plan.blocked).toBe(
      `A breach costs ${HACK_BREACH_COST_CREDITS} credits. You have ${HACK_BREACH_COST_CREDITS - 1}.`
    );
    expect(plan.actions).toEqual([]);
  });

  it('ignores a freighter at another node', () => {
    const state = withBots(freighter({ route: ['tesla', 'alpha-ring-port'], phaseSeconds: 0 }));
    expect(planCopilotCommand({ kind: 'hack_breach' }, state).blocked).not.toBeNull();
  });

  it('plans a breach of the freighter here, with the roll it will make', () => {
    const state = buildCopilotState({ hackBots: [freighter()], credits: 5000 });
    const plan = planCopilotCommand({ kind: 'hack_breach' }, state);
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } }]);
    const { roll } = rollHackBreach(state, freighter());
    expect(plan.reply.text).toContain(
      `Rolled d100: ${roll} (needed ${HACK_BREACH_CHANCE_PERCENT} or less).`
    );
  });

  it('refuses to breach a freighter that is already hacked', () => {
    const plan = planCopilotCommand(
      { kind: 'hack_breach' },
      withBots(freighter({ hijacked: true }))
    );
    expect(plan.blocked).toBe('The freighter here is already hacked.');
  });
});

describe('hacked bot script orders', () => {
  it('asks for a hack first when the freighter here is not hacked', () => {
    const plan = planCopilotCommand({ kind: 'hack_script' }, withBots(freighter()));
    expect(plan.blocked).toBe('Hack the freighter here first (say "hack bot").');
  });

  it('shows the armed script of a hacked freighter, read-only', () => {
    const bot = freighter({ hijacked: true });
    const plan = planCopilotCommand({ kind: 'hack_script' }, withBots(bot));
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain(armedScriptOf(bot));
  });

  it('saves the armed script to a note through the reducer action', () => {
    const bot = freighter({ hijacked: true });
    const plan = planCopilotCommand({ kind: 'hack_copy_script' }, withBots(bot));
    expect(plan.actions).toEqual([
      {
        type: 'HACK_BOT_COPY_TO_NOTE',
        payload: { botId: 'bot-1', currentEditorSource: armedScriptOf(bot) },
      },
    ]);
  });

  it('clears the script by arming a script that does nothing', () => {
    const plan = planCopilotCommand(
      { kind: 'hack_disable' },
      withBots(freighter({ hijacked: true }))
    );
    expect(plan.actions).toEqual([
      {
        type: 'HACK_BOT_ARM',
        payload: { botId: 'bot-1', source: disabledHackBotScript(), isRestoredDefault: false },
      },
    ]);
    expect(validateHackBotScript(disabledHackBotScript(), LABEL)).toEqual({ ok: true });
  });

  it('retargets the settlement account to the player, and the result still validates', () => {
    const bot = freighter({ hijacked: true });
    const plan = planCopilotCommand({ kind: 'hack_swap_account' }, withBots(bot));
    const [action] = plan.actions;
    expect(action?.type).toBe('HACK_BOT_ARM');
    if (action?.type !== 'HACK_BOT_ARM') return;
    expect(action.payload.source).toContain('"PLAYER_ACCT"');
    expect(action.payload.source).not.toContain(LABEL);
    expect(validateHackBotScript(action.payload.source, LABEL)).toEqual({ ok: true });
  });

  it('has nothing to replace once the script no longer pays the freighter account', () => {
    const bot = freighter({ hijacked: true, armedScriptSource: disabledHackBotScript() });
    const plan = planCopilotCommand({ kind: 'hack_swap_account' }, withBots(bot));
    expect(plan.blocked).toBe(
      "Freighter Bot's script does not pay the freighter's own account, so there is nothing to replace."
    );
  });
});
