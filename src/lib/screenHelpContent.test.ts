import { describe, expect, it } from 'vitest';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import {
  ORBITING_BODY_HELP_BY_COLONY,
  SCREEN_HELP_CONTENT,
  TAB_HELP_CONTENT,
  resolveScreenHelp,
  resolveTabHelp,
  type ScreenHelpId,
} from './screenHelpContent';
import type { DrawerTabId } from './featureFlags';
import { SHELL_SUBTABS, SHELL_TABS } from './shellTabs';

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

describe('SCREEN_HELP_CONTENT', () => {
  it('keeps every entry under 90 words so it fits a small phone without scrolling', () => {
    for (const entry of Object.values(SCREEN_HELP_CONTENT)) {
      const words = wordCount([entry.summary, ...entry.nextSteps].join(' '));
      expect(words, `${entry.id} word count`).toBeLessThan(90);
      expect(words, `${entry.id} is not empty`).toBeGreaterThan(0);
    }
  });

  it('never exposes internal identifiers in player copy', () => {
    for (const entry of Object.values(SCREEN_HELP_CONTENT)) {
      const copy = [entry.title, entry.summary, ...entry.nextSteps].join(' ');
      expect(copy, entry.id).not.toMatch(/[A-Z]{3,}_[A-Z_]+/);
      expect(copy, entry.id).not.toMatch(/gamePhase|minigame|stateCha|component/i);
    }
  });

  it('never repeats the screen title inside the body copy', () => {
    for (const entry of Object.values(SCREEN_HELP_CONTENT)) {
      if (entry.id === 'fallback') continue;
      const body = [entry.summary, ...entry.nextSteps].join(' ');
      expect(body, entry.id).not.toContain(entry.title);
    }
  });
});

describe('orbit help by colony state', () => {
  const variants = Object.entries(ORBITING_BODY_HELP_BY_COLONY);

  it('keeps every variant one help screen under 90 words, with no title or identifiers in the copy', () => {
    for (const [stage, entry] of variants) {
      const body = [entry.summary, ...entry.nextSteps].join(' ');
      expect(entry.id, stage).toBe('orbiting-body');
      expect(wordCount(body), `${stage} word count`).toBeLessThan(90);
      expect(body, stage).not.toContain(entry.title);
      expect(body, stage).not.toMatch(/[A-Z]{3,}_[A-Z_]+|gamePhase|minigame|component/i);
    }
  });

  it('explains the colony, the victory link and where the proceeds are, in every state', () => {
    const none = ORBITING_BODY_HELP_BY_COLONY.none.nextSteps.join(' ');
    expect(none).toMatch(/Build a Colony: Pay 500 CR/);
    expect(none).toMatch(/118 elements/);
    const building = ORBITING_BODY_HELP_BY_COLONY.establishing;
    expect(building.summary).toMatch(/2× as long/);
    expect(building.nextSteps.join(' ')).toMatch(/Comms, Financials/);
    expect(building.nextSteps.join(' ')).toMatch(/118 elements/);
    const active = ORBITING_BODY_HELP_BY_COLONY.active.nextSteps.join(' ');
    expect(active).toMatch(/Financials/);
    expect(active).toMatch(/Victory/);
  });

  it('resolves the variant for the orbited body’s colony, and none when it is not given', () => {
    expect(resolveScreenHelp({ phase: 'ORBITING_BODY' })).toBe(ORBITING_BODY_HELP_BY_COLONY.none);
    expect(resolveScreenHelp({ phase: 'ORBITING_BODY', colony: 'none' })).toBe(
      ORBITING_BODY_HELP_BY_COLONY.none
    );
    expect(resolveScreenHelp({ phase: 'ORBITING_BODY', colony: 'establishing' })).toBe(
      ORBITING_BODY_HELP_BY_COLONY.establishing
    );
    expect(resolveScreenHelp({ phase: 'ORBITING_BODY', colony: 'active' })).toBe(
      ORBITING_BODY_HELP_BY_COLONY.active
    );
  });

  it('keeps the colony copy to the orbit screen and lets an expanded drawer tab win', () => {
    expect(resolveScreenHelp({ phase: 'STAR_SYSTEM_HUB', colony: 'active' }).id).toBe(
      'star-system-hub'
    );
    expect(
      resolveScreenHelp({ phase: 'ORBITING_BODY', colony: 'active', expandedTab: 'financials' }).id
    ).toBe('tab-financials');
  });
});

