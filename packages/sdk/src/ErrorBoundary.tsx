import { Component } from "react";
import type { ContextType, ErrorInfo, ReactNode } from "react";
import { DebugPilotInternalContext } from "./context.js";

export interface DebugPilotErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface DebugPilotErrorBoundaryState {
  hasError: boolean;
}

/** Captures React render errors as a BoundaryTrigger (PLAN.md §1.7). Must be rendered inside DebugPilotProvider. */
export class DebugPilotErrorBoundary extends Component<
  DebugPilotErrorBoundaryProps,
  DebugPilotErrorBoundaryState
> {
  static contextType = DebugPilotInternalContext;
  declare context: ContextType<typeof DebugPilotInternalContext>;

  state: DebugPilotErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): DebugPilotErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.context?.triggerBoundary(error.name, error.message, info.componentStack ?? undefined);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}
