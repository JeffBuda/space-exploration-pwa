/**
 * Pure Recon Probe tier alias vocabulary and multi-token extractor for StarBot.
 * Supports all 3 Phase 1 Recon Probe tiers (`recon_mk1`, `recon_mk2`, `recon_mk3`),
 * defaulting plain `recon` to `recon_mk1`.
 */
import type { ProbeTierId } from '@/engine/probe.types';
import { lookup } from '@/lib/records';

/** Single-token aliases mapping player words to one of the 3 Recon Probe tiers. */
export const PROBE_TIER_ALIASES: Readonly<Record<string, ProbeTierId>> = {
  recon: 'recon_mk1',
  recon_mk1: 'recon_mk1',
  'recon-mk1': 'recon_mk1',
  recon1: 'recon_mk1',
  mk1: 'recon_mk1',
  'mk-1': 'recon_mk1',
  mki: 'recon_mk1',
  recon_mk2: 'recon_mk2',
  'recon-mk2': 'recon_mk2',
  recon2: 'recon_mk2',
  mk2: 'recon_mk2',
  'mk-2': 'recon_mk2',
  mkii: 'recon_mk2',
  survey: 'recon_mk2',
  recon_mk3: 'recon_mk3',
  'recon-mk3': 'recon_mk3',
  recon3: 'recon_mk3',
  mk3: 'recon_mk3',
  'mk-3': 'recon_mk3',
  mkiii: 'recon_mk3',
};

const TIER_SUFFIX_BY_TOKEN: Readonly<Record<string, ProbeTierId>> = {
  '1': 'recon_mk1',
  i: 'recon_mk1',
  mk1: 'recon_mk1',
  'mk-1': 'recon_mk1',
  mki: 'recon_mk1',
  '2': 'recon_mk2',
  ii: 'recon_mk2',
  mk2: 'recon_mk2',
  'mk-2': 'recon_mk2',
  mkii: 'recon_mk2',
  '3': 'recon_mk3',
  iii: 'recon_mk3',
  mk3: 'recon_mk3',
  'mk-3': 'recon_mk3',
  mkiii: 'recon_mk3',
};

export interface ProbeTierMatch {
  readonly tierId: ProbeTierId;
  readonly start: number;
  readonly end: number;
  readonly rest: readonly string[];
}

function tierSpan(
  tokens: readonly string[],
  start: number,
  end: number,
  tierId: ProbeTierId
): ProbeTierMatch {
  return {
    tierId,
    start,
    end,
    rest: [...tokens.slice(0, start), ...tokens.slice(end)],
  };
}

/**
 * Find and consume a Recon Probe tier phrase in `tokens`: supports `recon mk1`/`recon 1`/`mk1`/`recon`,
 * `recon mk2`/`recon 2`/`mk2`, `recon mk3`/`recon 3`/`mk3`, and spaced forms like `recon mk 2` or `mk 3`.
 */
export function extractProbeTier(tokens: readonly string[]): ProbeTierMatch | null {
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i].toLowerCase();
    const next = tokens.at(i + 1)?.toLowerCase();
    const afterNext = tokens.at(i + 2)?.toLowerCase();

    if (token === 'recon') {
      const spaced =
        next === 'mk' && afterNext !== undefined
          ? lookup(TIER_SUFFIX_BY_TOKEN, afterNext)
          : undefined;
      if (spaced !== undefined) return tierSpan(tokens, i, i + 3, spaced);
      const paired = next !== undefined ? lookup(TIER_SUFFIX_BY_TOKEN, next) : undefined;
      if (paired !== undefined) return tierSpan(tokens, i, i + 2, paired);
      return tierSpan(tokens, i, i + 1, 'recon_mk1');
    }

    if (token === 'mk' && next !== undefined) {
      const paired = lookup(TIER_SUFFIX_BY_TOKEN, next);
      if (paired !== undefined) return tierSpan(tokens, i, i + 2, paired);
    }

    const single = lookup(PROBE_TIER_ALIASES, token);
    if (single !== undefined) return tierSpan(tokens, i, i + 1, single);
  }
  return null;
}
