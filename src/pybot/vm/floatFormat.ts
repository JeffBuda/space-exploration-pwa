/**
 * `str(float)` and `repr(float)` as CPython prints them: the shortest digits that read back as the same double, laid
 * out as fixed text while the decimal point sits in (-4, 16] and as `d.ddde+XX` outside it.
 */
export function formatFloat(value: number): string {
  if (Number.isNaN(value)) {
    return 'nan';
  }
  const sign = value < 0 || Object.is(value, -0) ? '-' : '';
  const magnitude = Math.abs(value);
  return sign + (Number.isFinite(magnitude) ? layout(decimalDigits(magnitude)) : 'inf');
}

/** The value as `0.DIGITS x 10^pointPosition`, with no leading or trailing zero in DIGITS (zero has no digits). */
interface Decimal {
  readonly digits: string;
  readonly pointPosition: number;
}

/**
 * Reads JavaScript's own shortest round-trip text for a non-negative finite number, which is `1234.5`, `1e-7` or
 * `1.5e+21`, so the digits are the same ones Python's `repr` chooses.
 */
function decimalDigits(magnitude: number): Decimal {
  const [mantissa = '0', exponent = '0'] = String(magnitude).split('e');
  const [whole = '0', fraction = ''] = mantissa.split('.');
  const allDigits = whole + fraction;
  const significant = allDigits.replace(/^0+/, '');
  const leadingZeros = allDigits.length - significant.length;
  return {
    digits: significant.replace(/0+$/, ''),
    pointPosition: whole.length - leadingZeros + Number(exponent),
  };
}

const ZEROS_BEFORE_EXPONENT = 4;
const EXPONENT_ABOVE = 16;

function layout(decimal: Decimal): string {
  if (decimal.digits === '') {
    return '0.0';
  }
  const useExponent =
    -decimal.pointPosition >= ZEROS_BEFORE_EXPONENT || decimal.pointPosition > EXPONENT_ABOVE;
  return useExponent ? exponentLayout(decimal) : fixedLayout(decimal);
}

function fixedLayout({ digits, pointPosition }: Decimal): string {
  if (pointPosition <= 0) {
    return `0.${'0'.repeat(-pointPosition)}${digits}`;
  }
  if (pointPosition >= digits.length) {
    return `${digits}${'0'.repeat(pointPosition - digits.length)}.0`;
  }
  return `${digits.slice(0, pointPosition)}.${digits.slice(pointPosition)}`;
}

function exponentLayout({ digits, pointPosition }: Decimal): string {
  const exponent = pointPosition - 1;
  const mantissa = digits.length === 1 ? digits : `${digits.slice(0, 1)}.${digits.slice(1)}`;
  const exponentText = String(Math.abs(exponent)).padStart(2, '0');
  return `${mantissa}e${exponent < 0 ? '-' : '+'}${exponentText}`;
}
