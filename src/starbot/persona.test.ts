/**
 * Persona copy check (DLG-010, GRD-036).
 */

import { describe, expect, it } from 'vitest';
import { BANNED_PHRASES, checkPersona } from './persona';

describe('checkPersona', () => {
  it('passes terse sb copy', () => {
    expect(checkPersona('Docked at Sol. Warp engaged.')).toEqual([]);
  });

  it('bans generic assistant phrases', () => {
    for (const phrase of BANNED_PHRASES) {
      expect(checkPersona(`${phrase}, commander.`)).toContain(phrase);
    }
  });

  it('bans emoji', () => {
    expect(checkPersona('Warping to Sol 🚀')).toContain('emoji');
  });

  it('matches phrases case-insensitively', () => {
    expect(checkPersona("I'D BE HAPPY TO help.")).toContain("I'd be happy to");
  });
});
