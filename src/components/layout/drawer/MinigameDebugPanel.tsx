import { InputControls } from '@/components/elements/InputControlsNamespace';
import { ActionButton } from '@/components/elements/ActionButton';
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

function GameSection({
  game,
  onSetParam,
  onStart,
  onReset,
  prepareExport,
}: Omit<MinigameDebugProps, 'games'> & {
  readonly game: MinigameDebugGame;
}) {
  return (
    <section aria-label={`${game.title} tuning`} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-medium text-secondary-foreground">{game.title}</h3>
        {game.tuned ? (
          <StatusBadge tone="caution" compact>
            Tuned
          </StatusBadge>
        ) : null}
        <ActionButton
          variant="default"
          size="sm"
          onClick={() => {
            onStart(game.kind);
          }}
        >
          {`Practice ${game.title}`}
        </ActionButton>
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
      </div>
      {game.params.map((param) => (
        <ParamRow key={param.id} game={game} param={param} onSetParam={onSetParam} />
      ))}
      <MinigameExportButton game={game} prepareExport={prepareExport} />
    </section>
  );
}

/**
 * MinigameDebugPanel — the Debug tab's Minigames section: one stepper per parameter of every
 * game, a reset, and a Tuned badge. A run started after a change plays under the new values.
 */
export function MinigameDebugPanel({
  games,
  onSetParam,
  onStart,
  onReset,
  prepareExport,
}: MinigameDebugProps) {
  if (games.length === 0) return null;
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-secondary-foreground">Minigames</p>
      {games.map((game) => (
        <GameSection
          key={game.kind}
          game={game}
          onSetParam={onSetParam}
          onStart={onStart}
          onReset={onReset}
          prepareExport={prepareExport}
        />
      ))}
    </div>
  );
}
