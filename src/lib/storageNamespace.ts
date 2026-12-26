/**
 * Every bundle on the GitHub Pages origin (evergreen, `dev/`, `prod/<version>/`) shares one
 * browser origin, so IndexedDB and localStorage names would collide between versions. The bundle
 * build sets `VITE_STORAGE_NS`; the evergreen bundle leaves it empty and keeps the original names,
 * so existing saves are untouched.
 */
export function withStorageNamespace(
  name: string,
  namespace: string | undefined = viteEnv()?.VITE_STORAGE_NS
): string {
  const suffix = (namespace ?? '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return suffix === '' ? name : `${name}__${suffix}`;
}

/** Node loaders (Playwright specs, scripts) evaluate this module without Vite, where `import.meta.env` is undefined. */
function viteEnv(): Partial<ImportMetaEnv> | undefined {
  return import.meta.env;
}
