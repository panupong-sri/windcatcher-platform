"use client";

import { Component, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

type Props = { children: ReactNode };
type State = { error: Error | null };

/** WebGL/three.js errors thrown after mount (e.g. a failed texture fetch)
 * otherwise leave the Canvas silently blank with no visible error — this
 * catches that and shows a message instead, with a way to retry. */
export class ThreeErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("3D scene crashed:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-paper-50 p-6 text-center">
          <TriangleAlert className="h-6 w-6 text-negative" />
          <p className="max-w-sm text-sm text-ink-600">
            The 3D scene hit an error and stopped rendering.
            <br />
            <span className="font-mono text-xs text-ink-500">{this.state.error.message}</span>
          </p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="border border-wind-500 bg-wind-50 px-3 py-1.5 font-mono text-xs text-wind-700 uppercase"
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
