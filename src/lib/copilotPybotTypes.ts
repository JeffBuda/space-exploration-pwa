/**
 * The AutoPylot (`autopylot` / `pybot` / `autobot`) commands the Ship Co-Pilot can plan:
 * status read, memory dump, activating/switching a script, launching a charter objective,
 * updating standing orders, pausing, resuming, aborting/deactivating, running a read-only trial,
 * resetting script memory, listing library scripts, and reading recent console output.
 */
import type { AutoPylotCharterLaunch, AutoPylotStandingOrders } from './pybotCharterConfig';

/** An AutoPylot order or read, planned by `copilotPybotPlanner`. */
export type PybotCommand =
  | { readonly kind: 'pybot_status' }
  | { readonly kind: 'pybot_dump' }
  | { readonly kind: 'pybot_activate'; readonly scriptName?: string }
  | { readonly kind: 'pybot_launch_charter'; readonly launch: AutoPylotCharterLaunch }
  | { readonly kind: 'pybot_orders'; readonly orders: Partial<AutoPylotStandingOrders> }
  | { readonly kind: 'pybot_pause' }
  | { readonly kind: 'pybot_resume' }
  | { readonly kind: 'pybot_deactivate' }
  | { readonly kind: 'pybot_test' }
  | { readonly kind: 'pybot_reset_memory' }
  | { readonly kind: 'pybot_list_scripts' }
  | { readonly kind: 'pybot_log' }
  | { readonly kind: 'pybot_help' }
  | { readonly kind: 'pybot_open' };
