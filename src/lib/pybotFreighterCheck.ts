/**
 * The real Check for a freighter script, as the Hacked Bots editor runs it before Arm. Check refuses
 * ship and probe modules in a freighter script, so a script that passes cannot see the player's credits.
 */
import { checkSource } from '@/pybot/check/check';

/** Returns why a script may not arm, or `null` when it may. Injected into components, never imported by them. */
export type HackBotScriptChecker = (source: string) => string | null;

export const checkFreighterScript: HackBotScriptChecker = (source) => {
  if (source.trim() === '') return 'The script is empty.';
  const outcome = checkSource(source, { target: 'freighter' });
  if (outcome.ok) return null;
  const first = outcome.diagnostics.at(0);
  return first === undefined
    ? 'The script did not pass Check.'
    : `Line ${first.span.line}: ${first.message}`;
};
