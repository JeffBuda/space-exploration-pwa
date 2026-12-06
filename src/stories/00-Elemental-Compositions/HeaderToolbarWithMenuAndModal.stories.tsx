import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { DropdownAndMenu } from '@/components/elements/DropdownAndMenu';
import { ModalSheet } from '@/components/elements/ModalSheet';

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
          '**HeaderToolbarWithMenuAndModal**: Composes a compact top bar (ActionButton triggers + StatusBadge indicators) connected to DropdownAndMenu (actions + multi-tap hidden option) and ModalSheet (Dialog/AlertDialog confirmation or summary sheet). Neutral Primary Action / Secondary Action labels per Section 1. Local useState only.',
      },
    },
  },
};

function HeaderToolbarWithMenuAndModal() {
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
          <h3 className="text-sm font-semibold text-foreground">Toolbar Header</h3>
          <StatusBadge tone="active" compact>
            Active
          </StatusBadge>
        </div>
        <ActionButton
          variant="default"
          size="sm"
          onClick={() => setShowModal(true)}
          className="flex-shrink-0"
        >
          Action
        </ActionButton>
      </div>

      {/* Middle: dropdown + modal trigger */}
      <div className="space-y-3">
        <DropdownAndMenu
          placeholder="Select action"
          onSelect={handleActionSelect}
          menuItems={[
            { label: 'Option A', onSelect: () => handleActionSelect('Option A') },
            { label: 'Option B', onSelect: () => handleActionSelect('Option B') },
            {
              label: 'Destructive Action',
              onSelect: () => handleActionSelect('Destructive'),
              destructive: true,
            },
            { label: 'Cancel', onSelect: () => setSelectedAction(null) },
          ]}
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
          title="Confirm Action"
          description="Are you sure you want to proceed?"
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
          'Toolbar Header with Active badge, Action button, DropdownAndMenu (with destructive item + multi-tap hidden option), and ModalSheet confirmation. All connected via local state.',
      },
    },
  },
};
