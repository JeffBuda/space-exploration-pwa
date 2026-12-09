import { lookup } from '@/lib/records';
import { type ReactNode } from 'react';
import type { GameState } from '@/engine/gameStateMachine';
import { computePirateToll } from '@/engine/pirates';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { getPortMarket } from '@/lib/market';
import { resolvePortHubBadges } from '@/app/portHub';
import { getElementBySymbol, type CelestialBody } from '@/lib/game';
import type { PeriodicElement } from '@/lib/elements';
import { LanderContainer, MINIGAME_UIS, describeLostLanding } from '@/minigames/ui.index';
import { ambushStakes, lossTeaching } from '@/app/pirateView';
import { PirateLossScreen } from '@/components/screens/PirateLossScreen';
import { VictoryScreen } from '@/components/screens/VictoryScreen';
import { StarSystemScreen } from '@/components/screens/StarSystemScreen';
import {
  SpaceportWelcomeScreen,
  SpaceportWelcomeActionDock,
} from '@/components/screens/SpaceportWelcomeScreen';
import { SpaceportMarketScreen } from '@/components/screens/SpaceportMarketScreen';
import { OrbitingScreen } from '@/components/screens/OrbitingScreen';
import { LandingScreen } from '@/components/screens/LandingScreen';
import { MiningScreen } from '@/components/screens/MiningScreen';
import { SpaceportJobBoardScreen } from '@/components/contracts/SpaceportJobBoardScreen';
import { type ProbesView } from '@/lib/probeView';
import { neededContractSymbols } from '@/lib/marketRows';
import { type HubView } from '@/app/shellTypes';
import {
  scanProgressPercent,
  descentProgressPercent,
  cargoSlots,
  totalCargoUnits,
} from '@/app/viewModels';

/** The game on the shared MINIGAME screen, picked by the active run's kind. */
export function renderMinigame(state: GameState, dispatch: GameDispatch) {
  const { active } = state.minigames;
  const ui = active ? lookup(MINIGAME_UIS, active.kind) : undefined;
  if (!active || !ui) return null;
  return (
    <ui.Container
      key={active.key}
      runKey={active.key}
      stakes={ambushStakes(state.cargo)}
      dispatch={dispatch}
      setup={active}
    />
  );
}

/** The dock under the game on the MINIGAME screen: the d100 alternative. */
export function renderMinigameDock(state: GameState, dispatch: GameDispatch) {
  const { active } = state.minigames;
  const ui = active ? lookup(MINIGAME_UIS, active.kind) : undefined;
  if (!ui) return undefined;
  return <ui.Dock onAcceptD100Roll={() => dispatch({ type: 'MINIGAME_ASSIST' })} />;
}

export function renderLander(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>
) {
  const { active } = state.minigames;
  if (!active) return null;
  const body = lookup(bodyById, state.selectedBodyId ?? '');
  return (
    <LanderContainer
      key={active.key}
      runKey={active.key}
      bodyName={body?.name ?? 'Unknown body'}
      safety={body?.safety === 'unsafe' ? 'Unsafe' : 'Safe'}
      dispatch={dispatch}
      setup={active}
    />
  );
}

export function renderPirateLoss(state: GameState) {
  const empty = totalCargoUnits(state.cargo) === 0;
  // The engine decides the toll; show exactly what ACKNOWLEDGE_PIRATE_LOSS will take.
  const stolen = cargoSlots(computePirateToll(state.cargo)).map((slot) => {
    const el = getElementBySymbol(slot.symbol);
    return { symbol: slot.symbol, name: el?.name ?? slot.symbol, quantity: slot.quantity };
  });
  return (
    <PirateLossScreen
      stolenCargo={stolen}
      hasEmptyHold={empty}
      skipRoll={state.minigames.lastAssist ?? undefined}
      teaching={lossTeaching(state)}
    />
  );
}

export function renderVictory() {
  return <VictoryScreen />;
}

export function renderStarSystemHub(state: GameState, view: HubView) {
  const { node, bodies, summary } = view;
  return (
    <StarSystemScreen
      systemName={node.name}
      systemId={node.id}
      originalSeed={state.originalSeed}
      systemSafety={view.isCurrentSystemScanned ? node.safety : undefined}
      hasSpaceport={node.hasSpaceport}
      bodies={bodies}
      routeSummary={summary}
      selectedBodyId={view.hubBodyId}
      onSelectBody={(body) => view.onHubBodySelect(body.id)}
      onOpenSpaceport={
        node.hasSpaceport
          ? () => view.dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
          : undefined
      }
      deliveries={view.contracts.deliveries}
      nameOf={view.contracts.nameOf}
      onCompleteContract={view.contracts.onComplete}
    />
  );
}

