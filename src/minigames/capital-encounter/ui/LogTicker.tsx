/** The last turn in one line, in a live region so a screen reader hears it; a long line is clipped to the row. */
export function LogTicker({ text }: { readonly text: string }) {
  return (
    <p
      aria-live="polite"
      title={text}
      className="h-5 truncate text-center text-label leading-5 text-muted-foreground tabular-nums"
    >
      {text}
    </p>
  );
}
