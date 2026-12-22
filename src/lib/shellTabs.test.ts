import { describe, expect, it } from 'vitest';
import {
  SHELL_SUBTABS,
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
    expect(shellTabFor('pybot')).toBe('comms');
    expect(shellTabFor('drones')).toBe('comms');
    expect(shellTabFor('log')).toBe('comms');
    expect(shellTabFor('financials')).toBe('comms');
    expect(shellTabFor('game')).toBe('game');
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

  it('offers the Developer and PyBot sub-tabs only when enabled', () => {
    expect(subTabsFor('game', false).map((sub) => sub.label)).toEqual(['Game']);
    expect(subTabsFor('game', true).map((sub) => sub.label)).toEqual(['Game', 'Developer']);
    expect(subTabsFor('hold', false).map((sub) => sub.label)).toEqual(['Hold']);
    expect(subTabsFor('comms', false, false).map((sub) => sub.label)).toEqual([
      'StarBot',
      'Drones',
      'Log',
      'Financials',
      'Loans',
    ]);
    expect(subTabsFor('comms', false, true).map((sub) => sub.label)).toEqual([
      'StarBot',
      'PyBot',
      'Drones',
      'Log',
      'Financials',
      'Loans',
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
