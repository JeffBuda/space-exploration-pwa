/** Tuning for the freighters (Hacked Bots). Everything a balance pass changes lives in this block. */

/** Game seconds a freighter waits after docking before its script runs. A player at that node can meet it then. */
export const HACK_BOT_DWELL_SECONDS = 120;

/** Script runs in one visit session; a session ends on `depart`, on a wait, or on this many runs. */
export const HACK_BOT_MAX_RUNS_PER_SESSION = 6;

/** Units a freighter's hold carries, of one commodity at a time. Seeded batches are 5 to 25. */
export const HACK_BOT_CAPACITY = 40;

/**
 * Longest span of game time one advance simulates (24 hours). Time beyond it is skipped: every
 * freighter re-anchors at its home port and the last 24 hours are simulated.
 */
export const HACK_BOT_CATCH_UP_CAP_SECONDS = 24 * 60 * 60;

/** Seeded freighters take their first script run within this many game seconds of the start, which staggers the fleet. */
export const HACK_BOT_FIRST_TURN_WINDOW_SECONDS = 600;

/** Safety bound on freighter events in one advance, so a runaway script set can never hang a tick. */
export const HACK_BOT_MAX_EVENTS_PER_ADVANCE = 100_000;

/** Every seed offers at least this many freighters, when its map has enough profitable routes. */
export const MIN_FREIGHTERS = 6;

/**
 * Most freighters one universe seeds, however many Spaceports it has. A freighter costs about 760 bytes
 * of the pretty-printed save export (`SAVE_BUDGET_BYTES`), and a universe with 54 systems already uses
 * most of that budget, so the fleet cannot grow with the map. The largest stock universe seeds 22.
 */
export const MAX_FREIGHTERS = 24;

/**
 * Longest one-way trip a seeded freighter plans, in lane hops. Its saved loop lists every stop twice, so
 * this bounds a freighter's save size however big the map is. 14 is the longest trip in any stock
 * universe (checked over 300 seeds), so only a bigger map ever reaches it.
 */
export const MAX_ROUTE_HOPS = 14;
