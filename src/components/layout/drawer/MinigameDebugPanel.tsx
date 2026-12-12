import { useId, useState } from 'react';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { ActionButton } from '@/components/elements/ActionButton';
import { MenuRow } from '@/components/elements/MenuRow';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { MinigameExportButton } from './MinigameExportButton';
import type {
  MinigameDebugGame,
  MinigameDebugParam,
  MinigameDebugProps,
} from '@/lib/minigameDebug.types';

type ParamRowProps = Pick<MinigameDebugProps, 'onSetParam'> & {
  readonly game: MinigameDebugGame;
  readonly param: MinigameDebugParam;
};

function ParamRow({ game, param, onSetParam }: ParamRowProps) {
  return (
    <div className="flex flex-col gap-1">
      <InputControls.Stepper
        value={param.value}
        min={param.min}
        max={param.max}
        label={`${game.title}: ${param.label} (${param.unit})`}
        onChange={(value) => {
          onSetParam(game.kind, param.id, value);
        }}
      />
      <p className="text-label text-muted-foreground">
        {param.effect} Range {param.min} to {param.max}, default {param.default}.
      </p>
    </div>
  );
}

type GameSectionProps = Omit<MinigameDebugProps, 'games'> & {
  readonly game: MinigameDebugGame;
  readonly expanded: boolean;
  readonly onToggle: () => void;
};

function GameSection({
  game,
  onSetParam,
  onStart,
  onReset,
  prepareExport,
  expanded,
  onToggle,
}: GameSectionProps) {
  const regionId = useId();
  const paramCount = `${String(game.params.length)} ${game.params.length === 1 ? 'parameter' : 'parameters'}`;
  return (
    <section
      aria-label={`${game.title} tuning`}
      className="overflow-hidden rounded-xl border border-border bg-muted/30"
    >
      <div className="flex items-center gap-2">
        <MenuRow
          title={game.title}
          subtitle={paramCount}
          trailing={
            game.tuned ? (
              <StatusBadge tone="caution" compact>
                Tuned
              </StatusBadge>
            ) : undefined
          }
          expanded={expanded}
          ariaControls={regionId}
          ariaLabel={`${expanded ? 'Collapse' : 'Expand'} ${game.title} tuning`}
          onClick={onToggle}
          className="min-w-0 flex-1"
        />
        <ActionButton
          variant="default"
          size="sm"
          className="mr-2 shrink-0"
          onClick={() => {
            onStart(game.kind);
          }}
        >
          {`Practice ${game.title}`}
        </ActionButton>
      </div>
      {expanded ? (
        <div id={regionId} className="space-y-3 border-t border-border p-3">
          {game.params.map((param) => (
            <ParamRow key={param.id} game={game} param={param} onSetParam={onSetParam} />
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              variant="outline"
              size="sm"
              disabled={!game.tuned}
              onClick={() => {
                onReset(game.kind);
              }}
            >
              {`Reset ${game.title}`}
            </ActionButton>
            <MinigameExportButton game={game} prepareExport={prepareExport} />
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * MinigameDebugPanel — the Debug tab's Minigames group: one collapsible card per game
 * (closed by default), each holding a stepper per parameter, a reset, and the export.
 * Practice stays visible in the card header; a run started after a change plays
 * under the new values.
 */
export function MinigameDebugPanel({
  games,
  onSetParam,
  onStart,
  onReset,
  prepareExport,
}: MinigameDebugProps) {
  const [openKinds, setOpenKinds] = useState<ReadonlySet<string>>(new Set());
  if (games.length === 0) return null;
  const toggle = (kind: string) => {
    setOpenKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) {
        next.delete(kind);
      } else {
        next.add(kind);
      }
      return next;
    });
  };
  return (
    <section aria-label="Minigame tuning" className="space-y-1.5">
      <h3
        data-ux-critical
        className="px-1 text-label font-semibold tracking-wide text-muted-foreground uppercase"
      >
        Minigames
      </h3>
      <div className="space-y-2">
        {games.map((game) => (
          <GameSection
            key={game.kind}
            game={game}
            expanded={openKinds.has(game.kind)}
            onToggle={() => toggle(game.kind)}
            onSetParam={onSetParam}
            onStart={onStart}
            onReset={onReset}
            prepareExport={prepareExport}
          />
        ))}
      </div>
    </section>
  );
}
