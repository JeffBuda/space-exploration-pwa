/** Persona copy check (DLG-010, GRD-036). */

import { describe, expect, it } from 'vitest';
import { META_INTENTS, ledgerIntents } from '@/playkit';
import { BANNED_PHRASES, checkPersona } from './persona';

describe('checkPersona', () => {
  it('passes terse sb copy', () => {
    expect(checkPersona('Docked at Sol. Warp engaged.')).toEqual([]);
  });

  it('allows digits and the characters # and *, which are not emoji', () => {
    expect(checkPersona('Warp 3 hops. Option #2 costs 40 EN *')).toEqual([]);
  });

  it('bans generic assistant phrases', () => {
    for (const phrase of BANNED_PHRASES) {
      expect(checkPersona(`${phrase}, commander.`)).toContain(phrase);
    }
  });

  it('bans emoji, flags, and keycaps', () => {
    expect(checkPersona('Warping to Sol 🚀')).toContain('emoji');
    expect(checkPersona('Flag 🇺🇸')).toContain('emoji');
    expect(checkPersona('Press 1️⃣')).toContain('emoji');
  });

  it('matches phrases case-insensitively', () => {
    expect(checkPersona("I'D BE HAPPY TO help.")).toContain("I'd be happy to");
  });

  it('passes the speech template of every intent', () => {
    for (const { key, intent } of ledgerIntents()) {
      expect(checkPersona(intent.speechTemplate({}).text), key).toEqual([]);
    }
  });

  it('passes the speech of every reserved command', () => {
    for (const meta of META_INTENTS) {
      expect(checkPersona(meta.speechTemplate({}).text), meta.name).toEqual([]);
    }
  });
});
