/**
 * US-CP-03: progressive, phase-scoped help. The overview fits the current screen
 * and stays compact; drill-downs list one catalog category each; `help all`
 * lists everything. Examples are derived from `INTENTS`, never a second list.
 */
import { describe, expect, it } from 'vitest';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { helpCommandForTokens, helpQuickPrompts, helpText } from './copilotHelp';
import { planCopilotCommand } from './copilotPlanner';
import { parseCopilotCommand } from './shipCopilotParser';

function stateAt(gamePhase: GamePhase): GameState {
  return buildCopilotState({ gamePhase });
}

function helpReply(input: string, state: GameState): string {
  const proposal = parseCopilotCommand(input, state);
  if (proposal?.command?.kind !== 'help') {
    throw new Error(`"${input}" did not parse as help: ${proposal?.rejection ?? 'no proposal'}`);
  }
  return planCopilotCommand(proposal.command, state).reply.text;
}

describe('phase-scoped help overview', () => {
  it('is at most eight lines and names the current screen', () => {
    for (const gamePhase of [
      'IN_TRANSIT',
      'STAR_SYSTEM_HUB',
      'ORBITING_BODY',
      'LANDED_MINING',
      'SPACEPORT_MARKET',
    ] satisfies GamePhase[]) {
      const text = helpReply('help', stateAt(gamePhase));
      expect(text.split('\n').length, gamePhase).toBeLessThanOrEqual(8);
      expect(text, gamePhase).toContain('screen (Sol)');
    }
  });

  it('differs by phase and never advertises out-of-phase commands as actionable', () => {
    const transit = helpReply('help', stateAt('IN_TRANSIT'));
    expect(transit).toContain('abort');
    expect(transit).not.toContain('• mine');
    expect(transit).not.toContain('• buy');

    const hub = helpReply('help', stateAt('STAR_SYSTEM_HUB'));
    expect(hub).toContain('• go to <system>');
    expect(hub).toContain('• scan');
    expect(hub).not.toContain('• buy');
    expect(hub).not.toContain('• mine');

    const orbiting = helpReply('help', stateAt('ORBITING_BODY'));
    expect(orbiting).toContain('• scan');
    expect(orbiting).toContain('• land');

    const landed = helpReply('help', stateAt('LANDED_MINING'));
    expect(landed).toContain('• mine <element>');
    expect(landed).not.toContain('• buy');

    const market = helpReply('help', stateAt('SPACEPORT_MARKET'));
    expect(market).toContain('• buy <element>');
    expect(market).toContain('• sell <element>');
    expect(market).not.toContain('• mine');
  });

  it('lists the help topics, and "help me" is the same overview', () => {
    const state = buildCopilotState();
    const text = helpText(state, undefined, undefined);
    expect(text).toContain('"help navigation"');
    expect(text).toContain('"help mining"');
    expect(text).toContain('"help market"');
    expect(text).toContain('"help contracts"');
    expect(text).toContain('"help all"');
    expect(helpReply('help me', state)).toBe(text);
  });

  it('routes the help aliases to the same phase overview', () => {
    const state = buildCopilotState();
    const overview = helpReply('help', state);
    for (const line of ['What can I say?', 'Show examples', 'How do I use StarBot?']) {
      expect(parseCopilotCommand(line, state)?.command, line).toEqual({ kind: 'help' });
      expect(helpReply(line, state), line).toBe(overview);
      expect(helpReply(line, state).split('\n').length, line).toBeLessThanOrEqual(8);
    }
  });

  it('keeps an unknown topic honest instead of guessing', () => {
    const text = helpReply('help banana', buildCopilotState());
    expect(text).toContain('I don\'t have a "banana" topic');
    expect(text.split('\n').length).toBeLessThanOrEqual(8);
  });
});

