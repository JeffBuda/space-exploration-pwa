/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Storage namespace of the bundle being built; unset for the evergreen bundle. */
  readonly VITE_STORAGE_NS?: string;
}
