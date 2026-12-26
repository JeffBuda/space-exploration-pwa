import type { Meta, StoryObj } from '@storybook/react';
import { InstructionTraceBlock } from '@/components/elements/InstructionTraceBlock';

interface SampleInstruction {
  readonly line: number;
  readonly kind: string;
  readonly result?: string;
}

const SAMPLE: readonly SampleInstruction[] = [
  { line: 3, kind: 'Assign' },
  { line: 3, kind: 'Constant', result: '7' },
  { line: 4, kind: 'Return' },
];

const formatSample = (trace: readonly SampleInstruction[]): string =>
  trace
    .map(
      (item, index) =>
        `#${String(index + 1).padStart(5, '0')} L${String(item.line)}  ${item.kind}${
          item.result === undefined ? '' : ` -> ${item.result}`
        }`
    )
    .join('\n');

const meta: Meta<typeof InstructionTraceBlock<SampleInstruction>> = {
  title: '00-Elemental-UI/InstructionTraceBlock',
  component: InstructionTraceBlock,
  tags: ['autodocs'],
  args: { trace: SAMPLE, format: formatSample },
};

export default meta;
type Story = StoryObj<typeof InstructionTraceBlock<SampleInstruction>>;

export const _01_Closed: Story = { name: '01_Closed' };

export const _02_SingleInstruction: Story = {
  name: '02_SingleInstruction',
  args: { trace: SAMPLE.slice(0, 1) },
};
