import type { FinancialsView } from '@/lib/financialsView';

export const FINANCIALS: FinancialsView = {
  assets: [
    { label: 'Credits on hand', credits: 1200 },
    { label: 'Cargo at average prices', credits: 300 },
  ],
  liabilities: [
    { label: 'Bank loans (payoff today)', credits: 800 },
    { label: 'Overdraft', credits: 40 },
  ],
  totalAssetsCredits: 1500,
  totalLiabilitiesCredits: 840,
  netWorthCredits: 660,
  nextHourBillsCredits: 17,
  runwayHours: 70,
  colonies: [
    {
      bodyId: 'earth',
      bodyName: 'Earth',
      profitSharePct: 5,
      hourlyPayoutCr: 80,
      totalProfitCr: 240,
    },
    { bodyId: 'mars', bodyName: 'Mars', profitSharePct: 2, hourlyPayoutCr: 32, totalProfitCr: 64 },
  ],
};