describe('resolveScreenHelp', () => {
  const phaseCases: readonly (readonly [GamePhase, ScreenHelpId])[] = [
    ['INSTALL_GATE', 'install-gate'],
    ['SPACEPORT_WELCOME', 'spaceport-welcome'],
    ['STAR_SYSTEM_HUB', 'star-system-hub'],
    ['SPACEPORT_MARKET', 'spaceport-market'],
    ['SPACEPORT_JOB_BOARD', 'job-board'],
    ['IN_TRANSIT', 'in-transit'],
    ['ORBITING_BODY', 'orbiting-body'],
    ['LANDED_MINING', 'surface-mining'],
    ['PIRATE_LOSS', 'breach-report'],
  ];

  it.each(phaseCases)('maps %s to %s', (phase, id) => {
    expect(resolveScreenHelp({ phase }).id).toBe(id);
  });

  it('maps the pirate and landing minigames to their own guidance', () => {
    expect(resolveScreenHelp({ phase: 'MINIGAME', minigameKind: 'SIGNAL_JAMMER' }).id).toBe(
      'pirate-ambush'
    );
    expect(resolveScreenHelp({ phase: 'MINIGAME', minigameKind: 'MINING_PROBE_LANDER' }).id).toBe(
      'landing-approach'
    );
    expect(resolveScreenHelp({ phase: 'MINIGAME', minigameKind: 'ORBITAL_PLANET_SCANR' }).id).toBe(
      'orbiting-body'
    );
  });

  it('falls back for other minigames and for a bankrupt ending', () => {
    expect(resolveScreenHelp({ phase: 'MINIGAME', minigameKind: 'CARGO_SNAG' }).id).toBe(
      'fallback'
    );
    expect(resolveScreenHelp({ phase: 'MINIGAME' }).id).toBe('fallback');
    expect(resolveScreenHelp({ phase: 'END_GAME', endGameOutcome: 'BANKRUPTCY' }).id).toBe(
      'fallback'
    );
    expect(resolveScreenHelp({ phase: 'END_GAME' }).id).toBe('fallback');
  });

  it('maps a Codex victory ending to the victory guidance', () => {
    expect(resolveScreenHelp({ phase: 'END_GAME', endGameOutcome: 'CODEX_VICTORY' }).id).toBe(
      'codex-victory'
    );
  });

  it('falls back to the screen guidance when the drawer is collapsed', () => {
    expect(resolveScreenHelp({ phase: 'STAR_SYSTEM_HUB', expandedTab: null }).id).toBe(
      'star-system-hub'
    );
    expect(resolveScreenHelp({ phase: 'STAR_SYSTEM_HUB' }).id).toBe('star-system-hub');
  });
});

describe('drawer sub-tab help', () => {
  const subTabCases: readonly (readonly [DrawerTabId, ScreenHelpId])[] = [
    ['cargo', 'tab-hold'],
    ['chat', 'tab-starbot'],
    ['probes', 'tab-probes'],
    ['pybot', 'tab-pybot'],
    ['log', 'tab-log'],
    ['notes', 'tab-notes'],
    ['hackedBots', 'tab-hacked-bots'],
    ['financials', 'tab-financials'],
    ['loans', 'tab-loans'],
    ['game', 'tab-game'],
    ['starbotOptions', 'tab-starbot-options'],
    ['debug', 'tab-developer'],
    ['achievements', 'tab-milestones'],
    ['next', 'tab-next'],
    ['elements', 'tab-elements'],
  ];

  it.each(subTabCases)('resolves the %s sub-tab to %s', (panel, id) => {
    expect(TAB_HELP_CONTENT[panel].id).toBe(id);
    expect(resolveTabHelp(panel).id).toBe(id);
    expect(SCREEN_HELP_CONTENT[id]).toBe(TAB_HELP_CONTENT[panel]);
  });

  it.each(subTabCases)('an expanded %s sub-tab overrides the screen guidance', (panel, id) => {
    expect(resolveScreenHelp({ phase: 'STAR_SYSTEM_HUB', expandedTab: panel }).id).toBe(id);
    expect(
      resolveScreenHelp({ phase: 'MINIGAME', minigameKind: 'SIGNAL_JAMMER', expandedTab: panel }).id
    ).toBe(id);
  });

  it('gives every sub-tab of every phone tab its own entry', () => {
    const panels = SHELL_TABS.flatMap((tab) => SHELL_SUBTABS[tab].map((sub) => sub.panel));
    const ids = panels.map((panel) => TAB_HELP_CONTENT[panel].id);
    expect(new Set(ids).size).toBe(panels.length);
    expect(panels).toHaveLength(subTabCases.length);
  });

  it('covers every sub-tab with player-facing copy', () => {
    for (const [panel] of subTabCases) {
      const entry = TAB_HELP_CONTENT[panel];
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.summary.length).toBeGreaterThan(0);
      expect(entry.nextSteps.length).toBeGreaterThan(0);
    }
  });

  it('explains the spoken replies on the StarBot sub-tab and where to choose the voice', () => {
    const steps = TAB_HELP_CONTENT.chat.nextSteps.join(' ');
    expect(steps).toMatch(/speaker/i);
    expect(steps).toMatch(/Stop/);
    expect(steps).toMatch(/Game tab.s Options sub-tab/);
  });

  it('explains every voice option on the StarBot Options sub-tab', () => {
    const { nextSteps } = TAB_HELP_CONTENT.starbotOptions;
    for (const option of ['Speak Replies', 'Voice', 'Rate', 'Pitch', 'Test Voice']) {
      expect(
        nextSteps.some((step) => step.startsWith(`${option}:`)),
        option
      ).toBe(true);
    }
  });

  it('shows the StarBot command examples only on the StarBot sub-tab', () => {
    const withExamples = subTabCases
      .filter(([panel]) => TAB_HELP_CONTENT[panel].commandExamples)
      .map(([panel]) => panel);
    expect(withExamples).toEqual(['chat']);
  });
});
