import { ActionButton } from '@/components/elements/ActionButton';
import { PASSWORD_HAXR } from '../constants';
import { isRuledOut } from '../sim';

const LETTERS: readonly string[] = Array.from(PASSWORD_HAXR.ALPHABET);

export interface HaxrKeypadProps {
  /** The ruled-out letters of the active slot, one bit each. */
  readonly tried: number;
  readonly disabled: boolean;
  readonly onGuess: (letter: number) => void;
}

interface HaxrKeyProps {
  readonly char: string;
  readonly ruledOut: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

function HaxrKey({ char, ruledOut, disabled, onPress }: HaxrKeyProps) {
  return (
    <ActionButton
      variant={ruledOut ? 'ghost' : 'secondary'}
      disabled={disabled || ruledOut}
      aria-label={ruledOut ? `${char}, ruled out` : `Guess ${char}`}
      className="w-full min-w-[44px] px-0 font-mono text-sm font-bold"
      onClick={onPress}
    >
      <span className={ruledOut ? 'line-through' : undefined}>{char}</span>
    </ActionButton>
  );
}

/** A to Z in seven columns, so every key is at least 44 px wide on a 390 px phone. */
export function HaxrKeypad({ tried, disabled, onGuess }: HaxrKeypadProps) {
  return (
    <div role="group" aria-label="Letter keypad" className="grid w-full grid-cols-7 gap-1.5">
      {LETTERS.map((char, letter) => (
        <HaxrKey
          key={char}
          char={char}
          ruledOut={isRuledOut(tried, letter)}
          disabled={disabled}
          onPress={() => {
            onGuess(letter);
          }}
        />
      ))}
    </div>
  );
}
