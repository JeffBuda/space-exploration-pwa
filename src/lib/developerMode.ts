/**
 * Developer builds enable the engine's developer-only handlers. Vite dev servers are developer builds;
 * a production bundle is one only when it is built with `VITE_DEVELOPER_MODE=true`.
 */
export interface DeveloperBuildEnv {
  readonly DEV: boolean;
  readonly VITE_DEVELOPER_MODE?: unknown;
}

export function isDeveloperBuild(env: DeveloperBuildEnv): boolean {
  return env.DEV || env.VITE_DEVELOPER_MODE === 'true';
}

export const DEVELOPER_BUILD = isDeveloperBuild(import.meta.env);
