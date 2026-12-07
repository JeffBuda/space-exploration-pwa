import * as React from 'react';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { ActionButton } from './ActionButton';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';

export interface MenuItem {
  label: string;
  onSelect?: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface DropdownAndMenuProps {
  value?: string;
  onSelect?: (value: string) => void;
  placeholder?: string;
  options?: SelectOption[];
  menuItems?: MenuItem[];
  revealItems?: MenuItem[];
  disabled?: boolean;
  className?: string;
}

const DEFAULT_MENU: MenuItem[] = [
  { label: 'Option A' },
  { label: 'Option B' },
  { label: 'Destructive Action', destructive: true },
  { label: 'Cancel' },
];

const DEFAULT_OPTIONS: SelectOption[] = [
  { value: 'a', label: 'Option A' },
  { value: 'b', label: 'Option B' },
  { value: 'c', label: 'Option C' },
];

function SelectControl({
  selected,
  options,
  placeholder,
  disabled,
  onValueChange,
}: {
  selected: string;
  options: SelectOption[];
  placeholder: string;
  disabled: boolean;
  onValueChange: (value: string) => void;
}) {
  return (
    <Select value={selected} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger aria-label={placeholder}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function OverflowMenu({ items }: { items: MenuItem[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <ActionButton variant="outline" size="icon" aria-label="Open actions">
          <ChevronDown className="h-4 w-4" />
        </ActionButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56 rounded-md border bg-card shadow-lg">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        {items.map((item) => (
          <DropdownMenuItem
            key={item.label}
            className={cn(
              'px-3 py-1.5 text-sm',
              item.destructive ? 'text-destructive' : 'hover:bg-muted/30'
            )}
            onSelect={item.onSelect}
            disabled={item.disabled}
          >
            {item.label}
          </DropdownMenuItem>
        ))}
        {items.some((i) => i.destructive) ? <DropdownMenuSeparator /> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * DropdownAndMenu — elemental dropdown select + overflow menu.
 * Combines shadcn/ui Select with @radix-ui/react-dropdown-menu. Pass
 * `revealItems` to append extra menu items (multi-tap reveal equivalent
 * expressed as a declarative prop; pass `menuItems={[]}` for a select with no overflow
 * menu). No native dialogs.
 */
function DropdownAndMenu({
  value,
  onSelect,
  placeholder = 'Select',
  options = DEFAULT_OPTIONS,
  menuItems = DEFAULT_MENU,
  revealItems,
  disabled = false,
  className,
}: DropdownAndMenuProps) {
  const [selected, setSelected] = React.useState(value ?? '');

  const handleValueChange = (next: string) => {
    setSelected(next);
    onSelect?.(next);
  };

  const items = revealItems ? [...menuItems, ...revealItems] : menuItems;

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <SelectControl
        selected={selected}
        options={options}
        placeholder={placeholder}
        disabled={disabled}
        onValueChange={handleValueChange}
      />
      {items.length > 0 ? <OverflowMenu items={items} /> : null}
      {revealItems ? (
        <p className="text-[10px] font-medium text-warning">Hidden options revealed</p>
      ) : null}
    </div>
  );
}

export { DropdownAndMenu };
