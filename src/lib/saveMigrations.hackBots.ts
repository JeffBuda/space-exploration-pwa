import { parseHackBots } from '@/engine/hackBotTypes';
import { parseNoteDocs } from '@/engine/notesDocs';
import { isRecord } from '@/lib/records';

/**
 * Older saves have no hacked bots or notes: they load with empty lists. A damaged list keeps its
 * well-formed entries, so one bad record never discards the rest of the player's notes or bots.
 */
export function withHackBotDefaults(state: unknown): unknown {
  if (!isRecord(state)) return state;
  return {
    ...state,
    hackBots: parseHackBots(state.hackBots),
    notesDocs: parseNoteDocs(state.notesDocs),
  };
}
