import { useReducer } from 'react';
import {
  gameReducer,
  createInitialGameState,
  type GameState,
  type GameAction,
} from '@/engine/gameStateMachine';
import { getElementBySymbol } from '@/lib/game';
import { TopHudBar } from '@/components/game/TopHudBar';
import { InstallScreen } from '@/components/screens/InstallScreen';
import { StarTravelScreen } from '@/components/screens/StarTravelScreen';
import { PirateScreen } from '@/components/screens/PirateScreen';
import { PirateLossScreen } from '@/components/screens/PirateLossScreen';
import { VictoryScreen } from '@/components/screens/VictoryScreen';
import { Screen } from '@/components/layout/Screen';
import { StarSystemScreen } from '@/components/screens/StarSystemScreen';
import { SpaceportWelcomeScreen } from '@/components/screens/SpaceportWelcomeScreen';
import { SpaceportMarketScreen } from '@/components/screens/SpaceportMarketScreen';
import { OrbitingScreen } from '@/components/screens/OrbitingScreen';
import { LandingScreen } from '@/components/screens/LandingScreen';
import { MiningScreen } from '@/components/screens/MiningScreen';

const SEED = 'sol-prime-001';

function cargoSlots(cargo: Readonly<Record<string, number>>) {
  return Object.entries(cargo).map(([symbol, quantity]) => ({ symbol, quantity }));
}

function totalCargoUnits(cargo: Readonly<Record<string, number>>): number {
  return Object.values(cargo).reduce((sum, qty) => sum + qty, 0);
}

type GameDispatch = (action: GameAction) => void;

// ── Full-screen / dedicated views ────────────────────────────────────────────

function renderInstallGate(dispatch: GameDispatch) {
  return (
    <InstallScreen
      onDismiss={() =>
        dispatch({ type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } })
      }
    />
  );
}

function renderStarTravel(state: GameState, dispatch: GameDispatch) {
  const hop = state.activeHop;
  if (!hop) return null;
  return (
    <StarTravelScreen
      fromNodeId={hop.fromNodeId}
      toNodeId={hop.toNodeId}
      distanceLY={0}
      energyCost={hop.energyCost}
      phase="transit"
      onTimeSkip={() => dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier: 0 } })}
      onCancelHop={() => dispatch({ type: 'CANCEL_HOP' })}
      onEmergencyDrop={() => dispatch({ type: 'CANCEL_HOP' })}
    />
  );
}

function renderPirateEncounter(state: GameState, dispatch: GameDispatch) {
  const hop = state.activeHop;
  if (!hop) return null;
  return (
    <PirateScreen
      remainingSeconds={hop.remainingSeconds}
      charge={0}
      threshold={10}
      comboTier={0}
      secondsPerTap={1}
      phase="active"
      onTap={() => dispatch({ type: 'EVADE_PULSE', payload: { evaded: true } })}
      onDismiss={() => dispatch({ type: 'EVADE_PULSE', payload: { evaded: false } })}
      onEvade={() => dispatch({ type: 'EVADE_PULSE', payload: { evaded: true } })}
      onFail={() => dispatch({ type: 'PIRATE_BREACH' })}
    />
  );
}

function renderPirateLoss(state: GameState, dispatch: GameDispatch) {
  const empty = totalCargoUnits(state.cargo) === 0;
  const stolen = cargoSlots(state.cargo).map((slot) => {
    const el = getElementBySymbol(slot.symbol);
    return { symbol: slot.symbol, name: el?.name ?? slot.symbol, quantity: slot.quantity };
  });
  return (
    <PirateLossScreen
      stolenCargo={stolen}
      energy={state.currentEnergy}
      maxEnergy={state.maxEnergy}
      hasEmptyHold={empty}
      onContinueTransit={() =>
        dispatch({
          type: 'ACKNOWLEDGE_PIRATE_LOSS',
          payload: { stolenCargo: {} },
        })
      }
    />
  );
}

function renderVictory(dispatch: GameDispatch) {
  return (
    <VictoryScreen
      onEndlessMode={() => dispatch({ type: 'CONTINUE_ENDLESS_MODE' })}
      onInspectCodex={() => {}}
      onNewRun={() => dispatch({ type: 'RESET_NEW_RUN' })}
    />
  );
}

// ── Composite Screen shell (TopHudBar + phase screen + 6-tab BottomDrawer) ─

function renderShell(state: GameState, children: React.ReactNode) {
  const {
    credits,
    currentEnergy,
    maxEnergy,
    currentLocationId,
    cargo,
    discoveredElementIds,
    activeRoute,
  } = state;

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <TopHudBar systemName={currentLocationId} credits={credits} energy={currentEnergy} />
      <Screen
        systemName={currentLocationId}
        credits={credits}
        energy={currentEnergy}
        maxEnergy={maxEnergy}
        showStatusBar={false}
        inTransit={false}
        drawerData={{
          currentLocationId,
          activeRoute: [...activeRoute],
          cargoHold: cargoSlots(cargo),
          discoveredCount: discoveredElementIds.length,
        }}
      >
        {children}
      </Screen>
    </div>
  );
}

function renderStarSystemHub(state: GameState, dispatch: GameDispatch) {
  return (
    <StarSystemScreen
      onSelectBody={(body) => dispatch({ type: 'SELECT_BODY', payload: { bodyId: body.id } })}
      onOpenSpaceport={() => dispatch({ type: 'ENTER_SPACEPORT' })}
    />
  );
}

