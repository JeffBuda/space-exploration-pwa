/** fast-check runs per property when PROPERTY_RUNS is unset: the pull-request budget. */
export const DEFAULT_PROPERTY_RUNS = 25;

/**
 * The runs per property, from the PROPERTY_RUNS environment variable. Pull requests and local
 * `npm run verify` use the default; the nightly property job sets 1000 (.github/workflows).
 */
export function propertyRunsFrom(raw: string | undefined): number {
  const runs = Number(raw ?? DEFAULT_PROPERTY_RUNS);
  return Number.isInteger(runs) && runs > 0 ? runs : DEFAULT_PROPERTY_RUNS;
}

export const PROPERTY_RUNS = propertyRunsFrom(process.env.PROPERTY_RUNS);
