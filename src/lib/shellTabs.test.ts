import { describe, expect, it } from 'vitest';
import { panelForShellTab, shellTabFor, visibleShellTabs } from './shellTabs';

describe('shell tabs', () => {
  it('maps every panel to a phone tab; Game and Debug have none', () => {
    expect(shellTabFor('nav')).toBe('map');
    expect(shellTabFor('cargo')).toBe('hold');
    expect(shellTabFor('achievements')).toBe('missions');
    expect(shellTabFor('chat')).toBe('comms');
    expect(shellTabFor('log')).toBe('comms');
    expect(shellTabFor('game')).toBe('here');
    expect(shellTabFor('debug')).toBe('here');
  });

  it('opens a tab on its first panel, or keeps the current panel when it already belongs there', () => {
    expect(panelForShellTab('comms', 'nav')).toBe('log');
    expect(panelForShellTab('comms', 'log')).toBe('log');
    expect(panelForShellTab('comms', 'chat')).toBe('chat');
    expect(panelForShellTab('map', 'log')).toBe('nav');
  });

  it('lists Here plus each tab that has a panel, in tab-bar order', () => {
    expect(visibleShellTabs(['log', 'nav'])).toEqual(['here', 'map', 'comms']);
    expect(visibleShellTabs(['game', 'debug'])).toEqual(['here']);
  });
});
