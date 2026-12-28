/**
 * Browsers word a failed dynamic `import()` differently: Safari says "Importing a module script
 * failed", Chrome "Failed to fetch dynamically imported module", Firefox "error loading
 * dynamically imported module", and webpack-style loaders "Loading chunk N failed".
 */
const CHUNK_LOAD_FAILURE = /module script failed|dynamically imported module|chunk \S+ failed/i;

/** True when an error message says a piece of the app could not be downloaded. */
export function isChunkLoadFailure(message: string): boolean {
  return CHUNK_LOAD_FAILURE.test(message);
}
