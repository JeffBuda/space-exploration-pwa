/** A system the ship knows: revealed by exploration. Only known systems reach a script (fog of war, API.md section 3). */
export interface KnownSystem {
  readonly id: string;
  readonly hasSpaceport: boolean;
}

/**
 * A lane the ship knows, with the energy and seconds a jump along it costs. The caller applies the fog rule and the
 * travel costs; PyBot's core does not, so it never needs the engine's map code.
 */
export interface KnownLane {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly energyCost: number;
  readonly durationSeconds: number;
  /** True only when the player has already discovered pirates on this lane (fog-of-war safe). */
  readonly pirated?: boolean;
}

export interface KnownMap {
  readonly systems: readonly KnownSystem[];
  readonly lanes: readonly KnownLane[];
}
