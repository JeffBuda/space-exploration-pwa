import packageJson from '../../package.json';

/**
 * The version shown in the Game tab and written into the state log. vite.config.ts derives it
 * from git (scripts/version/derivedVersion.mjs); where the Vite config does not run, the
 * package.json baseline stands in.
 */
export const APP_VERSION: string = import.meta.env.VITE_APP_VERSION ?? packageJson.version;
