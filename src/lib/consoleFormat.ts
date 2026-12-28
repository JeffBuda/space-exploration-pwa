/** `%s %d %i %f %o %O %j %c` take the next argument; `%%` is a percent sign. */
const SPECIFIER = /%([sdifoOjc%])/g;

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  return typeof value === 'string' ? Number(value) : Number.NaN;
}

/** What one specifier prints for its argument; objects are never coerced, so a hostile `valueOf` cannot throw. */
function substitute(specifier: string, value: unknown, render: (value: unknown) => string): string {
  switch (specifier) {
    case 's':
      return typeof value === 'string' ? value : render(value);
    case 'd':
    case 'f':
      return String(toNumber(value));
    case 'i':
      return String(Math.trunc(toNumber(value)));
    case 'c':
      return '';
    default:
      return render(value);
  }
}

/**
 * Applies the console's printf-style substitutions the way a browser console does, so
 * `console.error('Key %s is missing', 'id')` is recorded as one sentence instead of a template
 * followed by loose values. A call whose first argument has no values to fill in is returned
 * unchanged, and a specifier with no argument left stays as written.
 */
export function applyFormatSpecifiers(
  args: readonly unknown[],
  render: (value: unknown) => string
): readonly unknown[] {
  const [template, ...values] = args;
  if (typeof template !== 'string' || values.length === 0) return args;
  let used = 0;
  const text = template.replace(SPECIFIER, (whole: string, specifier: string) => {
    if (specifier === '%') return '%';
    if (used >= values.length) return whole;
    const value = values[used];
    used += 1;
    return substitute(specifier, value, render);
  });
  return [text, ...values.slice(used)];
}
