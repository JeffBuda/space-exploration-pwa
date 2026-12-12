import { ActionButton } from '@/components/elements/ActionButton';
import { usePreparedFile } from '@/hooks/usePreparedFile';
import type { MinigameDebugGame, MinigameDebugProps } from '@/lib/minigameDebug.types';
import { shareOrDownload } from '@/lib/shareOrDownload';

type ExportButtonProps = Pick<MinigameDebugProps, 'prepareExport'> & {
  readonly game: MinigameDebugGame;
};

const tuningKey = (game: MinigameDebugGame): string =>
  game.params.map((param) => `${param.id}=${String(param.value)}`).join(',');

/**
 * Export Minigame {name} logs. The file is built when the section shows, and again when the tuning
 * changes, so the tap only hands it over: an await between the tap and the share sheet loses the
 * gesture on iOS.
 */
export function MinigameExportButton({ game, prepareExport }: ExportButtonProps) {
  const file = usePreparedFile(() => prepareExport(game.kind), `${game.kind}|${tuningKey(game)}`);
  return (
    <div className="flex flex-col gap-1">
      <ActionButton
        variant="outline"
        size="sm"
        disabled={!file}
        onClick={() => {
          if (file) shareOrDownload(file);
        }}
      >
        {`Export Minigame ${game.title} logs`}
      </ActionButton>
      <p className="text-label text-muted-foreground">
        The file holds your recent attempts, your browser and screen size. It has no save data.
      </p>
    </div>
  );
}
