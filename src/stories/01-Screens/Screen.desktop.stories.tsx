import * as Mobile from './Screen.stories';

/**
 * Desktop (1440×900) twin of every Screen story: the very same story objects as the mobile
 * file, re-exported under a desktop viewport so each screen is prototyped at both sizes.
 */
const meta: typeof Mobile.default = {
  ...Mobile.default,
  title: '01-Screens/Screen (Desktop)',
  tags: [],
  parameters: { ...Mobile.default.parameters, viewport: { defaultViewport: 'desktop1440' } },
};

export default meta;

export const InstallGate = Mobile.InstallGate;
export const WelcomeBriefing = Mobile.WelcomeBriefing;
export const StarSystemHub = Mobile.StarSystemHub;
export const SpaceportWelcome = Mobile.SpaceportWelcome;
export const SpaceportJobBoard = Mobile.SpaceportJobBoard;
export const SpaceportMarket = Mobile.SpaceportMarket;
export const InTransit = Mobile.InTransit;
export const OrbitingBodyAndScanning = Mobile.OrbitingBodyAndScanning;
export const LandingApproachAndHazard = Mobile.LandingApproachAndHazard;
export const LandedMining = Mobile.LandedMining;
export const PirateEncounter = Mobile.PirateEncounter;
export const PirateLoss = Mobile.PirateLoss;
export const UnsafeRecovery = Mobile.UnsafeRecovery;
export const CodexVictory = Mobile.CodexVictory;
