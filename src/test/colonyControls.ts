import { vi } from 'vitest';
import type { ColonyCriterion, ColonyCriterionId } from '@/engine/colony.types';
import type { ColonyGuideTier } from '@/components/screens/ColonyGuideSheet';
import type { OrbitingColonyControls } from '@/components/screens/OrbitingColony';

const CRITERION_LABELS: readonly (readonly [ColonyCriterionId, string])[] = [
  ['orbiting', 'Orbiting this body'],
  ['no-colony', 'No colony on it yet'],
  ['funds', '500 CR upfront'],
];

/** The first three tiers of the build schedule, as the app builds them from the engine. */
export const GUIDE_TIERS: readonly ColonyGuideTier[] = [
  { tier: 1, buildSeconds: 600, hourlyPayoutCr: 15 },
  { tier: 2, buildSeconds: 1200, hourlyPayoutCr: 30 },
  { tier: 3, buildSeconds: 2400, hourlyPayoutCr: 45 },
];

/** The three colony rules, each met unless it has a reason in `unmet`. */
export function criteriaWith(
  unmet: Partial<Record<ColonyCriterionId, string>> = {}
): ColonyCriterion[] {
  return CRITERION_LABELS.map(([id, label]) => {
    const reason = unmet[id] ?? null;
    return { id, label, met: reason === null, reason };
  });
}

/** Orbit colony controls with every rule met and no colony yet; spies on each action. */
export function colonyControls(
  overrides: Partial<OrbitingColonyControls> = {}
): OrbitingColonyControls {
  return {
    criteria: criteriaWith(),
    status: { kind: 'none' },
    guideTiers: GUIDE_TIERS,
    onEstablish: vi.fn(),
    onFinish: vi.fn(),
    onRemove: vi.fn(),
    ...overrides,
  };
}
