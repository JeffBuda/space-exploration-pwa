import * as Mobile from './SpaceportJobBoardScreen.stories';

/**
 * Desktop (1440×900) twin of every SpaceportJobBoardScreen story: the very same story objects as the mobile
 * file, re-exported under a desktop viewport so each screen is prototyped at both sizes.
 */
const meta: typeof Mobile.default = {
  ...Mobile.default,
  title: '01-Screens/Spaceport Job Board (Desktop)',
  tags: [],
  parameters: { ...Mobile.default.parameters, viewport: { defaultViewport: 'desktop1440' } },
};

export default meta;

export const FogOfWarEarlySolBoard = Mobile.FogOfWarEarlySolBoard;
export const ExpandedLateGameBoard = Mobile.ExpandedLateGameBoard;
export const DecisionCards = Mobile.DecisionCards;
export const OnTheWayFilterPlottedRoute = Mobile.OnTheWayFilterPlottedRoute;
export const OnTheWayFilterSavedCourseOnly = Mobile.OnTheWayFilterSavedCourseOnly;
export const OnTheWayFilterNoMatches = Mobile.OnTheWayFilterNoMatches;
export const AcceptGated = Mobile.AcceptGated;
export const ReadyToDeliver = Mobile.ReadyToDeliver;
export const ExpiredContractAlert = Mobile.ExpiredContractAlert;
export const WelcomeScreenReadyCard = Mobile.WelcomeScreenReadyCard;
