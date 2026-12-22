import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup, SelectField, ToggleSwitch } from '@/components/elements/InputControls';
import { Stepper } from '@/components/elements/Stepper';
import type { GameState, PyBotJsonObject } from '@/engine/gameStateMachine.types';
import {
  AUTOPYLOT_LIMITS,
  buildCharterLaunchMemory,
  buildOrdersMemoryPatch,
  readCharterFromMemory,
  readOrdersFromMemory,
  type AutoPylotBodyFilter,
  type AutoPylotCharterLaunch,
  type AutoPylotObjective,
  type AutoPylotStandingOrders,
} from '@/lib/pybotCharterConfig';
import { lookup } from '@/lib/records';
import { SettingsGroup } from './SettingsGroup';

export interface PyBotCharterPanelProps {
  readonly state: GameState;
  readonly canLaunch: boolean;
  readonly onLaunchCharter: (initialMemory: PyBotJsonObject) => void;
  readonly onPatchMemory: (patch: PyBotJsonObject) => void;
}

const OBJECTIVE_OPTIONS: { value: AutoPylotObjective; label: string }[] = [
  { value: 'SURVEY_SYSTEMS', label: 'Survey' },
  { value: 'SCAN_CURRENT_SYSTEM', label: 'Scan sys' },
  { value: 'SCAN_LOCAL_BODIES', label: 'Bodies' },
  { value: 'ROUTE_AND_SCAN', label: 'Route' },
];

const BODY_FILTER_OPTIONS: { value: AutoPylotBodyFilter; label: string }[] = [
  { value: 'ALL', label: 'All bodies' },
  { value: 'PLANETS_ONLY', label: 'Planets only' },
];

function revealedSystemOptions(state: GameState): readonly { value: string; label: string }[] {
  return state.revealedNodeIds
    .map((id) => ({ value: id, label: lookup(state.universeNodes, id)?.name ?? id }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function StandingOrdersSection(props: {
  readonly orders: AutoPylotStandingOrders;
  readonly maxEnergy: number;
  readonly onChange: (change: Partial<AutoPylotStandingOrders>) => void;
}) {
  const { orders, maxEnergy, onChange } = props;
  const maxReserve = Math.min(AUTOPYLOT_LIMITS.maxReserveEnergy, Math.floor(maxEnergy));
  return (
    <SettingsGroup label="Standing orders" cardClassName="space-y-3">
      <div className="flex flex-wrap gap-4">
        <Stepper
          label="Energy reserve (EN)"
          value={orders.minEnergyReserve}
          min={0}
          max={maxReserve}
          onChange={(minEnergyReserve) => onChange({ minEnergyReserve })}
        />
        <Stepper
          label="Max hops"
          value={orders.maxHops}
          min={1}
          max={AUTOPYLOT_LIMITS.maxHops}
          onChange={(maxHops) => onChange({ maxHops })}
        />
      </div>
      <div className="space-y-2">
        <ToggleSwitch
          label="Scan systems"
          checked={orders.scanSystems}
          onChange={(scanSystems) => onChange({ scanSystems })}
        />
        <ToggleSwitch
          label="Scan bodies"
          checked={orders.scanBodies}
          onChange={(scanBodies) => onChange({ scanBodies })}
        />
        <ToggleSwitch
          label="Stop on safe body"
          checked={orders.stopOnSafeBody}
          onChange={(stopOnSafeBody) => onChange({ stopOnSafeBody })}
        />
        <ToggleSwitch
          label="Stop on unsafe body"
          checked={orders.stopOnUnsafeBody}
          onChange={(stopOnUnsafeBody) => onChange({ stopOnUnsafeBody })}
        />
        <ToggleSwitch
          label="Auto d100 minigame assist"
          checked={orders.allowMinigameD100}
          onChange={(allowMinigameD100) => onChange({ allowMinigameD100 })}
        />
      </div>
      <div className="space-y-1">
        <span className="text-xs text-muted-foreground">Body filter</span>
        <PillGroup
          ariaLabel="Body filter"
          value={orders.bodyFilter}
          options={BODY_FILTER_OPTIONS}
          onChange={(next) => {
            if (next === 'ALL' || next === 'PLANETS_ONLY') onChange({ bodyFilter: next });
          }}
        />
      </div>
    </SettingsGroup>
  );
}

/**
 * Structured AutoPylot Charter launcher & Standing Orders controls.
 * Reads/writes `pybot.memory` directly so changes apply live without overwriting custom Python.
 */
export function PyBotCharterPanel({
  state,
  canLaunch,
  onLaunchCharter,
  onPatchMemory,
}: PyBotCharterPanelProps) {
  const savedCharter = readCharterFromMemory(state.pybot.memory);
  const orders = readOrdersFromMemory(state.pybot.memory, state.maxEnergy);
  const systemOptions = revealedSystemOptions(state);

  const [objective, setObjective] = useState<AutoPylotObjective>(savedCharter.objective);
  const [targetCount, setTargetCount] = useState<number>(savedCharter.targetSystemCount);
  const firstSystem = systemOptions.at(0)?.value ?? state.currentLocationId;
  const [targetSystemId, setTargetSystemId] = useState<string>(
    savedCharter.targetSystemId ?? firstSystem
  );

  const handleOrdersChange = (change: Partial<AutoPylotStandingOrders>) => {
    onPatchMemory(buildOrdersMemoryPatch(state.pybot.memory, change, state.maxEnergy));
  };

  const handleLaunch = () => {
    const launch: AutoPylotCharterLaunch = {
      objective,
      targetSystemCount: targetCount,
      targetSystemId: objective === 'ROUTE_AND_SCAN' ? targetSystemId : null,
      orders,
    };
    onLaunchCharter(buildCharterLaunchMemory(state.pybot.memory, launch, state.maxEnergy));
  };

  return (
    <div data-testid="pybot-charter-panel" className="space-y-4">
      <SettingsGroup label="Charter mission" cardClassName="space-y-3">
        <PillGroup
          ariaLabel="Charter objective"
          value={objective}
          options={OBJECTIVE_OPTIONS}
          onChange={(next) => {
            if (
              next === 'SURVEY_SYSTEMS' ||
              next === 'SCAN_CURRENT_SYSTEM' ||
              next === 'SCAN_LOCAL_BODIES' ||
              next === 'ROUTE_AND_SCAN'
            ) {
              setObjective(next);
            }
          }}
        />
        {objective === 'SURVEY_SYSTEMS' ? (
          <Stepper
            label="Target systems"
            value={targetCount}
            min={1}
            max={AUTOPYLOT_LIMITS.maxTargetSystems}
            onChange={setTargetCount}
          />
        ) : null}
        {objective === 'ROUTE_AND_SCAN' ? (
          <SelectField
            ariaLabel="Target star system"
            value={targetSystemId}
            options={systemOptions}
            onChange={setTargetSystemId}
          />
        ) : null}
        <ActionButton
          type="button"
          onClick={handleLaunch}
          disabled={!canLaunch}
          data-testid="pybot-launch-charter"
        >
          Launch Charter
        </ActionButton>
      </SettingsGroup>
      <StandingOrdersSection
        orders={orders}
        maxEnergy={state.maxEnergy}
        onChange={handleOrdersChange}
      />
    </div>
  );
}
