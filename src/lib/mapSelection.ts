/**
 * What the player has picked on the Star Map. UI state only: nothing here is saved or changes the
 * game until the selection sheet's button is pressed.
 */
export type MapSelection =
  /** A star, or its Spaceport (a port tap selects its system). */
  | { readonly kind: 'system'; readonly systemId: string }
  /** A body of the ship's own system at a hub; a body anywhere else selects its system. */
  | { readonly kind: 'body'; readonly systemId: string; readonly bodyId: string };

/** A stable id: a new target remounts the sheet, which resets it to its peek. */
export function selectionKey(selection: MapSelection): string {
  return selection.kind === 'body'
    ? `body:${selection.systemId}:${selection.bodyId}`
    : `system:${selection.systemId}`;
}

/** The star a selection belongs to, so the map can ring it. */
export function selectionSystemId(selection: MapSelection | null): string | null {
  return selection ? selection.systemId : null;
}

/** The picked body of `systemId`, or null when the selection is a star or lies elsewhere. */
export function selectedBodyIdIn(selection: MapSelection | null, systemId: string): string | null {
  return selection?.kind === 'body' && selection.systemId === systemId ? selection.bodyId : null;
}
