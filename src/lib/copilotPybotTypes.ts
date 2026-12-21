/**
 * The PyBot commands the Ship Co-Pilot can plan: status read, activating a library script,
 * deactivating the running script, running a read-only trial, resetting script memory,
 * listing library scripts, and reading recent console output. Kept apart from `copilotTypes`
 * so that file stays within its size budget. Pure types.
 */

/** A PyBot order or read, planned by `copilotPybotPlanner`. */
export type PybotCommand =
  | { readonly kind: 'pybot_status' }
  | { readonly kind: 'pybot_activate'; readonly scriptName: string }
  | { readonly kind: 'pybot_deactivate' }
  | { readonly kind: 'pybot_test' }
  | { readonly kind: 'pybot_reset_memory' }
  | { readonly kind: 'pybot_list_scripts' }
  | { readonly kind: 'pybot_log' };
