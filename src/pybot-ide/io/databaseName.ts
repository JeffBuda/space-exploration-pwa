/**
 * Every bundle on the GitHub Pages origin shares its IndexedDB names, so the bundle build
 * sets `VITE_STORAGE_NS` and the IDE suffixes its database with it. The evergreen bundle
 * leaves it empty and keeps the original name. The game applies the same rule in
 * `src/lib/storageNamespace.ts`; the IDE may not import `src/lib` beyond persistence.
 */
export function ideDatabaseName(
  name: string,
  namespace: string | undefined = import.meta.env.VITE_STORAGE_NS
): string {
  const suffix = (namespace ?? '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return suffix === '' ? name : `${name}__${suffix}`;
}
