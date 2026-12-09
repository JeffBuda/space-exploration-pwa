import { useMemo, useState } from 'react';
import { ElementalSlider } from '@/components/elements/ElementalSlider';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Input } from '@/components/ui/input';
import type { MinigameVerdict } from '@/engine/minigames/minigame.types';
import { MINIGAME_DEFS } from '@/minigames';
import { lookup } from '@/lib/records';
import { parseMinigameLogExport, type ExportedAttempt } from '@/lib/minigameLogExport';

interface ReplayAtStepProps {
  readonly attempt: ExportedAttempt;
  readonly kind: string;
}

function ReplayAtStep({ attempt, kind }: ReplayAtStepProps) {
  const [step, setStep] = useState(attempt.steps);
  const binding = lookup(MINIGAME_DEFS, kind);
  const at: MinigameVerdict | undefined = binding?.replayTo(
    attempt.key,
    attempt.log,
    attempt,
    step
  );
  return (
    <div className="flex flex-col gap-2">
      <ElementalSlider
        label="Replay step"
        unit="steps"
        stepButtons
        value={step}
        min={0}
        max={attempt.steps}
        step={1}
        onChange={setStep}
      />
      <p className="font-mono text-sm" data-testid="replay-state">
        Step {step} of {attempt.steps}: {at?.finalMode ?? 'unknown game'}
      </p>
      <StatusBadge tone={attempt.verdict.won ? 'success' : 'danger'}>
        Recorded: {attempt.verdict.won ? 'won' : 'lost'} ({attempt.verdict.finalMode})
      </StatusBadge>
    </div>
  );
}

/** Paste an export and scrub through its first attempt with `replayTo`, as a tester's bug becomes a replay. */
export function ReplayExport({ initialJson = '' }: { readonly initialJson?: string }) {
  const [json, setJson] = useState(initialJson);
  const file = useMemo(() => parseMinigameLogExport(json), [json]);
  const attempt = file?.attempts[0];
  const current = file ? lookup(MINIGAME_DEFS, file.game.id)?.simRevision : undefined;
  return (
    <div className="flex flex-col gap-3 p-3">
      <Input
        aria-label="Paste an exported minigame log"
        placeholder="Paste the exported JSON"
        value={json}
        onChange={(event) => {
          setJson(event.target.value);
        }}
      />
      {file === null && json !== '' ? (
        <StatusBadge tone="danger">Not a v1 export</StatusBadge>
      ) : null}
      {file && current !== undefined && current !== file.game.simRevision ? (
        <StatusBadge tone="caution">Needs re-record: another sim revision</StatusBadge>
      ) : null}
      {file ? (
        <p className="text-sm">
          {file.game.name}, {file.attempts.length} attempt(s)
        </p>
      ) : null}
      {file && attempt ? (
        <ReplayAtStep
          key={`${attempt.key}|${String(json.length)}`}
          attempt={attempt}
          kind={file.game.id}
        />
      ) : null}
    </div>
  );
}
