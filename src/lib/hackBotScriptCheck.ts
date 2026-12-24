import { validateHackBotScript } from '@/engine/hackBotExecutor';

/** Returns why a script may not arm, or `null` when it may. Injected into components, never imported by them. */
export type HackBotScriptChecker = (source: string, dummyAccountLabel: string) => string | null;

export const checkHackBotScript: HackBotScriptChecker = (source, dummyAccountLabel) => {
  const check = validateHackBotScript(source, dummyAccountLabel);
  return check.ok ? null : check.reason;
};
