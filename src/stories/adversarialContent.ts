/**
 * Reusable adversarial content fixtures (BT-9): the longest realistic labels,
 * largest numbers, and longest messages the game can plausibly produce, plus
 * one deliberately extreme label. Normal story copy (`Primary Action`, `Sol`,
 * 100 CR) hides overflow defects; these fixtures are sized so a component
 * that only fits the sample copy fails visibly against them.
 *
 * Each fixture names the contract it stresses in its comment: wrap (text
 * reflows to extra lines), truncate-with-carrier (visible text clips but the
 * full value stays in `title`/accessible name), or scroll (content overflows
 * into a designated internal scroll region). Stories pick the fixture that
 * matches their component's contract instead of inventing local stress copy;
 * `storybook-adversarial.spec.ts` audits the high-risk ones in a real browser.
 */

/** Longest realistic action label (button/modal CTAs): wraps or truncates, never overflows its row. */
export const ADV_LONG_LABEL = 'Deliver the contract to Alpha Centauri Proxima Station';

/** Deliberately extreme label: establishes the robust boundary beyond any realistic copy. */
export const ADV_EXTREME_LABEL =
  '⚠ Route compromised — pirates ahead on two lanes — detour advised before warping';

/** Longest realistic system name: paired origin/destination labels must stay on one lane line or wrap cleanly. */
export const ADV_LONG_SYSTEM_NAME = 'Alpha Centauri Proxima Station';

/** Longest realistic body name (planet + site suffix), as generated bodies can compound. */
export const ADV_LONG_BODY_NAME = 'Kepler-186f Northern Hemisphere Survey Platform';

/** Seven-digit credit/price values: numeric readouts must not push siblings out of their row. */
export const ADV_LARGE_CREDITS = 987654321;

/** Nine-digit holdings count (the stress row's owned quantity). */
export const ADV_LARGE_COUNT = 123456789;

/** Six-digit ask price paired with the seven-digit one in market rows. */
export const ADV_LARGE_PRICE = 765432;

/** Multiline wrapped status/error prose: must wrap inside its slot, clear of the dismiss/close control. */
export const ADV_MULTILINE_ERROR =
  'Not enough energy: this plotted course needs 48 EN for 6 hops and only 9 EN remains aboard. Chart a shorter route or wait for solar recharge, then try again.';

/** Explicit-newline message (transcripts/notices): lines must not collapse or clip. */
export const ADV_NEWLINE_MESSAGE =
  'Survey Probe (NE) lost contact at Alpha Centauri Proxima Station\nafter mapping 4 systems and relaying 12 element readings';

/** Long Codex hint line: the RevealCard hint must wrap under the card, not cover the counter. */
export const ADV_LONG_HINT =
  'Next hint: Copernicium (Cn) at the Alpha Centauri Proxima Station cobalt belt · 48 EN round trip';

/** Longest realistic pill/tab labels: the bar scrolls internally; labels truncate with a carrier. */
export const ADV_LONG_TAB_LABELS = [
  'Star System Hub',
  'Alpha Centauri Proxima Station',
  'Uncharted Sector — Outer Rim',
  'Deliver contract',
] as const;

/** Fully populated list: twelve long stop labels exercise internal scrolling at the bound. */
export const ADV_FULL_LIST = [
  'Sol → Alpha Centauri Proxima Station',
  'Kepler-186f Northern Hemisphere Survey Platform',
  'Einsteinium contract delivery — 48 EN',
  'Survey Probe (NE) relay point 12',
  'Cobalt belt mining operation 7',
  'Alpha Centauri Proxima → Kepler-186f',
  'Return to Sol with 9-digit cargo hold',
  'Pirate-risk lane detour via outer rim',
  'Unexplored lane survey opportunity',
  'Contract acceptance deadline expires soon',
  'Low-energy recharge stop — solar arrays',
  'Final approach to Proxima Station dock',
] as const;

/** Empty-state label: the minimally populated counterpart of ADV_FULL_LIST. */
export const ADV_EMPTY_LABEL = 'No matching elements charted in this sector yet';

/** Longest realistic contract/passenger name for board cards and help alerts. */
export const ADV_LONG_PASSENGER_NAME =
  'Amara Okafor-Nwachukwu (Sol → Alpha Centauri Proxima Station)';
