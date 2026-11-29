import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { Rocket, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

interface WelcomeScreenProps {
  hasExistingSave?: boolean;
  initialCredits?: number;
  initialEnergy?: number;
  maxEnergy?: number;
}

function WelcomeBackSwitch({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
      <span className="text-xs text-secondary-foreground">Preview WelcomeBack Modal</span>
      <button
        type="button"
        role="switch"
        aria-checked={open}
        onClick={onToggle}
        className={cn(
          'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
          open ? 'bg-primary' : 'bg-secondary'
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-background transition-transform',
            open ? 'translate-x-6' : 'translate-x-1'
          )}
        />
      </button>
    </div>
  );
}

function WelcomeBackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <ModalSheet
      title="Welcome Back"
      description="You mined 12 Fe and recharged 5 EN since your last visit."
      primaryActionLabel="Resume"
      onPrimaryAction={onClose}
      secondaryActionLabel="Dismiss"
      onSecondaryAction={onClose}
    >
      <div className="space-y-2 text-sm">
        <div className="flex items-center gap-2">
          <StatusBadge tone="secondary" compact>
            +12 Fe
          </StatusBadge>
          <span className="text-muted-foreground">mined while away</span>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge tone="active" compact>
            +5 EN
          </StatusBadge>
          <span className="text-muted-foreground">solar recharged</span>
        </div>
      </div>
    </ModalSheet>
  );
}

function NewRunConfirmModal({
  open,
  onAccept,
  onClose,
}: {
  open: boolean;
  onAccept: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <ModalSheet
      title="New Run"
      description="This will overwrite your existing save. Start a new run?"
      primaryActionLabel="Start New"
      onPrimaryAction={onAccept}
      secondaryActionLabel="Cancel"
      onSecondaryAction={onClose}
    >
      <p className="text-xs text-warning">Overwrites existing save data.</p>
    </ModalSheet>
  );
}

/**
 * WelcomeScreen — standalone session briefing (WELCOME_BRIEFING).
 * New Expedition initializes Sol, 100 CR, 100/100 EN, 1.0 EN/min regen.
 * Resume shows WelcomeBackModal preview toggle; New over existing save
 * triggers NewRunConfirmModal.
 */
export function WelcomeScreen({
  hasExistingSave = false,
  initialCredits = 100,
  initialEnergy = 100,
  maxEnergy = 100,
}: WelcomeScreenProps) {
  const [showBackModal, setShowBackModal] = useState(false);
  const [showNewRunConfirm, setShowNewRunConfirm] = useState(false);

  const handleNewExpedition = () => {
    if (hasExistingSave) {
      setShowNewRunConfirm(true);
      return;
    }
    console.log(
      'New Expedition → Sol,',
      initialCredits,
      'CR,',
      `${initialEnergy}/${maxEnergy}`,
      'EN, 1.0 EN/min'
    );
  };

  const handleResume = () => {
    setShowBackModal(true);
  };

  return (
    <div className="flex flex-col items-center justify-center gap-6 p-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary/10">
        <Rocket className="h-8 w-8 text-primary" />
      </div>
      <div className="space-y-2">
        <h2 className="text-lg font-bold text-foreground">Space Explorer</h2>
        <p className="text-sm text-muted-foreground">
          Sol · {initialCredits} CR · {initialEnergy}/{maxEnergy} EN · +1.0 EN/min
        </p>
      </div>
      <div className="w-full space-y-2">
        <ActionButton variant="default" className="w-full" onClick={handleNewExpedition}>
          <Rocket className="mr-2 h-4 w-4" /> New Expedition
        </ActionButton>
        <ActionButton variant="secondary" className="w-full" onClick={handleResume}>
          <RotateCcw className="mr-2 h-4 w-4" /> Resume Expedition
        </ActionButton>
      </div>
      {showBackModal && (
        <WelcomeBackModal open={showBackModal} onClose={() => setShowBackModal(false)} />
      )}
      <WelcomeBackSwitch open={showBackModal} onToggle={() => setShowBackModal((v) => !v)} />
      {showNewRunConfirm && (
        <NewRunConfirmModal
          open={showNewRunConfirm}
          onAccept={() => {
            setShowNewRunConfirm(false);
            console.log('New run started');
          }}
          onClose={() => setShowNewRunConfirm(false)}
        />
      )}
    </div>
  );
}

export default WelcomeScreen;
