import { describe, expect, it } from 'vitest';
import { defaultScriptOf } from '@/engine/hackBotTemplates';
import { seededTestBot } from '@/test/hackBotFixtures';
import { checkHackBotScript } from './hackBotScriptCheck';

describe('checkHackBotScript', () => {
  const bot = seededTestBot();

  it('returns null for a script that may arm', () => {
    expect(checkHackBotScript(defaultScriptOf(bot), bot.dummyAccountLabel)).toBeNull();
  });

  it('returns the reason a script may not arm', () => {
    expect(checkHackBotScript('', bot.dummyAccountLabel)).toBe('The script is empty.');
    expect(checkHackBotScript('x = 1', bot.dummyAccountLabel)).toContain('def on_tick');
  });
});
