/** The contract the player picked to see on the map; UI-only, never saved. */
export interface ContractFocus {
  /** System the shortest path is drawn to, or null when no contract is picked. */
  readonly destinationId: string | null;
  /** Picks the contract going to `destinationId`, or drops the pick if it is already chosen. */
  readonly onToggle: (destinationId: string) => void;
}

/** The stars and lanes of the shortest known path the map highlights, ship first. */
export interface MapFocusPath {
  readonly nodeIds: readonly string[];
  readonly edgeIds: readonly string[];
}
