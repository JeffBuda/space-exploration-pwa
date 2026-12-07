/** Thousands-grouped display of a whole HUD number, in the player's locale (e.g. `12,500`). */
export function formatHudNumber(value: number): string {
  return Math.round(value).toLocaleString();
}
