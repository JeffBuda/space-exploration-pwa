import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ToggleSwitch,
  PillGroup,
  SearchField,
  FileInput,
  TextArea,
  type FileInputProps,
} from './InputControls';
import { Stepper } from './Stepper';

describe('Stepper', () => {
  it('renders label when provided', () => {
    render(<Stepper value={5} min={0} max={10} onChange={vi.fn()} label="Quantity" />);
    expect(screen.getByText('Quantity')).toBeInTheDocument();
  });

  it('renders decrement and increment buttons', () => {
    render(<Stepper value={5} min={0} max={10} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Decrement' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increment' })).toBeInTheDocument();
  });

  it('renders Max button when maxButtonLabel is provided', () => {
    render(<Stepper value={5} min={0} max={10} onChange={vi.fn()} maxButtonLabel="Max" />);
    expect(screen.getByRole('button', { name: 'Max' })).toBeInTheDocument();
  });

  it('renders Max as a standard text button, not a square icon button', () => {
    render(<Stepper value={5} min={0} max={10} onChange={vi.fn()} maxButtonLabel="Max" />);
    const max = screen.getByRole('button', { name: 'Max' });
    expect(max).not.toHaveAttribute('data-icon');
    expect(max).toHaveTextContent('Max');
    expect(screen.getByRole('button', { name: 'Increment' })).toHaveAttribute('data-icon', 'true');
  });

  it('does not render Max button when maxButtonLabel is empty', () => {
    render(<Stepper value={5} min={0} max={10} onChange={vi.fn()} maxButtonLabel="" />);
    expect(screen.queryByRole('button', { name: 'Max' })).not.toBeInTheDocument();
  });

  it('disables decrement button at min value', () => {
    render(<Stepper value={0} min={0} max={10} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Decrement' })).toBeDisabled();
  });

  it('disables increment button at max value', () => {
    render(<Stepper value={10} min={0} max={10} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Increment' })).toBeDisabled();
  });

  it('disables all buttons when disabled prop is true', () => {
    render(<Stepper value={5} min={0} max={10} onChange={vi.fn()} disabled />);
    expect(screen.getByRole('button', { name: 'Decrement' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increment' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Max' })).toBeDisabled();
  });

  it('calls onChange with incremented value when increment clicked', async () => {
    const onChange = vi.fn();
    render(<Stepper value={5} min={0} max={10} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Increment' }));
    expect(onChange).toHaveBeenCalledWith(6);
  });

  it('calls onChange with decremented value when decrement clicked', async () => {
    const onChange = vi.fn();
    render(<Stepper value={5} min={0} max={10} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Decrement' }));
    expect(onChange).toHaveBeenCalledWith(4);
  });

  it('calls onChange with max value when Max button clicked', async () => {
    const onChange = vi.fn();
    render(<Stepper value={5} min={0} max={10} onChange={onChange} maxButtonLabel="Max" />);
    await userEvent.click(screen.getByRole('button', { name: 'Max' }));
    expect(onChange).toHaveBeenCalledWith(10);
  });

  it('clamps value to min when input is below min', async () => {
    const onChange = vi.fn();
    render(<Stepper value={5} min={0} max={10} onChange={onChange} />);
    const input = screen.getByRole('spinbutton');
    await userEvent.clear(input);
    await userEvent.type(input, '-5');
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it('clamps value to max when input is above max', async () => {
    const onChange = vi.fn();
    render(<Stepper value={5} min={0} max={10} onChange={onChange} />);
    const input = screen.getByRole('spinbutton');
    await userEvent.clear(input);
    await userEvent.type(input, '100');
    expect(onChange).toHaveBeenCalledWith(10);
  });

  it('uses default min/max when not provided', () => {
    render(<Stepper value={50} onChange={vi.fn()} />);
    // Default min=0, max=100
    expect(screen.getByRole('button', { name: 'Decrement' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increment' })).not.toBeDisabled();
  });

  it('applies custom className', () => {
    const { container } = render(
      <Stepper value={5} onChange={vi.fn()} className="custom-stepper" />
    );
    expect(container.firstChild).toHaveClass('custom-stepper');
  });

  it('renders input with correct aria-label', () => {
    render(<Stepper value={5} min={0} max={10} onChange={vi.fn()} label="Test Label" />);
    const input = screen.getByRole('spinbutton');
    expect(input).toHaveAttribute('aria-label', 'Test Label');
  });
});

describe('ToggleSwitch', () => {
  it('renders label when provided', () => {
    render(<ToggleSwitch checked={false} onChange={vi.fn()} label="Enable Feature" />);
    expect(screen.getByText('Enable Feature')).toBeInTheDocument();
  });

  it('renders switch in checked state', () => {
    render(<ToggleSwitch checked={true} onChange={vi.fn()} />);
    const switchEl = screen.getByRole('switch');
    expect(switchEl).toBeChecked();
    expect(switchEl).toHaveAttribute('aria-checked', 'true');
  });

  it('renders switch in unchecked state', () => {
    render(<ToggleSwitch checked={false} onChange={vi.fn()} />);
    const switchEl = screen.getByRole('switch');
    expect(switchEl).not.toBeChecked();
    expect(switchEl).toHaveAttribute('aria-checked', 'false');
  });

  it('calls onChange when clicked', async () => {
    const onChange = vi.fn();
    render(<ToggleSwitch checked={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole('switch'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('disables switch when disabled prop is true', () => {
    render(<ToggleSwitch checked={false} onChange={vi.fn()} disabled />);
    expect(screen.getByRole('switch')).toBeDisabled();
  });

  it('does not call onChange when disabled switch is clicked', async () => {
    const onChange = vi.fn();
    render(<ToggleSwitch checked={false} onChange={onChange} disabled />);
    await userEvent.click(screen.getByRole('switch'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('uses ariaChecked prop when provided', () => {
    render(<ToggleSwitch checked={true} onChange={vi.fn()} ariaChecked={false} />);
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  });

  it('applies custom className to wrapper', () => {
    const { container } = render(
      <ToggleSwitch checked={false} onChange={vi.fn()} className="custom-toggle" />
    );
    expect(container.firstChild).toHaveClass('custom-toggle');
  });

  it('applies switchClassName to switch element', () => {
    render(<ToggleSwitch checked={false} onChange={vi.fn()} switchClassName="custom-switch" />);
    expect(screen.getByRole('switch')).toHaveClass('custom-switch');
  });

  it('applies data-state checked/unchecked classes', () => {
    const { rerender } = render(<ToggleSwitch checked={true} onChange={vi.fn()} />);
    expect(screen.getByRole('switch')).toHaveClass('data-[state=checked]:bg-primary');
    rerender(<ToggleSwitch checked={false} onChange={vi.fn()} />);
    expect(screen.getByRole('switch')).toHaveClass('data-[state=unchecked]:bg-input');
  });
});

describe('PillGroup', () => {
  const options = [
    { value: 'a', label: 'Option A' },
    { value: 'b', label: 'Option B' },
    { value: 'c', label: 'Option C' },
  ];

  it('renders all options as pills', () => {
    render(<PillGroup value="a" onChange={vi.fn()} options={options} />);
    expect(screen.getByRole('radio', { name: 'Option A' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Option B' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Option C' })).toBeInTheDocument();
  });

  it('marks selected option as checked', () => {
    render(<PillGroup value="b" onChange={vi.fn()} options={options} />);
    expect(screen.getByRole('radio', { name: 'Option B' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Option A' })).not.toBeChecked();
  });

  it('calls onChange when option is clicked', async () => {
    const onChange = vi.fn();
    render(<PillGroup value="a" onChange={onChange} options={options} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Option C' }));
    expect(onChange).toHaveBeenCalledWith('c');
  });

  it('disables all options when disabled prop is true', () => {
    render(<PillGroup value="a" onChange={vi.fn()} options={options} disabled />);
    expect(screen.getByRole('radio', { name: 'Option A' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Option B' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Option C' })).toBeDisabled();
  });

  it('does not call onChange when disabled option is clicked', async () => {
    const onChange = vi.fn();
    render(<PillGroup value="a" onChange={onChange} options={options} disabled />);
    await userEvent.click(screen.getByRole('radio', { name: 'Option B' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('applies custom className', () => {
    const { container } = render(
      <PillGroup value="a" onChange={vi.fn()} options={options} className="custom-pills" />
    );
    expect(container.firstChild).toHaveClass('custom-pills');
  });

  it('renders pills with min-h-[44px] touch target', () => {
    render(<PillGroup value="a" onChange={vi.fn()} options={options} />);
    expect(screen.getByRole('radio', { name: 'Option A' })).toHaveClass('min-h-[44px]');
  });
});

describe('SearchField', () => {
  it('renders input with placeholder', () => {
    render(<SearchField value="" onChange={vi.fn()} placeholder="Search..." />);
    expect(screen.getByPlaceholderText('Search...')).toBeInTheDocument();
  });

  it('calls onBlur when the input loses focus', async () => {
    const onBlur = vi.fn();
    render(<SearchField value="" onChange={vi.fn()} placeholder="Search..." onBlur={onBlur} />);
    await userEvent.click(screen.getByPlaceholderText('Search...'));
    await userEvent.tab();
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('renders clear button when value is not empty and clearable', () => {
    render(<SearchField value="test" onChange={vi.fn()} clearable />);
    expect(screen.getByRole('button', { name: 'Clear search' })).toBeInTheDocument();
  });

  it('does not render clear button when value is empty', () => {
    render(<SearchField value="" onChange={vi.fn()} clearable />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });

  it('does not render clear button when clearable is false', () => {
    render(<SearchField value="test" onChange={vi.fn()} clearable={false} />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });

  it('does not render clear button when disabled', () => {
    render(<SearchField value="test" onChange={vi.fn()} clearable disabled />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });

  it('can be a labelled plain text field with its own input classes', () => {
    render(
      <SearchField
        value=""
        onChange={vi.fn()}
        type="text"
        ariaLabel="Message to StarBot"
        inputClassName="min-h-[44px]"
        clearable={false}
      />
    );
    const input = screen.getByRole('textbox', { name: 'Message to StarBot' });
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveClass('min-h-[44px]');
  });

  it('calls onChange with input value', async () => {
    const onChange = vi.fn();
    // Use a wrapper with useState to properly control the input
    const SearchFieldWrapper = ({ onChange }: { onChange: (v: string) => void }) => {
      const [value, setValue] = React.useState('');
      return (
        <SearchField
          value={value}
          onChange={(v) => {
            setValue(v);
            onChange(v);
          }}
        />
      );
    };
    render(<SearchFieldWrapper onChange={onChange} />);
    const input = screen.getByRole('searchbox');
    await userEvent.type(input, 'hello');
    // onChange is called for each character input
    expect(onChange).toHaveBeenCalled();
    // Final input value should be 'hello'
    expect(input).toHaveValue('hello');
  });

  it('calls onChange with empty string when clear button clicked', async () => {
    const onChange = vi.fn();
    render(<SearchField value="test" onChange={onChange} clearable />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('disables input when disabled prop is true', () => {
    render(<SearchField value="test" onChange={vi.fn()} disabled />);
    expect(screen.getByRole('searchbox')).toBeDisabled();
  });

  it('applies custom className', () => {
    const { container } = render(
      <SearchField value="" onChange={vi.fn()} className="custom-search" />
    );
    expect(container.firstChild).toHaveClass('custom-search');
  });

  it('applies pr-10 class when clearable', () => {
    render(<SearchField value="test" onChange={vi.fn()} clearable />);
    expect(screen.getByRole('searchbox')).toHaveClass('pr-10');
  });

  it('does not apply pr-10 when not clearable', () => {
    render(<SearchField value="test" onChange={vi.fn()} clearable={false} />);
    expect(screen.getByRole('searchbox')).not.toHaveClass('pr-10');
  });
});

describe('FileInput', () => {
  const renderFileInput = (props: Partial<FileInputProps> = {}) => {
    const defaultProps: FileInputProps = {
      accept: '.json',
      triggerLabel: 'Import Save',
      onChange: vi.fn(),
      ...props,
    };
    return render(<FileInput {...defaultProps} />);
  };

  const getHiddenInput = (): HTMLInputElement => {
    const trigger = screen.getByRole('button', { name: 'Import Save' });
    const wrapper = trigger.closest('div');
    if (!wrapper) throw new Error('FileInput trigger missing wrapper div');
    const input = wrapper.querySelector('input[type="file"]');
    if (!input) throw new Error('FileInput missing hidden file input');
    return input as HTMLInputElement;
  };

  const makeFile = (name: string, content: string): File => {
    const file = new File([content], name, { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: () => Promise.resolve(content) });
    return file;
  };

  it('renders trigger button and hidden file input', () => {
    renderFileInput();
    expect(screen.getByRole('button', { name: 'Import Save' })).toBeInTheDocument();
    const input = getHiddenInput();
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('accept', '.json');
    // `hidden` already keeps the input out of the accessibility tree;
    // `aria-hidden` on a focusable element would be an ARIA violation.
    expect(input).toHaveAttribute('hidden');
    expect(input).not.toHaveAttribute('aria-hidden');
  });

  it('calls onChange with the selected file', () => {
    const onChange = vi.fn();
    renderFileInput({ onChange });
    const input = getHiddenInput();
    const file = makeFile('save.json', '{"v":1}');
    fireEvent.change(input, { target: { files: [file] } });
    expect(onChange).toHaveBeenCalledWith(file);
  });

  it('resets input value so re-selecting the same file fires onChange again', () => {
    const onChange = vi.fn();
    renderFileInput({ onChange });
    const input = getHiddenInput();
    const file = makeFile('save.json', '{"v":1}');
    fireEvent.change(input, { target: { files: [file] } });
    expect(onChange).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { files: [file] } });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('disabled trigger does not call onTriggerClick or onChange', async () => {
    const onTriggerClick = vi.fn();
    const onChange = vi.fn();
    renderFileInput({ disabled: true, onTriggerClick, onChange });
    await userEvent.click(screen.getByRole('button', { name: 'Import Save' }));
    expect(onTriggerClick).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('calls onTriggerClick when trigger is clicked and not disabled', async () => {
    const onTriggerClick = vi.fn();
    const onChange = vi.fn();
    renderFileInput({ onTriggerClick, onChange });
    await userEvent.click(screen.getByRole('button', { name: 'Import Save' }));
    expect(onTriggerClick).toHaveBeenCalledTimes(1);
  });
});

describe('TextArea', () => {
  it('is a read-only readout when no onChange is given', () => {
    render(<TextArea value="transcript" ariaLabel="Transcript" />);
    expect(screen.getByRole('textbox', { name: 'Transcript' })).toHaveAttribute('readonly');
  });

  it('is editable when onChange is given and reports each edit with the new text', async () => {
    const onChange = vi.fn();
    render(<TextArea value="ab" ariaLabel="Body" onChange={onChange} />);
    const area = screen.getByRole('textbox', { name: 'Body' });
    expect(area).not.toHaveAttribute('readonly');
    await userEvent.type(area, 'c');
    expect(onChange).toHaveBeenLastCalledWith('abc');
  });

  it('stays read-only when readOnly is set, even with onChange', async () => {
    const onChange = vi.fn();
    render(<TextArea value="ab" ariaLabel="Body" readOnly onChange={onChange} />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Body' }), 'c');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('passes extra native attributes through textareaProps', () => {
    render(
      <TextArea
        value="code"
        ariaLabel="Code"
        onChange={vi.fn()}
        textareaProps={{ spellCheck: false, autoCapitalize: 'none' }}
      />
    );
    const area = screen.getByRole('textbox', { name: 'Code' });
    expect(area).toHaveAttribute('spellcheck', 'false');
    expect(area).toHaveAttribute('autocapitalize', 'none');
  });
});
