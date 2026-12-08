export interface SaveSchedulerOptions<T> {
  readonly save: (value: T) => void;
  readonly intervalMs: number;
  readonly now?: () => number;
}

export interface SaveScheduler<T> {
  /** Save `value` now when `urgent` or when the interval has passed; otherwise save it at the interval's end. */
  schedule: (value: T, urgent: boolean) => void;
  /** Drop the pending save. */
  cancel: () => void;
}

export function createSaveScheduler<T>({
  save,
  intervalMs,
  now = () => Date.now(),
}: SaveSchedulerOptions<T>): SaveScheduler<T> {
  let pending: { readonly value: T } | null = null;
  let lastSavedAt = Number.NEGATIVE_INFINITY;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
  };

  const writePending = (): void => {
    const toSave = pending;
    cancel();
    if (toSave === null) return;
    lastSavedAt = now();
    save(toSave.value);
  };

  const schedule = (value: T, urgent: boolean): void => {
    pending = { value };
    const waitMs = lastSavedAt + intervalMs - now();
    if (urgent || waitMs <= 0) {
      writePending();
      return;
    }
    timer ??= setTimeout(writePending, waitMs);
  };

  return { schedule, cancel };
}
