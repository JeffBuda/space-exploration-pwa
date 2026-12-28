import { describe, expect, it } from 'vitest';
import {
  SHELL_SUBTABS,
  deckPanelFor,
  SHELL_TABS,
  panelForShellTab,
  shellTabFor,
  subTabsFor,
  visibleShellTabs,
} from './shellTabs';

describe('shell tabs', () => {
  it('maps every panel to a phone tab in Game | Missions | Hold | Comms order; the Star Map is the screen, not a tab', () => {
    expect(shellTabFor('cargo')).toBe('hold');
    expect(shellTabFor('achievements')).toBe('missions');
    expect(shellTabFor('chat')).toBe('comms');
    expect(shellTabFor('log')).toBe('comms');
    expect(shellTabFor('financials')).toBe('comms');
    expect(shellTabFor('game')).toBe('game');
    expect(shellTabFor('starbotOptions')).toBe('game');
    expect(shellTabFor('debug')).toBe('game');
    expect(shellTabFor('next')).toBe('missions');
    expect(shellTabFor('elements')).toBe('missions');
  });

  it('agrees every sub-tab panel with the tab it sits under', () => {
    for (const tab of SHELL_TABS) {
      for (const sub of SHELL_SUBTABS[tab]) {
        expect(shellTabFor(sub.panel), sub.label).toBe(tab);
      }
    }
  });

  it('opens a tab on its first panel, or keeps the current panel when it already belongs there', () => {
    expect(panelForShellTab('comms', 'cargo')).toBe('chat');
    expect(panelForShellTab('comms', 'log')).toBe('log');
    expect(panelForShellTab('comms', 'financials')).toBe('financials');
    expect(panelForShellTab('hold', 'log')).toBe('cargo');
    expect(panelForShellTab('game', 'cargo')).toBe('game');
    expect(panelForShellTab('game', 'debug')).toBe('debug');
    expect(panelForShellTab('missions', 'cargo')).toBe('achievements');
    expect(panelForShellTab('missions', 'elements')).toBe('elements');
  });

  it('offers the Developer sub-tab only when enabled; PyBot is always offered on Comms', () => {
    expect(subTabsFor('game', false).map((sub) => sub.label)).toEqual(['Game', 'StarBot Options']);
    expect(subTabsFor('game', true).map((sub) => sub.label)).toEqual([
      'Game',
      'StarBot Options',
      'Developer',
    ]);
    expect(subTabsFor('hold', false).map((sub) => sub.label)).toEqual(['Hold']);
    expect(subTabsFor('comms', false).map((sub) => sub.label)).toEqual([
      'StarBot',
      'Probes',
      'PyBot',
      'Log',
      'Financials',
      'Loans',
      'Notes',
      'Hacked Bots',
    ]);
  });

  it('lists each tab that has a panel, in tab-bar order', () => {
    expect(visibleShellTabs(['log', 'cargo'])).toEqual(['hold', 'comms']);
    expect(visibleShellTabs(['game', 'debug'])).toEqual(['game']);
    expect(visibleShellTabs(['debug', 'achievements', 'cargo', 'chat'])).toEqual([
      'game',
      'missions',
      'hold',
      'comms',
    ]);
  });
});

describe('the desktop rail', () => {
  it('shows the one Goals panel where the phone has Milestones, Next and Elements', () => {
    expect(deckPanelFor('next')).toBe('achievements');
    expect(deckPanelFor('elements')).toBe('achievements');
    expect(deckPanelFor('achievements')).toBe('achievements');
  });

  it('leaves every other panel as it is', () => {
    expect(deckPanelFor('cargo')).toBe('cargo');
    expect(deckPanelFor('game')).toBe('game');
    expect(deckPanelFor('hackedBots')).toBe('hackedBots');
  });
});
