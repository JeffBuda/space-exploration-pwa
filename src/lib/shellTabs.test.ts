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
  it('maps every panel to a phone tab in Game | Missions | Hold | Comms | Nav order', () => {
    expect(shellTabFor('nav')).toBe('nav');
    expect(shellTabFor('cargo')).toBe('hold');
    expect(shellTabFor('achievements')).toBe('missions');
    expect(shellTabFor('chat')).toBe('comms');
    expect(shellTabFor('log')).toBe('comms');
    expect(shellTabFor('financials')).toBe('comms');
    expect(shellTabFor('game')).toBe('game');
    expect(shellTabFor('debug')).toBe('game');
    expect(shellTabFor('route')).toBe('nav');
    expect(shellTabFor('probe')).toBe('nav');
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
    expect(panelForShellTab('comms', 'nav')).toBe('chat');
    expect(panelForShellTab('comms', 'log')).toBe('log');
    expect(panelForShellTab('comms', 'financials')).toBe('financials');
    expect(panelForShellTab('nav', 'log')).toBe('nav');
    expect(panelForShellTab('game', 'nav')).toBe('game');
    expect(panelForShellTab('game', 'debug')).toBe('debug');
    expect(panelForShellTab('missions', 'nav')).toBe('achievements');
    expect(panelForShellTab('missions', 'elements')).toBe('elements');
    expect(panelForShellTab('nav', 'route')).toBe('route');
    expect(panelForShellTab('nav', 'probe')).toBe('probe');
  });

  it('offers the Developer sub-tab only where the build shows it', () => {
    expect(subTabsFor('game', false).map((sub) => sub.label)).toEqual(['Game']);
    expect(subTabsFor('game', true).map((sub) => sub.label)).toEqual(['Game', 'Developer']);
    expect(subTabsFor('nav', false).map((sub) => sub.label)).toEqual(['Map', 'Route', 'Probe']);
  });

  it('lists each tab that has a panel, in tab-bar order', () => {
    expect(visibleShellTabs(['log', 'nav'])).toEqual(['comms', 'nav']);
    expect(visibleShellTabs(['game', 'debug'])).toEqual(['game']);
    expect(visibleShellTabs(['debug', 'achievements', 'cargo', 'nav', 'chat'])).toEqual([
      'game',
      'missions',
      'hold',
      'comms',
      'nav',
    ]);
  });
});
