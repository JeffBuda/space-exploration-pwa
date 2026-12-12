import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup } from '@/components/elements/InputControls';
import { ModalSheet } from '@/components/elements/ModalSheet';
import {
  ADV_LONG_LABEL,
  ADV_LONG_SYSTEM_NAME,
  ADV_LONG_TAB_LABELS,
  ADV_MULTILINE_ERROR,
} from '@/stories/adversarialContent';

const meta: Meta<typeof HeaderToolbarWithMenuAndModal> = {
  title: '00-Elemental-Compositions/HeaderToolbarWithMenuAndModal',
  component: HeaderToolbarWithMenuAndModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**HeaderToolbarWithMenuAndModal**: Composes a compact top bar (ActionButton triggers + StatusBadge indicators) connected to a PillGroup action picker and ModalSheet (Dialog/AlertDialog confirmation or summary sheet). Neutral Primary Action / Secondary Action labels per Section 1. Local useState only.',
      },
    },
  },
};

interface HeaderToolbarProps {
  heading?: string;
  actionLabel?: string;
  pillOptions?: { value: string; label: string }[];
  modalTitle?: string;
  modalDescription?: string;
}

const DEFAULT_PILLS = [
  { value: 'Option A', label: 'Option A' },
  { value: 'Option B', label: 'Option B' },
  { value: 'Destructive', label: 'Destructive Action' },
];

function HeaderToolbarWithMenuAndModal({
  heading = 'Toolbar Header',
  actionLabel = 'Action',
  pillOptions = DEFAULT_PILLS,
  modalTitle = 'Confirm Action',
  modalDescription = 'Are you sure you want to proceed?',
}: HeaderToolbarProps) {
  const [showModal, setShowModal] = useState(false);
  const [selectedAction, setSelectedAction] = useState<string | null>(null);

  const handleActionSelect = (action: string) => {
    setSelectedAction(action);
  };

  const handleConfirm = () => {
    setShowModal(false);
  };

  const handleCancel = () => {
    setShowModal(false);
  };

  return (
    <div className="flex flex-col gap-3 p-4">
      {/* Compact header */}
      <div className="flex min-h-[60px] items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{heading}</h3>
          <StatusBadge tone="success" compact>
            Active
          </StatusBadge>
        </div>
        <ActionButton
          variant="default"
          size="sm"
          onClick={() => setShowModal(true)}
          className="shrink-0"
        >
          {actionLabel}
        </ActionButton>
      </div>

      {/* Middle: dropdown + modal trigger */}
      <div className="space-y-3">
        <PillGroup
          ariaLabel="Select action"
          value={selectedAction ?? ''}
          onChange={handleActionSelect}
          options={pillOptions}
        />
        <p className="text-[10px] text-muted-foreground">
          {selectedAction ? `Selected: ${selectedAction}` : 'No selection'}
        </p>
      </div>

      {/* ModalSheet confirmation */}
      {showModal ? (
        <ModalSheet
          open={showModal}
          onOpenChange={setShowModal}
          title={modalTitle}
          description={modalDescription}
          primaryActionLabel="Confirm"
          onPrimaryAction={handleConfirm}
          secondaryActionLabel="Cancel"
          onSecondaryAction={handleCancel}
        >
          <div className="space-y-2 rounded-lg border bg-card p-3">
            <p className="text-[10px] text-muted-foreground">
              This will execute the selected action. No native dialogs are used.
            </p>
          </div>
        </ModalSheet>
      ) : null}

      {/* Bottom: summary row */}
      <div className="mt-2 space-y-1 rounded-lg border bg-card p-3">
        <p className="text-[10px] text-muted-foreground">Selected: {selectedAction ?? 'None'}</p>
      </div>
    </div>
  );
}

export default meta;
type Story = StoryObj<typeof HeaderToolbarWithMenuAndModal>;

export const _01_HeaderToolbarWithMenuAndModal: Story = {
  name: '01_HeaderToolbarWithMenuAndModal',
  render: () => <HeaderToolbarWithMenuAndModal />,
  parameters: {
    docs: {
      description: {
        story:
          'Toolbar Header with Active badge, Action button, a PillGroup action picker, and ModalSheet confirmation. All connected via local state.',
      },
    },
  },
};

export const _02_AdversarialContent: Story = {
  name: '02_AdversarialContent',
  render: () => (
    <HeaderToolbarWithMenuAndModal
      heading={ADV_LONG_SYSTEM_NAME}
      actionLabel={ADV_LONG_LABEL}
      pillOptions={ADV_LONG_TAB_LABELS.map((label) => ({ value: label, label }))}
      modalTitle={ADV_LONG_LABEL}
      modalDescription={ADV_MULTILINE_ERROR}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic heading, toolbar action, and pill labels, with the longest modal title and multiline description behind the action. The header row keeps the action reachable; open the modal to audit its containment. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
