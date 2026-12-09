/**
 * Registry completeness (G-07, G-16): everything a game in the list must come with. The check is a
 * pure function over what it is given, so a test can hand it a game with a piece missing and see
 * the gap named.
 */
import type { MinigameBinding } from '@/engine/minigames/bind';
import type { MinigameDebugGame } from '@/lib/minigameDebug.types';
import type { MinigameUi } from '@/minigames/host/hostTypes';

export interface RegistryParts {
  /** The games in the list, by kind. */
  readonly bindings: Readonly<Record<string, MinigameBinding>>;
  /** The screens, by kind. */
  readonly uis: Readonly<Record<string, MinigameUi | undefined>>;
  /** The source text of every story file under `src/stories/03-Minigames`. */
  readonly storySources: readonly string[];
  /** The kinds that have a brief in `docs/minigames/briefs`, by the id in its front matter. */
  readonly briefIds: ReadonlySet<string>;
  /** The Debug tab's sections. */
  readonly debugGames: readonly MinigameDebugGame[];
}

const TRAIT_KEYS = ['cadence', 'onBody', 'routeLocked', 'inTransitFamily'] as const;

function paramGaps(kind: string, binding: MinigameBinding): readonly string[] {
  return binding.params.flatMap((spec) => {
    const whole = [spec.min, spec.max, spec.default].every(Number.isInteger);
    const ordered = spec.min <= spec.default && spec.default <= spec.max;
    const texts = [spec.label, spec.unit, spec.effect].every((text) => text.length > 0);
    return whole && ordered && texts ? [] : [`${kind}: param ${spec.id} is not valid`];
  });
}

/** The pieces a game lacks, each named by game and piece; empty when the registry is complete. */
export function findRegistryGaps(parts: RegistryParts): readonly string[] {
  return Object.entries(parts.bindings).flatMap(([kind, binding]) => {
    const gaps: string[] = [];
    if (binding.kind !== kind) gaps.push(`${kind}: the list keys it as ${binding.kind}`);
    const ui = parts.uis[kind];
    if (!ui) gaps.push(`${kind}: no MINIGAME_UIS entry`);
    else if (typeof ui.Container !== 'function' || typeof ui.Dock !== 'function') {
      gaps.push(`${kind}: its MINIGAME_UIS entry has no Container and Dock`);
    }
    if (!parts.storySources.some((source) => source.includes(`sandboxStories('${kind}'`))) {
      gaps.push(`${kind}: no Playable story (sandboxStories) in src/stories/03-Minigames`);
    }
    if (!parts.briefIds.has(kind)) gaps.push(`${kind}: no brief in docs/minigames/briefs`);
    if (!parts.debugGames.some((game) => game.kind === kind)) {
      gaps.push(`${kind}: no Debug tab section, so no export button`);
    }
    if (TRAIT_KEYS.some((key) => binding.traits[key] === undefined)) {
      gaps.push(`${kind}: its phase traits are incomplete`);
    }
    if (binding.assistThreshold < 1 || binding.assistThreshold > 100) {
      gaps.push(`${kind}: its assist threshold is not a d100 target`);
    }
    return [...gaps, ...paramGaps(kind, binding)];
  });
}
