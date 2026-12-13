import type { MinigameInstructionsDescriptor } from './hostTypes';

/** The shared Instructions middle section: title, stakes, body and controls for any game. */
export function MinigameInstructions({
  descriptor,
}: {
  readonly descriptor: MinigameInstructionsDescriptor;
}) {
  return (
    <section
      aria-label={descriptor.title}
      data-testid="minigame-instructions"
      className="flex flex-col gap-3 p-4"
    >
      <h2 className="text-title font-bold text-foreground">{descriptor.title}</h2>
      {descriptor.stakes ? (
        <p className="text-sm font-medium text-warning">{descriptor.stakes}</p>
      ) : null}
      {descriptor.body.map((line, index) => (
        <p
          key={line}
          className="max-w-xs text-sm text-foreground"
          {...(index === 0 ? { 'data-ux-critical': true } : {})}
        >
          {line}
        </p>
      ))}
      {descriptor.controls ? (
        <p className="text-xs text-muted-foreground">{descriptor.controls}</p>
      ) : null}
    </section>
  );
}