export function renderSpaceportWelcome(state: GameState, view: HubView) {
  const { dispatch } = view;
  return (
    <SpaceportWelcomeScreen
      systemName={view.node.name}
      deliveries={view.contracts.deliveries}
      nameOf={view.contracts.nameOf}
      onCompleteContract={view.contracts.onComplete}
      badges={resolvePortHubBadges(state)}
      probeLaunch={view.probes.launch}
      onEnterMarket={() => dispatch({ type: 'ENTER_MARKET' })}
      onOpenJobBoard={() => dispatch({ type: 'ENTER_JOB_BOARD' })}
      onOpenStarMap={view.drawer.openStarChart}
    />
  );
}

export function renderSpaceportWelcomeDock(view: HubView) {
  return (
    <SpaceportWelcomeActionDock
      routeSummary={view.summary}
      onUndock={() => view.dispatch({ type: 'UNDOCK_TO_ORBIT' })}
      onContinueRoute={view.onContinueRoute}
    />
  );
}

export function renderSpaceportJobBoard(state: GameState, view: HubView) {
  const { cards, tray, nameOf, onAccept, onComplete } = view.contracts;
  return (
    <SpaceportJobBoardScreen
      systemName={view.node.name}
      credits={state.credits}
      cards={cards}
      deliveries={tray}
      nameOf={nameOf}
      onAccept={onAccept}
      onComplete={onComplete}
    />
  );
}

export function renderSpaceportMarket(
  state: GameState,
  dispatch: GameDispatch,
  probes: ProbesView
) {
  const market = getPortMarket(state.currentLocationId);
  return (
    <SpaceportMarketScreen
      credits={state.credits}
      cargoHold={cargoSlots(state.cargo)}
      market={market}
      discoveredElementIds={state.discoveredElementIds}
      neededSymbols={neededContractSymbols(state.activeContracts)}
      onBuy={(symbol, quantity, price, atomicNumber) =>
        dispatch({
          type: 'EXECUTE_TRADE',
          payload: { direction: 'BUY', symbol, quantity, price, atomicNumber },
        })
      }
      onSell={(symbol, quantity, price, atomicNumber) =>
        dispatch({
          type: 'EXECUTE_TRADE',
          payload: { direction: 'SELL', symbol, quantity, price, atomicNumber },
        })
      }
      probeTrade={probes.trade}
    />
  );
}

/** Why the last landing on this body was lost, while the player is back in orbit. */
function lostLandingNotice(state: GameState, bodyId: string): string | undefined {
  const { lastResult, lastAssist } = state.minigames;
  if (lastResult?.kind !== 'MINING_PROBE_LANDER' || lastResult.subject !== bodyId) {
    return undefined;
  }
  return describeLostLanding(lastResult, lastAssist) ?? undefined;
}

export function renderOrbitingBody(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>,
  _systemName: string
) {
  const bodyId = state.selectedBodyId ?? '';
  const body = lookup(bodyById, bodyId);
  const scanned = state.scannedBodyIds.includes(bodyId);
  return (
    <OrbitingScreen
      bodyName={body?.name ?? bodyId}
      isScanned={scanned}
      safety={scanned ? (body?.safety ?? 'safe') : undefined}
      spectralHints={body?.preScanHints ?? []}
      minableElements={
        scanned
          ? (body?.minableElements ?? [])
              .map((minable) => getElementBySymbol(minable.symbol))
              .filter((element): element is PeriodicElement => element !== undefined)
          : []
      }
      scanProgress={scanProgressPercent(scanned, state.scanRemainingSeconds)}
      scanComplete={scanned}
      scanRemainingSeconds={state.scanRemainingSeconds}
      landerNotice={lostLandingNotice(state, bodyId)}
    />
  );
}

export function renderLandingApproach(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>
): ReactNode {
  const bodyId = state.selectedBodyId ?? '';
  const body = lookup(bodyById, bodyId);
  const safety = body?.safety ?? 'safe';
  const bodyLandingDuration = body?.landingDuration ?? 20;
  const remaining = state.descentRemainingSeconds;
  return (
    <LandingScreen
      bodyName={body?.name ?? bodyId}
      safety={safety}
      landingDurationSeconds={bodyLandingDuration}
      descentProgress={descentProgressPercent(bodyLandingDuration, remaining)}
      descentComplete={remaining <= 0}
      descentRemainingSeconds={remaining}
    />
  );
}

export function renderLandedMining(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>,
  _systemName: string
) {
  const element = state.miningElement ? getElementBySymbol(state.miningElement) : undefined;
  const body = state.selectedBodyId ? bodyById[state.selectedBodyId] : undefined;
  const elements = (body?.minableElements ?? [])
    .map((minable) => getElementBySymbol(minable.symbol))
    .filter((element): element is PeriodicElement => element !== undefined);
  return (
    <MiningScreen
      bodyName={body?.name ?? state.selectedBodyId ?? 'Surface'}
      credits={state.credits}
      elements={elements}
      selectedElement={element ?? null}
      cargo={state.cargo}
      discoveredElementIds={state.discoveredElementIds}
      onSelectElement={(symbol) =>
        dispatch({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } })
      }
      cycleProgressSeconds={state.miningProgressSeconds}
    />
  );
}
