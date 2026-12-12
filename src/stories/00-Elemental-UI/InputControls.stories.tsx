import type { Meta, StoryObj } from '@storybook/react';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { useState } from 'react';
import {
  ADV_LARGE_COUNT,
  ADV_LONG_LABEL,
  ADV_LONG_TAB_LABELS,
  ADV_MULTILINE_ERROR,
} from '@/stories/adversarialContent';

const meta: Meta<typeof InputControlsDemo> = {
  title: '00-Elemental-UI/InputControls',
  component: InputControlsDemo,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**InputControls**: Elemental form input primitives solving quantity, toggle, filter, and text entry problems. Composes: Stepper (-/+/Max + integer Input), ToggleSwitch (shadcn/ui Switch), PillGroup (ToggleGroup for filter/mode), SearchField (Input with clear button). Covers stepper bounds/direct entry, switch on/off, multi-option pills, and text empty/filled/disabled states.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof InputControlsDemo>;

// Demo wrapper to manage local state for interactive stories
function InputControlsDemo() {
  const [stepperValue, setStepperValue] = useState(10);
  const [switchOn, setSwitchOn] = useState(false);
  const [pillValue, setPillValue] = useState('option-a');
  const [searchValue, setSearchValue] = useState('');

  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Stepper (Quantity)</h3>
        <InputControls.Stepper
          value={stepperValue}
          min={0}
          max={100}
          onChange={setStepperValue}
          label="Quantity"
          maxButtonLabel="Max"
        />
      </div>

      <div className="space-y-4 border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">Toggle Switch</h3>
        <InputControls.ToggleSwitch
          checked={switchOn}
          onChange={setSwitchOn}
          label="Enable Feature"
        />
      </div>

      <div className="space-y-4 border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">Pill Group (Filter / Mode)</h3>
        <InputControls.PillGroup
          value={pillValue}
          onChange={setPillValue}
          options={[
            { value: 'option-a', label: 'Option A' },
            { value: 'option-b', label: 'Option B' },
            { value: 'option-c', label: 'Option C' },
          ]}
        />
      </div>

      <div className="space-y-4 border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">Search Field</h3>
        <InputControls.SearchField
          value={searchValue}
          onChange={setSearchValue}
          placeholder="Search items..."
          clearable
        />
        <p className="text-[10px] text-muted-foreground">Current: {searchValue || '(empty)'}</p>
      </div>

      <div className="space-y-4 border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">Text Area (Read-Only Readout)</h3>
        <InputControls.TextArea
          value={'Line one\nLine two\nLine three'}
          readOnly
          ariaLabel="Example transcript. Select all text to copy it."
        />
      </div>

      <div className="space-y-4 border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">Disabled States</h3>
        <InputControls.Stepper
          value={5}
          min={0}
          max={10}
          onChange={() => {}}
          disabled
          label="Quantity (Disabled)"
        />
        <InputControls.ToggleSwitch
          checked={true}
          onChange={() => {}}
          disabled
          label="Enable Feature (Disabled)"
        />
        <InputControls.PillGroup
          value="opt-a"
          onChange={() => {}}
          options={[{ value: 'opt-a', label: 'A' }]}
          disabled
        />
        <InputControls.SearchField
          value="locked"
          onChange={() => {}}
          disabled
          placeholder="Search (Disabled)"
        />
      </div>
    </div>
  );
}

export const _01_StepperVariants: Story = {
  name: '01_StepperVariants',
  render: () => <InputControlsDemo />,
  parameters: {
    docs: {
      description: {
        story:
          'Interactive stepper with -/+ buttons, direct integer entry, Max button, bounds enforcement (0-100). Shows label `Quantity`. Neutral sample per Section 1 rules.',
      },
    },
  },
};

function ToggleSwitchDemo() {
  const [checked, setChecked] = useState(false);
  return (
    <div className="flex flex-col gap-4 p-4">
      <InputControls.ToggleSwitch checked={checked} onChange={setChecked} label="Enable Feature" />
      <p className="text-[10px] text-muted-foreground">
        State: <span className="font-medium">{checked ? 'On' : 'Off'}</span>
      </p>
    </div>
  );
}

export const _02_ToggleSwitch: Story = {
  name: '02_ToggleSwitch',
  render: () => <ToggleSwitchDemo />,
  parameters: {
    docs: {
      description: {
        story:
          'ToggleSwitch on/off/disabled states. Uses shadcn/ui Switch (@radix-ui/react-switch) with 44px touch hitbox. Neutral labels.',
      },
    },
  },
};

