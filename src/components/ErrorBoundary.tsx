import React from 'react';
import { createLogger } from '../services/logger';

const log = createLogger('ErrorBoundary');

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    log.error(
      `Unhandled React render error (componentStack=${info.componentStack ?? 'unknown'})`,
      error,
    );
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-8 text-white">
          <div className="max-w-md w-full rounded-2xl border border-red-500/25 bg-neutral-900 p-6 text-center space-y-2">
            <h2 className="text-lg font-bold text-red-400">
              Erreur critique de l&apos;interface
            </h2>
            <p className="text-sm text-white/75 break-words">
              {this.state.error.message}
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
