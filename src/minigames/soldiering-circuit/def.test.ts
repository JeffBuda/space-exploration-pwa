import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { SOLDIERING_CIRCUIT_BINDING } from './def';

describe('Soldiering binding', () => {
  it('can be started from the star system hub only', () => {
    const base = createInitialGameState('soldiering-binding');
    const hub = { ...base, gamePhase: 'STAR_SYSTEM_HUB' as const };
    const elsewhere = { ...base, gamePhase: 'IN_TRANSIT' as const };
    expect(SOLDIERING_CIRCUIT_BINDING.startable?.(hub)).toBe(true);
    expect(SOLDIERING_CIRCUIT_BINDING.startable?.(elsewhere)).toBe(false);
  });
});
