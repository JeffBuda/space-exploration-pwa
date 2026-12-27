import type { HubDockActionsProps } from '@/components/map/HubDockActions';
import { buildDueDeliveries } from '@/lib/contractView';
import type { HubView } from '@/app/shellTypes';

/** What the hub's dock offers at the ship's own system: back to the port and any delivery that is due. */
export function buildHubDockActions(view: HubView): HubDockActionsProps {
  return {
    onOpenSpaceport: view.node.hasSpaceport
      ? () => view.dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
      : undefined,
    dueDeliveries: buildDueDeliveries(view.contracts.deliveries, view.contracts.onComplete),
  };
}
