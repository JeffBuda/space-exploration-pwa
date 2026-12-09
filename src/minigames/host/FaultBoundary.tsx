import { Component, type ReactNode } from 'react';

export interface FaultBoundaryProps {
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}

interface FaultBoundaryState {
  readonly failed: boolean;
}

/** Keeps a crash in a game's screen on that screen, so the shell, the HUD and the assist stay usable. */
export class FaultBoundary extends Component<FaultBoundaryProps, FaultBoundaryState> {
  override state: FaultBoundaryState = { failed: false };

  static getDerivedStateFromError(): FaultBoundaryState {
    return { failed: true };
  }

  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
