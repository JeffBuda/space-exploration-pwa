import { Delete } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';
import { PASSWORD_HAXR } from '../constants';
import { isRuledOut } from '../sim';
import {
  KEYPAD_ROWS,
  UTILITY_KEYS,
  isUtilityKey,
  type KeypadRow,
  type UtilityKey,
} from './haxrKeypadLayout';

export interface HaxrKeypadProps {
  /** The ruled-out letters of the active slot, one bit each. */
  readonly tried: number;
  readonly disabled: boolean;
  readonly onGuess: (letter: number) => void;
}

interface HaxrKeyRowProps extends HaxrKeypadProps {
  readonly row: KeypadRow;
}

interface HaxrLetterKeyProps {
  readonly char: string;
  readonly ruledOut: boolean;
  readonly className: string;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

const KEY_BASE = 'w-full px-0 font-mono font-bold';

function HaxrLetterKey({ char, ruledOut, className, disabled, onPress }: HaxrLetterKeyProps) {
  return (
    <ActionButton
      variant={ruledOut ? 'ghost' : 'secondary'}
      disabled={disabled || ruledOut}
      aria-label={ruledOut ? `${char}, ruled out` : `Guess ${char}`}
      className={cn(KEY_BASE, 'text-sm', className)}
      onClick={onPress}
    >
      <span className={ruledOut ? 'line-through' : undefined}>{char}</span>
    </ActionButton>
  );
}

function HaxrUtilityKey({
  name,
  className,
}: {
  readonly name: UtilityKey;
  readonly className: string;
}) {
  return (
    <ActionButton
      variant="secondary"
      disabled
      aria-label={UTILITY_KEYS[name]}
      className={cn(KEY_BASE, 'text-xs', className)}
    >
      {name === 'BACKSPACE' ? <Delete aria-hidden="true" /> : name}
    </ActionButton>
  );
}

/** Where a key sits on its row's 20-step grid: letters span two steps, ENTER and BACKSPACE span three. */
function cellClass(row: KeypadRow, index: number, char: string): string {
  const span = isUtilityKey(char) ? 'col-span-3' : 'col-span-2';
  const start = index === 0 && row.indent === 1 ? 'col-start-2' : undefined;
  return cn(span, start);
}

function HaxrKeyRow({ row, tried, disabled, onGuess }: HaxrKeyRowProps) {
  return (
    <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1.5">
      {row.keys.map((char, index) => {
        const className = cellClass(row, index, char);
        if (isUtilityKey(char)) {
          return <HaxrUtilityKey key={char} name={char} className={className} />;
        }
        const letter = PASSWORD_HAXR.ALPHABET.indexOf(char);
        return (
          <HaxrLetterKey
            key={char}
            char={char}
            ruledOut={isRuledOut(tried, letter)}
            className={className}
            disabled={disabled}
            onPress={() => {
              onGuess(letter);
            }}
          />
        );
      })}
    </div>
  );
}

/** The cipher's QWERTY keyboard: letters guess, ENTER and BACKSPACE are drawn but inert. */
export function HaxrKeypad({ tried, disabled, onGuess }: HaxrKeypadProps) {
  return (
    <div role="group" aria-label="Letter keypad" className="flex w-full flex-col gap-1.5">
      {KEYPAD_ROWS.map((row) => (
        <HaxrKeyRow
          key={row.keys.join('')}
          row={row}
          tried={tried}
          disabled={disabled}
          onGuess={onGuess}
        />
      ))}
    </div>
  );
}
