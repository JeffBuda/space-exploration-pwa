import { ActionButton } from '@/components/elements/ActionButton';

interface GameTabProps {
  onViewGuide?: () => void;
  onInstallGuide?: () => void;
  onForceUpdate?: () => void;
  onExportSave?: () => void;
  onImportSave?: () => void;
  onNewRun?: () => void;
}

export function GameTab(props: GameTabProps) {
  const { onViewGuide, onInstallGuide, onForceUpdate, onExportSave, onImportSave, onNewRun } =
    props;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Game Utilities</p>
      <div className="space-y-2">
        <ActionButton variant="outline" className="w-full justify-start" onClick={onViewGuide}>
          <span>View Game Guide</span>
        </ActionButton>
        <ActionButton variant="outline" className="w-full justify-start" onClick={onInstallGuide}>
          <span>iOS Install Guide</span>
        </ActionButton>
        <ActionButton variant="outline" className="w-full justify-start" onClick={onForceUpdate}>
          <span>Force UI Update (Preserve Save)</span>
        </ActionButton>
        <div className="border-t border-border pt-2" />
        <ActionButton variant="outline" className="w-full justify-start" onClick={onExportSave}>
          <span>Export Save</span>
        </ActionButton>
        <ActionButton variant="outline" className="w-full justify-start" onClick={onImportSave}>
          <span>Import Save</span>
        </ActionButton>
        <div className="border-t border-border pt-2" />
        <ActionButton variant="destructive" className="w-full justify-start" onClick={onNewRun}>
          <span>New Run / Reset</span>
        </ActionButton>
      </div>
    </div>
  );
}
