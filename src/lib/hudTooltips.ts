/** Desktop tooltip copy: what each Top HUD value means. */
export const HUD_TIPS = {
  credits: 'Credits (CR): your money. Earn it by selling elements and finishing contracts.',
  energy: 'Energy (EN): fuel for hyperlane jumps. Solar panels recharge it while you travel.',
  regen: 'How fast energy is regenerating right now.',
  routeLeg: 'Route leg: which hop of your plotted route you are on.',
  routeSynopsis: 'Your plotted route: start, number of stops and destination.',
  mining: 'Mining progress: element being extracted and how much of the cycle is done.',
  codex: 'Elements discovered out of all elements in the periodic table.',
  contracts: 'Contracts you have accepted and not yet delivered.',
  maintenance:
    'Pending maintenance: ship upkeep accrued since the last hourly bill. Billed in full every hour, even while you are away.',
  cargo: 'Different elements currently in your cargo hold.',
  reconProbes:
    'Recon Probes on board: cheap unmanned scouts that map the hyperlanes ahead. Launch one from the Star System or Spaceport screen.',
  surveyProbes:
    'Survey Probes on board: long-range unmanned scouts that map and scan systems. Launch one from the Star System or Spaceport screen.',
} as const;