describe('help drill-downs', () => {
  it.each([
    ['help navigation', 'Navigation:', 'warp'],
    ['help mining', 'Scanning & mining:', 'mine <element>'],
    ['help scan', 'Scanning & mining:', 'scan'],
    ['help market', 'Market:', 'buy <element>'],
    ['help probes', 'Probes:', 'buy recon probes'],
    ['help contracts', 'Contracts:', 'accept contract 1'],
    ['help system', 'Navigation:', 'go to <system>'],
  ])('%s lists its category from the catalog', (input, label, example) => {
    const text = helpReply(input, buildCopilotState());
    expect(text).toContain(label);
    expect(text).toContain(`• ${example}`);
  });

  it('"help all" and "list all commands" list every category', () => {
    const state = buildCopilotState();
    for (const input of ['help all', 'list all commands']) {
      const text = helpReply(input, state);
      expect(text).toContain('All commands I understand:');
      expect(text).toContain('Navigation');
      expect(text).toContain('Scanning & mining');
      expect(text).toContain('Contracts:'.replace(':', ''));
      expect(text).toContain('buy <element>');
      expect(text).toContain('mine <element>');
    }
  });

  it('parses the topic word into the command', () => {
    expect(helpCommandForTokens(['help', 'navigation'])).toEqual({
      kind: 'help',
      topic: 'navigation',
    });
    expect(helpCommandForTokens(['help'])).toEqual({ kind: 'help' });
    expect(helpCommandForTokens(['list', 'all', 'commands'])).toEqual({
      kind: 'help',
      topic: 'all',
    });
    expect(parseCopilotCommand('help contracts', buildCopilotState())?.command).toEqual({
      kind: 'help',
      topic: 'contracts',
    });
  });

  it('a negation never runs a help topic as an order', () => {
    const proposal = parseCopilotCommand("don't show help mining", buildCopilotState());
    expect(proposal?.command?.kind).not.toBe('help');
  });
});

describe('help quick prompts', () => {
  it('offers two or three complete, placeholder-free phrases for the screen', () => {
    for (const gamePhase of [
      'STAR_SYSTEM_HUB',
      'IN_TRANSIT',
      'LANDED_MINING',
      'SPACEPORT_MARKET',
    ] as const) {
      const prompts = helpQuickPrompts(stateAt(gamePhase), undefined);
      expect(prompts.length, gamePhase).toBeGreaterThanOrEqual(2);
      expect(prompts.length, gamePhase).toBeLessThanOrEqual(3);
      for (const prompt of prompts) expect(prompt, gamePhase).not.toContain('<');
    }
    const hub = helpQuickPrompts(stateAt('STAR_SYSTEM_HUB'), undefined);
    expect(hub).toContain('help navigation');
    const transit = helpQuickPrompts(stateAt('IN_TRANSIT'), undefined);
    expect(transit.join(' ')).not.toContain('mine');
    expect(transit.join(' ')).not.toContain('buy');
  });

  it('leads with the scan on an unscanned system, and with the way to a frontier otherwise', () => {
    // Fixture hub: Sol scanned, Tesla an unscanned frontier on the chart. A system is only
    // scanned from inside it, so the chip sets course for Tesla instead of scanning it.
    const hub = stateAt('STAR_SYSTEM_HUB');
    expect(helpQuickPrompts(hub, undefined)?.at(0)).toBe('select Tesla');
    const route = planCopilotCommand(
      parseCopilotCommand('select Tesla', hub)?.command ?? { kind: 'help' },
      hub
    );
    expect(route.blocked).toBeNull();
    const onFrontier = buildCopilotState({ scannedSystemIds: [] });
    expect(helpQuickPrompts(onFrontier, undefined)?.at(0)).toBe('scan');
    const charted = buildCopilotState({ scannedSystemIds: ['sol', 'kepler-186', 'tesla'] });
    expect(helpQuickPrompts(charted, undefined).join(' ')).not.toContain('select Tesla');
    for (const state of [hub, onFrontier, charted]) {
      expect(helpQuickPrompts(state, undefined).join(' ')).not.toContain('scan frontier');
    }
  });

  it('rides on the help reply so the chat can render chips under it', () => {
    const plan = planCopilotCommand({ kind: 'help' }, buildCopilotState());
    expect(plan.reply.quickPrompts?.length).toBeGreaterThanOrEqual(2);
    expect(plan.actions).toEqual([]);
    expect(plan.blocked).toBeNull();
  });
});
