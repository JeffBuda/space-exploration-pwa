import { ModalSheet } from '@/components/elements/ModalSheet';
import { RevealCard, type RevealCardProps } from '@/components/elements/RevealCard';

export interface DiscoveryRevealProps {
  card: RevealCardProps;
  /** Close the reveal and carry on. */
  onKeepMining: () => void;
  /** Close the reveal and open the Codex. */
  onViewCodex: () => void;
}

/** DiscoveryReveal — full-screen first-discovery moment. Closing it any way counts as Keep mining. */
export function DiscoveryReveal({ card, onKeepMining, onViewCodex }: DiscoveryRevealProps) {
  return (
    <ModalSheet
      variant="takeover"
      explicitDismiss
      title="New element discovered"
      description={`${card.element.name} joins your Codex.`}
      primaryActionLabel="Keep mining"
      onPrimaryAction={onKeepMining}
      secondaryActionLabel="View Codex"
      onSecondaryAction={onViewCodex}
      onOpenChange={(open) => {
        if (!open) onKeepMining();
      }}
    >
      <RevealCard {...card} />
    </ModalSheet>
  );
}
