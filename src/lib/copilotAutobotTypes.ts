/**
 * The AutoBot commands the Ship Co-Pilot can plan: launching a charter, changing the standing
 * orders every charter follows, controlling the charter it has, and asking its status. Kept apart
 * from `copilotTypes` so that file stays within its size budget. Pure types.
 */
import type { AutoBotPlayerControl } from '@/engine/autobotCharter';
import type { AutoBotLaunch, AutoBotStandingOrders } from '@/engine/gameStateMachine.types';

/** What the player can ask AutoBot to do with the charter it has: pause it, hold it, resume it or stop it. */
export type AutobotControl = AutoBotPlayerControl;

/** An AutoBot order or read, planned by `copilotAutobotPlanner`. */
export type AutobotCommand =
  | { readonly kind: 'autobot_launch'; readonly launch: AutoBotLaunch }
  | { readonly kind: 'autobot_orders'; readonly orders: Partial<AutoBotStandingOrders> }
  | { readonly kind: 'autobot_control'; readonly control: AutobotControl }
  | { readonly kind: 'autobot_status' };
