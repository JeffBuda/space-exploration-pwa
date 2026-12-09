/** What the loss screen teaches: the lane is remembered as pirated, and one next step. */
export interface LossTeaching {
  /** "Sol → Kolmogorov is now marked ☠ on your chart", or null when no lane is in flight. */
  readonly laneLine: string | null;
  readonly nextStep: { readonly title: string; readonly detail: string };
}
