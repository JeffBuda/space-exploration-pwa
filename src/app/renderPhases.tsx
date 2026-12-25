import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine';
import { computePirateToll } from '@/engine/pirates';
import { getBodyVisualSpec, type BodyVisualSpec } from '@/engine/celestialAppearance';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { marketAt } from '@/engine/portMarkets';
import { resolvePortHubBadges } from '@/app/portHub';
import { getElementBySymbol, type CelestialBody } from '@/lib/game';
import type { PeriodicElement } from '@/lib/elements';
import { MINIGAME_UIS, describeLostLanding } from '@/minigames/ui.index';
import { MinigameStageShell, type StageRenderer } from '@/minigames/host/MinigameStageShell';
import type { FreighterBreachFraming } from '@/minigames/host/hostTypes';
import { hackBotsOf } from '@/engine/hackBotFleet';
import { buildHackBotTile } from '@/app/hackEncounterView';
import { ambushStakes, lossTeaching } from '@/app/pirateView';
import { MINIGAME_LOG_SINKS } from '@/game/minigameLogs';
import { PirateLossScreen } from '@/components/screens/PirateLossScreen';
import { EndGameScreen } from '@/components/screens/EndGameScreen';
import { buildEndGameSummary } from '@/lib/endGameSummary';
import { bankruptcyOutcome, codexVictoryOutcome } from '@/engine/financials';
import {
  SpaceportWelcomeScreen,
  SpaceportWelcomeActionDock,
} from '@/components/screens/SpaceportWelcomeScreen';
import { SpaceportMarketScreen } from '@/components/screens/SpaceportMarketScreen';
import { SpaceportBankScreen } from '@/components/screens/SpaceportBankScreen';
import { buildActiveLoanViews, buildBankView } from '@/app/bankView';
import { OrbitingScreen } from '@/components/screens/OrbitingScreen';
import { establishmentOf, progressToNextTier } from '@/engine/colony';
import { MiningScreen } from '@/components/screens/MiningScreen';
import { SpaceportJobBoardScreen } from '@/components/contracts/SpaceportJobBoardScreen';
import { type ProbesView } from '@/lib/probeView';
import { neededContractSymbols } from '@/lib/marketRows';
import { type HubView } from '@/app/shellTypes';
import { cargoSlots, totalCargoUnits } from '@/app/viewModels';
import { minigameTutorial } from '@/app/tutorialView';

/**
 * The MINIGAME phase as its three-stage shell: Instructions / Playing / Results around the
 * shared Screen, picked by the active run's kind. `renderStage` is the shell's own wiring: every
 * stage is a chromeless fullscreen Screen.
 */
export function renderMinigameStageShell(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>,
  renderStage: StageRenderer,
  onOpenBotCode: (botId: string) => void
) {
  const { active } = state.minigames;
  const ui = active ? lookup(MINIGAME_UIS, active.kind) : undefined;
  if (!active || !ui) return null;
  const body = lookup(bodyById, state.selectedBodyId ?? '');
  return (
    <MinigameStageShell
      key={active.key}
      ui={ui}
      container={{
        kind: active.kind,
        runKey: active.key,
        stakes: ambushStakes(state.cargo),
        dispatch,
        setup: active,
        sink: MINIGAME_LOG_SINKS[active.practice ? 'PRACTICE' : 'LIVE'],
        bodyName: body?.name ?? 'Unknown body',
        safety: body?.safety === 'unsafe' ? 'Unsafe' : 'Safe',
      }}
      pendingResult={state.minigames.pendingResult ?? null}
      lastAssist={state.minigames.lastAssist}
      renderStage={renderStage}
      tutorial={minigameTutorial(state, dispatch, active.kind)}
      breach={freighterBreach(state, dispatch, onOpenBotCode)}
    />
  );
}

