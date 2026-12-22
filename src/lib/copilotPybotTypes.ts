/**
 * The AutoPylot (`pybot`) commands the Ship Co-Pilot can plan: status read, memory dump,
 * activating/switching a script, pausing, resuming, aborting/deactivating, running a
 * read-only trial, resetting script memory, listing library scripts, and reading recent
 * console output. Kept apart from `copilotTypes` so that file stays within its size budget.
 */

/** An AutoPylot order or read, planned by `copilotPybotPlanner`. */
export type PybotCommand =
  | { readonly kind: 'pybot_status' }
  | { readonly kind: 'pybot_dump' }
  | { readonly kind: 'pybot_activate'; readonly scriptName?: string }
  | { readonly kind: 'pybot_pause' }
  | { readonly kind: 'pybot_resume' }
  | { readonly kind: 'pybot_deactivate' }
  | { readonly kind: 'pybot_test' }
  | { readonly kind: 'pybot_reset_memory' }
  | { readonly kind: 'pybot_list_scripts' }
  | { readonly kind: 'pybot_log' };
