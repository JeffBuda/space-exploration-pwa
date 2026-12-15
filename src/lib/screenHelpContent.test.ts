import { describe, expect, it } from 'vitest';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { SCREEN_HELP_CONTENT, resolveScreenHelp, type ScreenHelpId } from './screenHelpContent';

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
});