/** The freighter a breach run is after: its name for the screens, and the way into its code once hacked. */
function freighterBreach(
  state: GameState,
  dispatch: GameDispatch,
  onOpenBotCode: (botId: string) => void
): FreighterBreachFraming | undefined {
  const run = state.minigames.active?.breach;
  if (!run) return undefined;
  const bot = hackBotsOf(state).find((candidate) => candidate.id === run.botId);
  return {
    botName: bot?.name ?? 'The freighter',
    onOpenCode: () => {
      dispatch({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
      onOpenBotCode(run.botId);
    },
  };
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

export function renderEndGame(state: GameState) {
  const outcome =
    state.endGameOutcome ??
    (state.credits < state.bankruptcyCreditLimit ? bankruptcyOutcome() : codexVictoryOutcome());
  return (
    <EndGameScreen
      outcome={outcome.outcome}
      headline={outcome.headline}
      narrative={outcome.narrative}
      summary={buildEndGameSummary(state)}
    />
  );
}

export function renderSpaceportWelcome(state: GameState, view: HubView) {
  const { dispatch } = view;
  return (
    <SpaceportWelcomeScreen
      deliveries={view.contracts.deliveries}
      nameOf={view.contracts.nameOf}
      onCompleteContract={view.contracts.onComplete}
      badges={resolvePortHubBadges(state)}
      probeLaunch={view.probes.launch}
      hackBot={buildHackBotTile(state, dispatch)}
      onEnterMarket={() => dispatch({ type: 'ENTER_MARKET' })}
      onOpenJobBoard={() => dispatch({ type: 'ENTER_JOB_BOARD' })}
      onOpenBank={() => dispatch({ type: 'ENTER_BANK' })}
      onOpenStarMap={view.drawer.showMap}
      onPlayCargoSnag={() => dispatch({ type: 'START_MINIGAME', payload: { kind: 'CARGO_SNAG' } })}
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
  const { cards, tray, nameOf, onAccept, onComplete, focus } = view.contracts;
  return (
    <SpaceportJobBoardScreen
      systemName={view.node.name}
      credits={state.credits}
      cards={cards}
      deliveries={tray}
      nameOf={nameOf}
      onAccept={onAccept}
      onComplete={onComplete}
      focus={focus}
    />
  );
}

export function renderSpaceportBank(state: GameState, dispatch: GameDispatch) {
  const bank = buildBankView(state);
  return (
    <SpaceportBankScreen
      systemName={lookup(state.universeNodes, state.currentLocationId)?.name ?? 'Sol'}
      offers={bank.offers}
      activeLoans={buildActiveLoanViews(state)}
      activeCount={bank.activeCount}
      maxActive={bank.maxActive}
      onTakeLoan={(offerId) => dispatch({ type: 'TAKE_LOAN', payload: { offerId } })}
    />
  );
}

export function renderSpaceportMarket(
  state: GameState,
  dispatch: GameDispatch,
  probes: ProbesView
) {
  const market = marketAt(state.portMarkets, state.currentLocationId);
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

/** Why the last scan of this body did not take, while the player is back in orbit unscanned. */
function lostScanNotice(state: GameState, bodyId: string): string | undefined {
  const { lastResult } = state.minigames;
  if (
    lastResult?.kind !== 'ORBITAL_PLANET_SCANR' ||
    lastResult.subject !== bodyId ||
    lastResult.won ||
    lastResult.practice ||
    state.scannedBodyIds.includes(bodyId)
  ) {
    return undefined;
  }
  return 'The last scan did not come into focus, so this body is still unscanned. Scan again to try another pass.';
}

/** Why the last landing on this body was lost, while the player is back in orbit. */
function lostLandingNotice(state: GameState, bodyId: string): string | undefined {
  const { lastResult, lastAssist } = state.minigames;
  if (
    lastResult?.kind !== 'MINING_PROBE_LANDER' ||
    lastResult.subject !== bodyId ||
    lastResult.practice
  ) {
    return undefined;
  }
  return describeLostLanding(lastResult, lastAssist) ?? undefined;
}

/** The canonical visual spec for the selected body, when there is one. */
function selectedBodyVisualSpec(
  state: GameState,
  body: CelestialBody | undefined
): BodyVisualSpec | undefined {
  const bodyId = state.selectedBodyId ?? '';
  if (!bodyId) return undefined;
  return getBodyVisualSpec(state.originalSeed, {
    id: bodyId,
    kind: body?.type === 'moon' ? 'moon' : 'planet',
  });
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
  const moonCount = Object.values(bodyById).filter((b) => b.parentBodyId === bodyId).length;
  const colony = state.colonies.find((candidate) => candidate.bodyId === bodyId);
  let establishmentTier = 0;
  let establishmentProgressPct = 0;
  let establishmentSecondsToNext = 0;
  const establishment = establishmentOf(state, bodyId);
  if (establishment) {
    const view = progressToNextTier(establishment);
    establishmentTier = view.tier;
    establishmentProgressPct = view.progressPct;
    establishmentSecondsToNext = view.secondsToNext;
  }
  return (
    <OrbitingScreen
      visualSpec={selectedBodyVisualSpec(state, body)}
      bodyName={body?.name ?? bodyId}
      moonCount={moonCount}
      isScanned={scanned}
      minableElements={
        scanned
          ? (body?.minableElements ?? [])
              .map((minable) => getElementBySymbol(minable.symbol))
              .filter((element): element is PeriodicElement => element !== undefined)
          : []
      }
      establishmentTier={establishmentTier}
      establishmentProgressPct={establishmentProgressPct}
      establishmentSecondsToNext={establishmentSecondsToNext}
      establishing={establishment !== undefined}
      colony={colony ?? null}
      landerNotice={lostLandingNotice(state, bodyId)}
      scanNotice={lostScanNotice(state, bodyId)}
      onAccelerateColonyBuild={(comboTier) =>
        dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })
      }
      onFinishColony={() => dispatch({ type: 'FINISH_COLONY', payload: { bodyId } })}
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
      visualSpec={selectedBodyVisualSpec(state, body)}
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
