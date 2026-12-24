import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { armedScriptOf } from '@/engine/hackBotExecutor';
import { createSeededHackBot, disabledHackBotScript } from '@/engine/hackBotTemplates';
import {
  HACK_BREACH_CHANCE_PERCENT,
  HACK_BREACH_COST_CREDITS,
  rollHackBreach,
} from '@/engine/hackBreach';
import { buildCopilotState } from '@/test/copilotFixture';
import { expectNoNpcWord } from '@/test/noNpcCopy';
import { checkFreighterScript } from './pybotFreighterCheck';
import { planCopilotCommand } from './copilotPlanner';

const LABEL = 'ACCT-ABC-904';

function freighter(overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      seqId: 1,
      route: ['sol', 'alpha-ring-port'],
      firstTurnAtSeconds: 0,
      homePortId: 'sol',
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
    const state = withBots(freighter({ nodeId: 'tesla' }));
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
    expect(plan.reply.text).toContain(armedScriptOf(bot, buildCopilotState()));
  });

  it('saves the armed script to a note through the reducer action', () => {
    const bot = freighter({ hijacked: true });
    const plan = planCopilotCommand({ kind: 'hack_copy_script' }, withBots(bot));
    expect(plan.actions).toEqual([
      {
        type: 'HACK_BOT_COPY_TO_NOTE',
        payload: { botId: 'bot-1', currentEditorSource: armedScriptOf(bot, buildCopilotState()) },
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
    expect(checkFreighterScript(disabledHackBotScript())).toBeNull();
  });
});

describe('hacked bot settlement orders', () => {
  it('sets the settlement to the player when asked to replace the account', () => {
    const plan = planCopilotCommand(
      { kind: 'hack_swap_account' },
      withBots(freighter({ hijacked: true }))
    );
    expect(plan.actions).toEqual([
      { type: 'HACK_BOT_SET_SETTLEMENT', payload: { botId: 'bot-1', settlement: 'player' } },
    ]);
    expect(plan.summary).toContain("Freighter Bot's trades to your account");
  });

  it('sets a skim settlement', () => {
    const plan = planCopilotCommand({ kind: 'hack_skim' }, withBots(freighter({ hijacked: true })));
    expect(plan.actions).toEqual([
      { type: 'HACK_BOT_SET_SETTLEMENT', payload: { botId: 'bot-1', settlement: 'skim' } },
    ]);
  });

  it('has nothing to set once the bot already settles that way, or when none is hacked', () => {
    const skimmed = withBots(freighter({ hijacked: true, settlement: 'skim' }));
    expect(planCopilotCommand({ kind: 'hack_skim' }, skimmed).blocked).toContain('already settles');
    expect(planCopilotCommand({ kind: 'hack_skim' }, withBots(freighter())).blocked).toBe(
      'Hack the freighter here first (say "hack bot").'
    );
  });
});

describe('hacked bot pause and resume', () => {
  it('pauses every running hacked bot and ignores the rest', () => {
    const state = withBots(
      freighter({ hijacked: true }),
      freighter({ id: 'bot-2', name: 'Freighter Bot 2', hijacked: true, status: 'IDLE' }),
      freighter({ id: 'bot-3', name: 'Freighter Bot 3' })
    );
    const plan = planCopilotCommand({ kind: 'hack_pause' }, state);
    expect(plan.actions).toEqual([{ type: 'HACK_BOT_PAUSE', payload: { botId: 'bot-1' } }]);
    expect(planCopilotCommand({ kind: 'hack_pause' }, withBots()).blocked).toBe(
      'No hacked bot is running.'
    );
  });

  it('resumes every paused hacked bot', () => {
    const state = withBots(freighter({ hijacked: true, status: 'IDLE' }));
    expect(planCopilotCommand({ kind: 'hack_resume' }, state).actions).toEqual([
      { type: 'HACK_BOT_RESUME', payload: { botId: 'bot-1' } },
    ]);
    expect(
      planCopilotCommand({ kind: 'hack_resume' }, withBots(freighter({ hijacked: true }))).blocked
    ).toBe('No hacked bot is paused.');
  });
});

describe('hacked bot reads', () => {
  const hacked = freighter({
    hijacked: true,
    settlement: 'skim',
    earnedCredits: 84,
    cargo: { symbol: 'ORE', qty: 5, costCredits: 50 },
  });

  it('lists nothing before any bot is hacked, then lists each bot', () => {
    expect(planCopilotCommand({ kind: 'hack_list' }, withBots(freighter())).reply.text).toContain(
      'no hacked bots'
    );
    const plan = planCopilotCommand({ kind: 'hack_list' }, withBots(hacked));
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('You have 1 hacked bot');
    expect(plan.reply.text).toContain('settles to a skim');
    expect(plan.reply.text).toContain('84 CR earned');
    expect(plan.reply.text).toContain('5 ORE aboard');
  });

  it('reports the bot docked here, and says so when none is', () => {
    const here = planCopilotCommand({ kind: 'hack_status' }, withBots(hacked));
    expect(here.reply.text).toContain('Freighter Bot: running, docked at');
    const away = planCopilotCommand(
      { kind: 'hack_status' },
      withBots({ ...hacked, nodeId: 'tesla' })
    );
    expect(away.reply.text).toContain('No hacked freighter is docked here');
  });

  it('never names a port the ship has not revealed', () => {
    const state = buildCopilotState({
      hackBots: [{ ...hacked, nodeId: 'tesla' }],
      revealedNodeIds: ['sol'],
    });
    const text = planCopilotCommand({ kind: 'hack_list' }, state).reply.text;
    expect(text).toContain('a port you have not mapped');
    expect(text).not.toContain(state.universeNodes.tesla?.name ?? 'Tesla');
  });

  it('lists faults with the line and the cause, and says when there are none', () => {
    const faulted = {
      ...hacked,
      status: 'FAULT' as const,
      lastFaultDump: {
        line: 7,
        trace: 'NameError: x\n  at main (line 7)',
        memorySnapshot: {},
        capturedAtMs: 0,
      },
    };
    const text = planCopilotCommand({ kind: 'hack_fault' }, withBots(faulted)).reply.text;
    expect(text).toContain('Freighter Bot faulted at line 7');
    expect(text).toContain('NameError: x');
    expect(planCopilotCommand({ kind: 'hack_fault' }, withBots(hacked)).reply.text).toBe(
      'No hacked bot is faulted.'
    );
  });

  it('leaves out the line of a fault the engine found itself', () => {
    const faulted = {
      ...hacked,
      status: 'FAULT' as const,
      lastFaultDump: {
        line: 0,
        trace: 'CommandRejected: no lane',
        memorySnapshot: {},
        capturedAtMs: 0,
      },
    };
    expect(planCopilotCommand({ kind: 'hack_fault' }, withBots(faulted)).reply.text).not.toContain(
      ' at line'
    );
  });

  it('adds up earnings', () => {
    const text = planCopilotCommand({ kind: 'hack_earnings' }, withBots(hacked)).reply.text;
    expect(text).toContain('Freighter Bot: 84 CR earned');
    expect(text).toContain('Total: 84 CR');
    expectNoNpcWord(text);
  });
});
