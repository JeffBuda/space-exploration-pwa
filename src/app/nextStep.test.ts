import { describe, expect, it } from 'vitest';
import { walk } from '@/test/autopilotWalk';
import { resolveNextStepText } from './nextStep';

describe('resolveNextStepText', () => {
  it('writes one Next line for every phase the autopilot visits', () => {
    const phases = new Set<string>();
    walk(
      '53',
      (state) => {
        const text = resolveNextStepText(state);
        expect(text.startsWith('Next: ')).toBe(true);
        expect(text).toMatch(/[.!?]$/);
        expect(text).not.toMatch(/\d+\.\d{2,}/);
        phases.add(state.gamePhase);
      },
      600
    );
    expect(phases.size).toBeGreaterThan(5);
  });

  it('names systems and bodies instead of ids', () => {
    let named = false;
    walk(
      '53',
      (state) => {
        if (state.gamePhase !== 'STAR_SYSTEM_HUB') return;
        const text = resolveNextStepText(state);
        const names = Object.values(state.universeNodes).map((n) => n.name);
        named ||= names.some((name) => text.includes(name));
      },
      300
    );
    expect(named).toBe(true);
  });
});
