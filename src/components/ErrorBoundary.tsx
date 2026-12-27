import React from 'react';
import { Icon } from './SharedUI';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error) {
    console.error('Dhun UI error:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#090710] text-dark-on-surface flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-3xl bg-dark-surface-container border border-dark-outline-variant/60 p-6 space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-dark-error-container/50 text-dark-error flex items-center justify-center">
              <Icon name="error" className="text-[26px]" />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Something interrupted Dhun
              </h2>
              <p className="text-body-md text-dark-on-surface-variant mt-1.5 break-words">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="w-full h-11 rounded-full bg-dark-primary text-dark-on-primary text-label-lg cursor-pointer"
            >
              Reload View
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
