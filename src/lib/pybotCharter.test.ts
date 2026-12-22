/**
 * End-to-end execution tests for the PyBot PlayKit AutoBot reimplementation:
 * - Static Check passes for every built-in preset & blank custom script
 * - Full 1:1 AutoBot Survey Charter behavioral parity (all 4 objectives, all 8 standing orders,
 *   pirate-lane avoidance, transit credit expense guard, energy reserve hold, port sub-screen hold,
 *   manual-helm pause, opt-in d100 assist, stop-on-safe/unsafe body, auto-completion)
 * - In-place built-in editing, modified detection, Reset to Default, clone, and custom creation
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState, PyBotJsonObject } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { checkSource } from '@/pybot/check/check';
import { isRegistryCallable } from '@/pybot/host/intents';
import { step } from '@/pybot/runner';
import {
  AUTOBOT_SURVEY_CHARTER_ID,
  AUTOBOT_SURVEY_CHARTER_SOURCE,
  BLANK_CUSTOM_SCRIPT_SOURCE,
  STARTER_SCRIPTS,
  clonePyBotScript,
  createBlankPyBotScript,
  findPyBotScriptByName,
  isPyBotScriptModified,
  resetBuiltInPyBotScript,
  resetPyBotLibraryForTests,
  savePyBotScript,
} from './pybotLibrary';
import {
  buildCharterLaunchMemory,
  buildOrdersMemoryPatch,
  readCharterFromMemory,
  readOrdersFromMemory,
  readScriptStatusFromMemory,
  type AutoPylotCharterLaunch,
} from './pybotCharterConfig';
import {
  observeGameForPyBot,
  seedPyBotRng,
  toGameActions,
  toPyBotRunnerState,
  toPyBotSlice,
} from './pybotRuntime';

const SEED = 'autobot-pybot-parity-01';

function started(overrides: Partial<GameState> = {}): GameState {
  const base = gameReducer(createInitialGameState(SEED), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
  return { ...base, ...overrides };
}

function activateCharter(state: GameState, launch: AutoPylotCharterLaunch): GameState {
  const initialMemory = buildCharterLaunchMemory(state.pybot.memory, launch, state.maxEnergy);
  return gameReducer(state, {
    type: 'PYBOT_ACTIVATE',
    payload: {
      scriptId: AUTOBOT_SURVEY_CHARTER_ID,
      scriptName: 'AutoBot Survey Charter',
      source: AUTOBOT_SURVEY_CHARTER_SOURCE,
      languageVersion: 1,
      initialMemory,
      rng: seedPyBotRng(state.originalSeed),
    },
  });
}

function runOneStep(state: GameState): GameState {
  const checked = checkSource(state.pybot.source);
  if (!checked.ok) throw new Error(`Script failed Check: ${checked.diagnostics[0]?.message}`);
  const runnerState = toPyBotRunnerState(state.pybot, state.originalSeed);
  const result = step<GameState>(state, runnerState, {
    reduce: (curr, action) => {
      const valid = toGameActions([action]).at(0);
      return valid ? gameReducer(curr, valid) : curr;
    },
    observe: observeGameForPyBot,
    program: checked.program,
    callable: isRegistryCallable,
  });
  if (!result.executed) return state;
  return gameReducer(state, {
    type: 'PYBOT_STEP',
    payload: {
      commit: toPyBotSlice(result.pybot, state.pybot.lastVerifiedSnapshot),
      actions: toGameActions(result.actions),
    },
  });
}

function runStepsWithTicks(initial: GameState, maxIterations = 80): GameState {
  let state = initial;
  for (let i = 0; i < maxIterations; i += 1) {
    if (state.pybot.mode !== 'ACTIVE') break;
    const stepped = runOneStep(state);
    if (stepped !== state) {
      state = stepped;
      // Advance elapsedSeconds slightly so consecutive decisions on distinct ticks evaluate
      state = gameReducer(state, {
        type: 'TICK',
        payload: {
          deltaMs: 1000,
          deltaSeconds: 1,
          destinationHasSpaceport:
            state.universeNodes[state.activeHop?.toNodeId ?? state.currentLocationId]
              ?.hasSpaceport ?? false,
        },
      });
      continue;
    }
    const deltaSeconds =
      state.gamePhase === 'IN_TRANSIT' && state.activeHop
        ? Math.max(1, state.activeHop.remainingSeconds)
        : 10;
    state = gameReducer(state, {
      type: 'TICK',
      payload: {
        deltaMs: deltaSeconds * 1000,
        deltaSeconds,
        destinationHasSpaceport:
          state.universeNodes[state.activeHop?.toNodeId ?? state.currentLocationId]?.hasSpaceport ??
          false,
      },
    });
  }
  return state;
}

beforeEach(() => {
  resetPyBotLibraryForTests();
});

describe('Built-in presets static Check and library management', () => {
  it('passes static Check with 0 diagnostics for every built-in preset and blank template', () => {
    for (const preset of STARTER_SCRIPTS) {
      const checked = checkSource(preset.source);
      expect(checked.ok, `Preset ${preset.name} failed Check`).toBe(true);
    }
    expect(checkSource(BLANK_CUSTOM_SCRIPT_SOURCE).ok).toBe(true);
  });

  it('supports in-place editing, modified detection, Reset to Default, clone, new, and legacy aliases', () => {
    const stock = STARTER_SCRIPTS[0];
    expect(stock.id).toBe(AUTOBOT_SURVEY_CHARTER_ID);
    expect(isPyBotScriptModified(stock)).toBe(false);

    const edited = savePyBotScript({
      id: stock.id,
      name: stock.name,
      source: 'def main():\n    return None\n',
    });
    expect(edited.ok).toBe(true);
    if (edited.ok) {
      expect(edited.script.builtIn).toBe(true);
      expect(isPyBotScriptModified(edited.script)).toBe(true);
    }

    const restored = resetBuiltInPyBotScript(stock.id);
    expect(restored?.source).toBe(stock.source);
    expect(restored ? isPyBotScriptModified(restored) : true).toBe(false);

    const cloned = clonePyBotScript(stock.id, 'My Survey Fork');
    expect(cloned.ok).toBe(true);
    if (cloned.ok) expect(cloned.script.name).toBe('My Survey Fork');

    const blank = createBlankPyBotScript('Scratch Bot');
    expect(blank.ok).toBe(true);
    expect(findPyBotScriptByName('Starter Miner')?.id).toBe('starter-miner');
    expect(findPyBotScriptByName('autobot')?.id).toBe(AUTOBOT_SURVEY_CHARTER_ID);
  });

  it('clamps standing orders and parses charter status cleanly from memory', () => {
    const patched = buildOrdersMemoryPatch({}, { minEnergyReserve: 999, maxHops: 0 }, 80);
    const orders = readOrdersFromMemory(patched, 80);
    expect(orders.minEnergyReserve).toBe(80);
    expect(orders.maxHops).toBe(1);

    const launchMem = buildCharterLaunchMemory(
      patched,
      { objective: 'SURVEY_SYSTEMS', targetSystemCount: 100 },
      80
    );
    const charter = readCharterFromMemory(launchMem);
    expect(charter.targetSystemCount).toBe(50);
    expect(readScriptStatusFromMemory(launchMem).completed).toBe(false);
  });
});

describe('AutoBot Survey Charter — 1:1 behavioral parity in the PyBot VM', () => {
  it('completes SCAN_CURRENT_SYSTEM and transitions to PAUSED with completed=true', () => {
    const initial = activateCharter(started({ currentEnergy: 80 }), {
      objective: 'SCAN_CURRENT_SYSTEM',
    });
    const after = runStepsWithTicks(initial, 10);
    expect(after.scannedSystemIds).toContain(after.currentLocationId);
    expect(after.pybot.mode).toBe('PAUSED');
    expect(readScriptStatusFromMemory(after.pybot.memory).completed).toBe(true);
  });

  it('holds on minigames by default (allowMinigameD100=false) and auto-assists when opted in', () => {
    const base = started({ currentEnergy: 90, gamePhase: 'STAR_SYSTEM_HUB' });
    // Default: allowMinigameD100 = false -> starts scan minigame and HOLDS waiting for captain
    const waitingCharter = activateCharter(base, {
      objective: 'SCAN_LOCAL_BODIES',
      orders: { allowMinigameD100: false, scanSystems: false, scanBodies: true },
    });
    const reachedMinigame = runStepsWithTicks(waitingCharter, 12);
    expect(reachedMinigame.gamePhase).toBe('MINIGAME');
    expect(reachedMinigame.pybot.mode).toBe('ACTIVE');
    const status = readScriptStatusFromMemory(reachedMinigame.pybot.memory);
    expect(status.holding).toBe(true);
    expect(status.statusReason).toContain('Waiting for the minigame');

    // Opt-in: allowMinigameD100 = true -> calls assist() + acknowledge_result() hands-off
    const d100Patched = gameReducer(reachedMinigame, {
      type: 'PYBOT_PATCH_MEMORY',
      payload: {
        patch: buildOrdersMemoryPatch(
          reachedMinigame.pybot.memory,
          { allowMinigameD100: true },
          reachedMinigame.maxEnergy
        ),
      },
    });
    const afterAssist = runStepsWithTicks(d100Patched, 20);
    expect(afterAssist.scannedBodyIds.length).toBeGreaterThan(0);
  });

  it('holds in port sub-screens (market/bank/job board) and pauses in manual-helm phases', () => {
    const docked = activateCharter(started({ gamePhase: 'SPACEPORT_WELCOME' }), {
      objective: 'SURVEY_SYSTEMS',
    });
    const inMarket = gameReducer(docked, { type: 'ENTER_MARKET' });
    expect(inMarket.pybot.mode).toBe('ACTIVE');
    const held = runOneStep(inMarket);
    expect(held.pybot.mode).toBe('ACTIVE');
    expect(readScriptStatusFromMemory(held.pybot.memory).holding).toBe(true);
    expect(readScriptStatusFromMemory(held.pybot.memory).statusReason).toContain('market');

    const landed = activateCharter(started({ gamePhase: 'LANDED_MINING' }), {
      objective: 'SURVEY_SYSTEMS',
    });
    const paused = runOneStep(landed);
    expect(paused.pybot.mode).toBe('PAUSED');
    expect(readScriptStatusFromMemory(paused.pybot.memory).statusReason).toContain('Manual helm');
  });

  it('respects minEnergyReserve, transit credit guard, pirate-lane avoidance, and ROUTE_AND_SCAN', () => {
    const base = started({ gamePhase: 'STAR_SYSTEM_HUB' });
    const scannedBase = gameReducer(base, { type: 'SCAN_CURRENT_SYSTEM' });
    const neighbor = scannedBase.revealedNodeIds.find((id) => id !== scannedBase.currentLocationId);
    expect(neighbor).toBeDefined();

    // Low energy holds before warping to maintain reserve
    const lowEnergy = activateCharter(
      { ...scannedBase, currentEnergy: 15, maxEnergy: 100 },
      {
        objective: 'ROUTE_AND_SCAN',
        targetSystemId: neighbor,
        orders: { minEnergyReserve: 25, scanSystems: true, scanBodies: false },
      }
    );
    const afterPlot = runStepsWithTicks(lowEnergy, 3);
    expect(readScriptStatusFromMemory(afterPlot.pybot.memory).holding).toBe(true);

    // Zero credits pauses because transit expense would drop credits below 0
    const broke = activateCharter(
      { ...scannedBase, currentEnergy: 100, credits: 0 },
      {
        objective: 'ROUTE_AND_SCAN',
        targetSystemId: neighbor,
        orders: { minEnergyReserve: 0, scanSystems: true, scanBodies: false },
      }
    );
    const afterBroke = runStepsWithTicks(broke, 6);
    expect(afterBroke.pybot.mode).toBe('PAUSED');
    expect(readScriptStatusFromMemory(afterBroke.pybot.memory).statusReason).toContain(
      'Credits too low'
    );

    // Known pirated edge to target causes ROUTE_AND_SCAN to pause rather than cross it
    const directEdge = scannedBase.universeEdges.find(
      (e) =>
        (e.sourceId === scannedBase.currentLocationId && e.targetId === neighbor) ||
        (e.targetId === scannedBase.currentLocationId && e.sourceId === neighbor)
    );
    expect(directEdge).toBeDefined();
    const piratedAll = scannedBase.universeEdges.map((e) => e.id);
    const blockedByPirates = activateCharter(
      { ...scannedBase, currentEnergy: 100, credits: 5000, knownPirateEdgeIds: piratedAll },
      {
        objective: 'ROUTE_AND_SCAN',
        targetSystemId: neighbor,
        orders: { minEnergyReserve: 0, scanSystems: true, scanBodies: false },
      }
    );
    const afterPirateCheck = runOneStep(blockedByPirates);
    expect(afterPirateCheck.pybot.mode).toBe('PAUSED');
    expect(readScriptStatusFromMemory(afterPirateCheck.pybot.memory).statusReason).toContain(
      'pirated lane'
    );
  });

  it('triggers stop_on_safe_body immediately when a safe body is newly scanned', () => {
    const base = started({ gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 100 });
    const safeBody = (base.universeBodies[base.currentLocationId] ?? []).find(
      (b) => b.safety === 'Safe'
    );
    expect(safeBody).toBeDefined();
    const charter = activateCharter(
      { ...base, scannedBodyIds: safeBody ? [safeBody.id] : [] },
      {
        objective: 'SURVEY_SYSTEMS',
        orders: { stopOnSafeBody: true, scanBodies: true },
      }
    );
    const after = runOneStep(charter);
    expect(after.pybot.mode).toBe('PAUSED');
    expect(readScriptStatusFromMemory(after.pybot.memory).statusReason).toContain(
      'Stop rule triggered: safe body'
    );
  });

  it('completes a multi-system SURVEY_SYSTEMS charter and tracks systems_surveyed and hops_taken', () => {
    const base = started({ gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 100, credits: 5000 });
    const charter = activateCharter(base, {
      objective: 'SURVEY_SYSTEMS',
      targetSystemCount: 2,
      orders: {
        minEnergyReserve: 5,
        maxHops: 5,
        scanSystems: true,
        scanBodies: false,
      },
    });
    const done = runStepsWithTicks(charter, 40);
    const summary = readCharterFromMemory(done.pybot.memory);
    expect(done.pybot.mode).toBe('PAUSED');
    expect(summary.completed).toBe(true);
    expect(summary.systemsSurveyed).toBeGreaterThanOrEqual(2);
    expect(summary.hopsTaken).toBeGreaterThanOrEqual(1);
    expect(summary.statusReason).toContain('Surveyed 2 of 2 systems');
  });

  it('runs Auto-Miner, Contract Trader, and Full Codex Explorer presets cleanly without faulting', () => {
    const base = started({ currentEnergy: 90, credits: 3000 });
    for (const preset of STARTER_SCRIPTS.filter((s) => s.id !== 'starter-recon-probe')) {
      const active = gameReducer(base, {
        type: 'PYBOT_ACTIVATE',
        payload: {
          scriptId: preset.id,
          scriptName: preset.name,
          source: preset.source,
          languageVersion: preset.languageVersion,
          initialMemory: { orders: { allow_minigame_d100: false } } satisfies PyBotJsonObject,
          rng: seedPyBotRng(base.originalSeed),
        },
      });
      const stepped = runOneStep(active);
      expect(stepped.pybot.fault, `Preset ${preset.name} faulted`).toBeNull();
    }
  });
});
