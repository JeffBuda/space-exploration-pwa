import { describe, expect, it } from 'vitest';
import { validateHackBotScript } from '@/engine/hackBotExecutor';
import { HACK_BOT_PRESETS, HACK_GUIDE_TIPS } from './hackBotPresets';
import { expectNoNpcWord } from '@/test/noNpcCopy';

describe('HACK_BOT_PRESETS', () => {
  it('has exactly six presets with unique ids and non-empty code', () => {
    expect(HACK_BOT_PRESETS).toHaveLength(6);
    expect(new Set(HACK_BOT_PRESETS.map((preset) => preset.id)).size).toBe(6);
    for (const preset of HACK_BOT_PRESETS) {
      expect(preset.code.trim()).not.toBe('');
    }
  });

  it('covers each account mode exactly once', () => {
    const modes = HACK_BOT_PRESETS.map((preset) => preset.accountMode).sort();
    expect(modes).toEqual(['full', 'periodic', 'pivot', 'recon', 'skim', 'strip']);
  });

  it('keeps every snippet a script that passes the arm validator', () => {
    for (const preset of HACK_BOT_PRESETS) {
      expect(validateHackBotScript(preset.code), preset.id).toEqual({ ok: true });
    }
  });

  it('uses no NPC wording in label or summary', () => {
    for (const preset of HACK_BOT_PRESETS) {
      expectNoNpcWord(preset.label);
      expectNoNpcWord(preset.summary);
    }
  });
});

describe('HACK_GUIDE_TIPS', () => {
  it('uses no NPC wording in any title or body', () => {
    for (const tip of HACK_GUIDE_TIPS) {
      expectNoNpcWord(tip.title);
      expectNoNpcWord(tip.body);
    }
  });
});