function PillGroupDemo() {
  const [value, setValue] = useState('option-a');
  return (
    <div className="flex flex-col gap-4 p-4">
      <InputControls.PillGroup
        value={value}
        onChange={setValue}
        options={[
          { value: 'option-a', label: 'Option A' },
          { value: 'option-b', label: 'Option B' },
          { value: 'option-c', label: 'Option C' },
        ]}
      />
      <p className="text-[10px] text-muted-foreground">
        Selected: <span className="font-medium">{value}</span>
      </p>
    </div>
  );
}

export const _03_PillGroup: Story = {
  name: '03_PillGroup',
  render: () => <PillGroupDemo />,
  parameters: {
    docs: {
      description: {
        story:
          'PillGroup (ToggleGroup) for filter/mode selection. Single-select, 44px touch targets. Neutral Option A/B/C labels. Disabled state shown.',
      },
    },
  },
};

function SearchFieldDemo() {
  const [value, setValue] = useState('');
  return (
    <div className="flex flex-col gap-4 p-4">
      <InputControls.SearchField
        value={value}
        onChange={setValue}
        placeholder="Search items..."
        clearable
      />
      <p className="text-[10px] text-muted-foreground">
        Current: <span className="font-medium">{value || '(empty)'}</span>
      </p>
    </div>
  );
}

export const _04_SearchField: Story = {
  name: '04_SearchField',
  render: () => <SearchFieldDemo />,
  parameters: {
    docs: {
      description: {
        story:
          'SearchField with clear button (shows when value present), empty/filled/disabled states. Uses shadcn/ui Input with ActionButton clear. Neutral placeholder.',
      },
    },
  },
};

function FileInputDemo() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [triggerClickCount, setTriggerClickCount] = useState(0);

  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">FileInput (Default)</h3>
        <InputControls.FileInput
          onChange={setSelectedFile}
          accept=".json"
          triggerLabel="Import Save"
        />
        <p className="text-[10px] text-muted-foreground">
          Selected: <span className="font-medium">{selectedFile?.name ?? '(none)'}</span>
        </p>
      </div>

      <div className="space-y-4 border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">FileInput (Disabled)</h3>
        <InputControls.FileInput
          onChange={() => {}}
          accept=".json"
          triggerLabel="Import Save"
          disabled
        />
      </div>

      <div className="space-y-4 border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">
          FileInput (Custom Variant + onTriggerClick)
        </h3>
        <InputControls.FileInput
          onChange={setSelectedFile}
          accept=".json"
          triggerLabel="Import Save"
          triggerVariant="secondary"
          onTriggerClick={() => setTriggerClickCount((c) => c + 1)}
        />
        <p className="text-[10px] text-muted-foreground">
          Trigger clicks: <span className="font-medium">{triggerClickCount}</span>
        </p>
      </div>
    </div>
  );
}

export const _05_FileInput: Story = {
  name: '05_FileInput',
  render: () => <FileInputDemo />,
  parameters: {
    docs: {
      description: {
        story:
          'FileInput composes ActionButton + hidden native file input. Clicking the button opens the file dialog; onChange receives the File. Value resets so re-selecting the same file fires again. Includes disabled state and onTriggerClick callback.',
      },
    },
  },
};

function AdversarialDemo() {
  const [qty, setQty] = useState(ADV_LARGE_COUNT);
  const [on, setOn] = useState(true);
  const [pill, setPill] = useState('0');
  const [search, setSearch] = useState(ADV_LONG_LABEL);
  return (
    <div className="flex flex-col gap-6 p-4">
      <InputControls.Stepper
        value={qty}
        min={0}
        max={999999999}
        onChange={setQty}
        label={ADV_LONG_LABEL}
        maxButtonLabel="Max"
      />
      <InputControls.ToggleSwitch checked={on} onChange={setOn} label={ADV_LONG_LABEL} />
      <InputControls.PillGroup
        value={pill}
        onChange={setPill}
        options={ADV_LONG_TAB_LABELS.map((label, i) => ({ value: String(i), label }))}
      />
      <InputControls.SearchField
        value={search}
        onChange={setSearch}
        placeholder={ADV_LONG_LABEL}
        clearable
      />
      <p className="text-[10px] text-muted-foreground">{ADV_MULTILINE_ERROR}</p>
    </div>
  );
}

export const _06_AdversarialContent: Story = {
  name: '06_AdversarialContent',
  render: () => <AdversarialDemo />,
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic labels on every input, a nine-digit stepper value at its bounds, the longest pill labels, and a pre-filled long search string. Labels wrap/truncate inside their rows; controls keep the 44px floor and never collide with neighbours. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
