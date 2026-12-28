/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Storage namespace of the bundle being built; unset for the evergreen bundle. */
  readonly VITE_STORAGE_NS?: string;
  /** Version of the build (vite.config.ts); unset where the app runs without the Vite config. */
  readonly VITE_APP_VERSION?: string;
}
