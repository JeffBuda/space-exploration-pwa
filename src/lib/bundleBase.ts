/** A base path starts and ends with `/`; every segment is a plain name (no `.`, `..` or query characters). */
const BASE_PATTERN = /^\/(?:[A-Za-z0-9_~-][A-Za-z0-9._~-]*\/)*$/;

/**
 * The Vite base of one deliverable bundle. `requested` comes from the `BUNDLE_BASE` environment
 * variable of the bundle build (`scripts/bundle/build.mjs`); without it the build keeps `fallback`.
 */
export function resolveBundleBase(requested: string | undefined, fallback: string): string {
  if (requested === undefined || requested === '') return fallback;
  if (!BASE_PATTERN.test(requested)) {
    throw new Error(
      `Invalid BUNDLE_BASE "${requested}": it must start and end with "/" and use plain path segments.`
    );
  }
  return requested;
}
