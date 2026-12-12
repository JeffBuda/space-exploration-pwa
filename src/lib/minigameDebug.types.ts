import type { MinigameKind } from '@/engine/minigames/minigame.types';

/** One tunable parameter of a game, as the Debug tab shows it. */
export interface MinigameDebugParam {
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly default: number;
  /** What the run uses now: the override, or the default. */
  readonly value: number;
  /** One sentence: what a higher value does to the player. */
  readonly effect: string;
}

/** One game's tuning section in the Debug tab. */
export interface MinigameDebugGame {
  readonly kind: MinigameKind;
  readonly title: string;
  /** Any parameter differs from its default, so the next run is labelled tuned. */
  readonly tuned: boolean;
  readonly params: readonly MinigameDebugParam[];
}

/** What the Debug tab's Minigames section needs: the games, and the two writes. */
export interface MinigameDebugProps {
  readonly games: readonly MinigameDebugGame[];
  readonly onSetParam: (kind: MinigameKind, paramId: string, value: number) => void;
  /** Starts a practice run of the game now: it burns no attempt and applies no outcome. */
  readonly onStart: (kind: MinigameKind) => void;
  /** Clears one parameter's override, or all of the game's when `paramId` is absent. */
  readonly onReset: (kind: MinigameKind, paramId?: string) => void;
  /** Builds the export file of a game's recent attempts; the panel builds it before the tap. */
  readonly prepareExport: (kind: MinigameKind) => Promise<File>;
}
