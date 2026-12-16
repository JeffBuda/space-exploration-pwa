import { describe, expect, it } from 'vitest';
import { panelForShellTab, shellTabFor, visibleShellTabs } from './shellTabs';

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
  });

  it('opens a tab on its first panel, or keeps the current panel when it already belongs there', () => {
    expect(panelForShellTab('comms', 'nav')).toBe('chat');
    expect(panelForShellTab('comms', 'log')).toBe('log');
    expect(panelForShellTab('comms', 'financials')).toBe('financials');
    expect(panelForShellTab('nav', 'log')).toBe('nav');
    expect(panelForShellTab('game', 'nav')).toBe('game');
    expect(panelForShellTab('game', 'debug')).toBe('debug');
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
