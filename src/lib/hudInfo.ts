/** Every tappable Top HUD pill gets a popover: what it shows and why it matters. */
export type HudInfoId =
  | 'credits'
  | 'energy'
  | 'routeLeg'
  | 'routeSynopsis'
  | 'mining'
  | 'codex'
  | 'contracts'
  | 'reconProbes'
  | 'surveyProbes'
  | 'maintenance';

export interface HudInfoContent {
  readonly title: string;
  /** What the number on the pill means. */
  readonly what: string;
  /** How the value should change a decision in the game. */
  readonly matters: string;
}

export const HUD_INFO: Readonly<Record<HudInfoId, HudInfoContent>> = {
  credits: {
    title: 'Credits (CR)',
    what: 'Your money. You earn credits by selling mined elements at a spaceport market and by delivering passengers and cargo for contracts.',
    matters:
      'Credits pay for probe purchases, contract deposits, docking fees and hourly ship maintenance. Running low is dangerous: if maintenance bills push you below zero, the ship can be repossessed and the run ends. Before a long trip, make sure you can cover the fees along the way.',
  },
  energy: {
    title: 'Energy (EN)',
    what: 'Fuel for hyperlane jumps, shown as current energy out of your tank capacity, plus the time until the tank refills. Solar panels recharge energy over time, and faster while you travel.',
    matters:
      'Every jump to another star system costs energy, so a low tank limits how far you can hop in one go. If the pill shows many minutes to full, plan a short hop, mine or trade locally, or wait for a recharge instead of committing to a long route you cannot finish.',
  },
  routeLeg: {
    title: 'Route leg',
    what: 'Which hop of your plotted multi-stop route you are on, and how many hops the route has in total.',
    matters:
      'Use it to judge how much of the journey is left and whether the remaining legs are still worth their energy and time. If a better opportunity appears mid-route, you can abandon the route — count the legs already flown as sunk cost, not a reason to continue.',
  },
  routeSynopsis: {
    title: 'Plotted route',
    what: 'Your plotted route in one line: the system you start from, how many stops (hops) remain, and the destination system.',
    matters:
      'This is your current commitment. Compare its stop count against your energy and any contract deadlines before starting: each stop costs energy and time, and arriving late or empty-handed can mean forfeited deposits.',
  },
  mining: {
    title: 'Mining progress',
    what: 'The element currently being extracted on the surface and what percent of the current extraction cycle is complete.',
    matters:
      'A cycle only pays out when it finishes, so this tells you whether switching elements now would waste nearly-finished work. Rarer elements take longer per cycle but pay more — stay on a long cycle only if you will be around to collect it.',
  },
  codex: {
    title: 'Codex progress',
    what: 'How many of the 118 elements in the periodic table you have discovered, out of the total. Discovering every element completes the Codex and wins the run.',
    matters:
      'The gap between the two numbers is your remaining discovery work. If most remaining elements are rare or legendary, they will be found on distant or unusual bodies — use the Codex hints to choose where to travel next instead of mining the same system.',
  },
  contracts: {
    title: 'Active contracts',
    what: 'Contracts you have accepted and not yet delivered — passengers aboard and element deliveries still owed. Each held contract occupies a Job Board slot.',
    matters:
      'Contracts have deadlines: let one expire and its deposit is forfeited. A high count means several payouts are close, but also several deadlines to respect — prioritise deliveries whose timers are shortest, and think twice before accepting more while loaded down.',
  },
  reconProbes: {
    title: 'Recon Probes',
    what: 'Cheap unmanned scouts on board (bought, not yet launched) that map the hyperlanes ahead when launched from the Star System or Spaceport screen.',
    matters:
      'Recon Probes reveal routes before you spend energy flying them blind. Launch one before committing to an expensive jump into unmapped space, especially when pirate activity or a long detour could change the cost of the trip.',
  },
  surveyProbes: {
    title: 'Survey Probes',
    what: 'Long-range unmanned scouts on board (bought, not yet launched) that map and scan whole systems when launched from the Star System or Spaceport screen.',
    matters:
      'Survey Probes reveal what a system contains — bodies and the elements on them — before you travel there. Use one to check a destination for the elements your contracts or Codex still need, rather than spending energy on a hopeful trip.',
  },
  maintenance: {
    title: 'Pending maintenance',
    what: 'Ship upkeep accrued since the last hourly bill, with the time left until the bill falls due. Maintenance is billed in full every hour, even while you are away.',
    matters:
      'This bill lands whether you are playing or not, so the pending amount is money already committed. When it is large relative to your credits, sell cargo or finish a contract before the hour turns over instead of spending down to near zero.',
  },
} as const;