function renderSpaceportWelcome(state: GameState, dispatch: GameDispatch) {
  return (
    <SpaceportWelcomeScreen
      credits={state.credits}
      cargoCount={totalCargoUnits(state.cargo)}
      onEnterMarket={() => dispatch({ type: 'ENTER_MARKET' })}
      onUndock={() => dispatch({ type: 'UNDOCK_TO_ORBIT' })}
    />
  );
}

function renderSpaceportMarket(state: GameState, dispatch: GameDispatch) {
  return (
    <SpaceportMarketScreen
      credits={state.credits}
      cargoHold={cargoSlots(state.cargo)}
      onBuy={(element) =>
        dispatch({
          type: 'EXECUTE_TRADE',
          payload: {
            direction: 'BUY',
            symbol: element.symbol,
            quantity: 1,
            price: element.baselineValue,
            atomicNumber: element.atomicNumber,
          },
        })
      }
      onSell={(element) =>
        dispatch({
          type: 'EXECUTE_TRADE',
          payload: {
            direction: 'SELL',
            symbol: element.symbol,
            quantity: 1,
            price: Math.floor(element.baselineValue * 0.7),
            atomicNumber: element.atomicNumber,
          },
        })
      }
      onLeaveMarket={() => dispatch({ type: 'LEAVE_MARKET' })}
    />
  );
}

function renderOrbitingBody(state: GameState, dispatch: GameDispatch) {
  const scanned = state.scannedBodyIds.includes(state.selectedBodyId ?? '');
  return (
    <OrbitingScreen
      bodyName={state.selectedBodyId ?? 'Body'}
      safety={scanned ? 'safe' : 'unsafe'}
      spectralHints={[]}
      onBackToSystem={() => dispatch({ type: 'BACK_TO_SYSTEM' })}
      onApproachLanding={() => dispatch({ type: 'APPROACH_LANDING' })}
      onScanComplete={() =>
        dispatch({
          type: 'START_OR_ADVANCE_SCAN',
          payload: { bodyId: state.selectedBodyId ?? 'sol' },
        })
      }
    />
  );
}

function renderLandingApproach(state: GameState, dispatch: GameDispatch) {
  return (
    <LandingScreen
      bodyName={state.selectedBodyId ?? 'Body'}
      safety={state.scannedBodyIds.includes(state.selectedBodyId ?? '') ? 'safe' : 'unsafe'}
      landingDuration={20}
      onBackToOrbit={() => dispatch({ type: 'ABORT_LANDING' })}
      onLand={() => dispatch({ type: 'ADVANCE_LANDING', payload: { safety: 'Safe' } })}
      onLeave={() => dispatch({ type: 'BACK_TO_SYSTEM' })}
      onUnsafeRecovery={() => dispatch({ type: 'ACCEPT_TOW_RECOVERY' })}
    />
  );
}

function renderLandedMining(state: GameState, dispatch: GameDispatch) {
  const element = state.miningElement ? getElementBySymbol(state.miningElement) : undefined;
  return (
    <MiningScreen
      credits={state.credits}
      cargoHold={cargoSlots(state.cargo)}
      energy={state.currentEnergy}
      maxEnergy={state.maxEnergy}
      selectedElement={element ?? null}
      onSelectElement={(symbol) =>
        dispatch({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } })
      }
      onAccelerateExtraction={(units) =>
        dispatch({
          type: 'ADVANCE_MINING',
          payload: {
            elementSymbol: state.miningElement ?? 'Fe',
            units,
            atomicNumber: element?.atomicNumber ?? 26,
          },
        })
      }
      onTakeOff={() => dispatch({ type: 'TAKE_OFF' })}
      onLogVictory={() => {}}
    />
  );
}

function renderShellScreen(state: GameState, dispatch: GameDispatch) {
  switch (state.gamePhase) {
    case 'STAR_SYSTEM_HUB':
      return renderShell(state, renderStarSystemHub(state, dispatch));
    case 'SPACEPORT_WELCOME':
      return renderShell(state, renderSpaceportWelcome(state, dispatch));
    case 'SPACEPORT_MARKET':
      return renderShell(state, renderSpaceportMarket(state, dispatch));
    case 'ORBITING_BODY':
      return renderShell(state, renderOrbitingBody(state, dispatch));
    case 'LANDING_APPROACH':
    case 'UNSAFE_RECOVERY':
      return renderShell(state, renderLandingApproach(state, dispatch));
    case 'LANDED_MINING':
      return renderShell(state, renderLandedMining(state, dispatch));
    default:
      return renderShell(state, null);
  }
}

// ── Root shell router ────────────────────────────────────────────────────────

export const App = () => {
  const [state, dispatch] = useReducer(gameReducer, SEED, createInitialGameState);

  switch (state.gamePhase) {
    case 'INSTALL_GATE':
      return renderInstallGate(dispatch);
    case 'IN_TRANSIT':
      return renderStarTravel(state, dispatch);
    case 'PIRATE_ENCOUNTER':
      return renderPirateEncounter(state, dispatch);
    case 'PIRATE_LOSS':
      return renderPirateLoss(state, dispatch);
    case 'CODEX_VICTORY':
      return renderVictory(dispatch);
    default:
      return renderShellScreen(state, dispatch);
  }
};

export default App;
