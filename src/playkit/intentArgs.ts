/** Typed readers for intent arguments, which arrive as `unknown`. */

import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';

export type Args = Readonly<Record<string, unknown>>;

export function strArg(args: Args, key: string): string | undefined {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
}

export function numArg(args: Args, key: string): number | undefined {
  const value = args[key];
  return typeof value === 'number' ? value : undefined;
}

/** Display name for speech. Raw ids are never spoken, so a caller passes `label`. */
export function labelArg(args: Args, fallback: string): string {
  return strArg(args, 'label') ?? fallback;
}

export const isBuySell = (value: unknown): value is 'BUY' | 'SELL' =>
  value === 'BUY' || value === 'SELL';

export const isProbeTierId = (value: unknown): value is ProbeTierId =>
  value === 'recon_mk1' || value === 'recon_mk2' || value === 'recon_mk3';

export function isProbeDirection(value: unknown): value is ProbeDirection {
  return (
    value === 'N' ||
    value === 'NE' ||
    value === 'E' ||
    value === 'SE' ||
    value === 'S' ||
    value === 'SW' ||
    value === 'W' ||
    value === 'NW'
  );
}
