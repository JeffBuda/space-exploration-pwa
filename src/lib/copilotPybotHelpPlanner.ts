/**
 * StarBot's AutoPylot help and "edit" plans. Read-only: help replies with the HUD help sections,
 * and edit asks the shell to open the PyBot drawer tab (the only effect, no engine action).
 */
import { AUTOPYLOT_HELP_SECTIONS } from './autopylotHelp';
import { readOnlyPlan } from './copilotPlanSupport';
import type { CopilotPlan } from './copilotTypes';

/** The same sections the HUD help dialog shows. */
export function planHelp(): CopilotPlan {
  return readOnlyPlan('AutoPylot help', {
    text: 'Here is how AutoPylot works.',
    card: {
      title: 'AutoPylot Help',
      rows: AUTOPYLOT_HELP_SECTIONS.map((section) => ({
        label: section.heading,
        value: section.body,
      })),
    },
  });
}

/** Opens the PyBot drawer tab, where scripts are edited, tested and activated. */
export function planOpen(): CopilotPlan {
  return {
    ...readOnlyPlan('Open the AutoPylot tab', {
      text: 'Opening the PyBot tab in the bottom drawer, where you edit, test and activate scripts.',
    }),
    effect: 'open_pybot_tab',
  };
}
