/**
 * Whole-line timing questions for the Ship Co-Pilot ("when will we arrive", "when will I go
 * bankrupt"). Each asks for a report StarBot already gives, so each reads as that report: the time
 * left on the hop, the time left on the contracts, the runway before bankruptcy. Only the direct
 * word order is listed; the same questions after a lead ("can you tell me when we arrive") read the
 * same way, because a lookup also tries the "when …" clause (`matchExactLine`).
 */
export const TIME_EXACT_REWRITES: readonly {
  readonly id: string;
  readonly rewrite: string;
  readonly inputs: readonly string[];
}[] = [
  {
    id: 'when_arrive',
    rewrite: 'where',
    inputs: [
      'when will we arrive',
      'when do we arrive',
      'when will we get there',
      'when do we get there',
      'when will we be there',
      'when are we there',
      'when is our arrival',
      'when is eta',
      'when does warp end',
      'when does warp finish',
      'when will warp end',
      'when will warp finish',
      'when is warp over',
      'when does hop end',
      'when does hop finish',
      'when will hop end',
      'when will hop finish',
      'when is hop over',
    ],
  },
  {
    id: 'when_contract_due',
    rewrite: 'my contracts',
    inputs: [
      'when is contract due',
      'when are contracts due',
      'when does contract expire',
      'when do contracts expire',
      'when does contract run out',
      'when do contracts run out',
      'when is contract deadline',
      'when are contract deadlines',
    ],
  },
];

/** The finances report shows the runway, so it also answers when the player would go bankrupt. */
export const BANKRUPTCY_QUESTIONS: readonly string[] = [
  'when will i go bankrupt',
  'when do i go bankrupt',
  'when will we go bankrupt',
  'when do we go bankrupt',
];
