/**
 * What the player has tapped on the Star Map and not yet acted on. A system is any star, or its
 * Spaceport; a body is only ever one of the ship's own system at a hub, because a body elsewhere
 * is read through its system. UI state: it never reaches the game state or a save.
 */
export type MapSelection =
  | { readonly kind: 'system'; readonly systemId: string }
  | { readonly kind: 'body'; readonly systemId: string; readonly bodyId: string };

/** The selection plus the two ways to change it, passed down to whatever draws the map. */
export interface MapSelectionControl {
  readonly selection: MapSelection | null;
  readonly select: (selection: MapSelection) => void;
  readonly clear: () => void;
}

/** The system a selection sits in; the map ring and the telemetry follow this star. */
export function selectedSystemId(selection: MapSelection | null): string | null {
  return selection?.systemId ?? null;
}

/** The body a selection names, when it names one: the map dims the rest of its system. */
export function selectedBodyId(selection: MapSelection | null): string | null {
  return selection?.kind === 'body' ? selection.bodyId : null;
}

/** A stable identity for the selection, so a new target remounts the sheet at its peek detent. */
export function selectionKey(selection: MapSelection): string {
  return selection.kind === 'body'
    ? `body:${selection.systemId}:${selection.bodyId}`
    : `system:${selection.systemId}`;
}

export function systemSelection(systemId: string): MapSelection {
  return { kind: 'system', systemId };
}

export function bodySelection(systemId: string, bodyId: string): MapSelection {
  return { kind: 'body', systemId, bodyId };
}
