import { lookup } from '@/lib/records';
import { type ReactNode } from 'react';
import type { GameState } from '@/engine/gameStateMachine';
import { computePirateToll } from '@/engine/pirates';
import { currentJammerRound, jammerLocks } from '@/engine/signalJammer';
import type { EnemyWaveSpec } from '@/engine/signalJammer.types';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { getPortMarket } from '@/lib/market';
import { resolvePortHubBadges } from '@/app/portHub';
import { getElementBySymbol, type CelestialBody } from '@/lib/game';
import type { PeriodicElement } from '@/lib/elements';
import { PirateScreen } from '@/components/screens/PirateScreen';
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
import { UnsafeRecoveryScreen } from '@/components/screens/UnsafeRecoveryScreen';
import { SpaceportJobBoardScreen } from '@/components/contracts/SpaceportJobBoardScreen';
import { type ProbesView } from '@/lib/probeView';
import { type HubView } from '@/app/shellTypes';
import {
  scanProgressPercent,
  descentProgressPercent,
  cargoSlots,
  totalCargoUnits,
} from '@/app/viewModels';

export function renderPirateEncounter(
  state: GameState,
  onTune: (change: Partial<EnemyWaveSpec>) => void
) {
  const { wave, tuning, remainingSeconds } = currentJammerRound(state);
  return (
    <PirateScreen
      wave={wave}
      tuning={tuning}
      locks={jammerLocks(wave, tuning)}
      remainingSeconds={remainingSeconds}
      onTune={onTune}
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
      skipRoll={state.pirates.lastRoll ?? undefined}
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
  const { listings, routes, deliveries, nameOf, onAccept, onComplete } = view.contracts;
  return (
    <SpaceportJobBoardScreen
      systemName={view.node.name}
      credits={state.credits}
      listings={listings}
      routes={routes}
      deliveries={deliveries}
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

/** UNSAFE_RECOVERY — standard docked recovery screen (hull loss + tow CTA). */
export function renderUnsafeRecovery(state: GameState, totalElements: number) {
  return (
    <UnsafeRecoveryScreen
      credits={state.credits}
      cargoHold={cargoSlots(state.cargo)}
      discoveredCount={state.discoveredElementIds.length}
      totalElements={totalElements}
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
      onSelectElement={(symbol) =>
        dispatch({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } })
      }
      cycleProgressSeconds={state.miningProgressSeconds}
    />
  );
}
