import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application error caught by ErrorBoundary:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090909] text-[#FFFFFF] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg border border-[#303030] bg-[#171717] p-8 space-y-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#E32636]">
              GYM REVOLUTION
            </p>
            <h1 className="font-display text-2xl font-bold uppercase text-[#FFFFFF]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#B8B8B8]">
              An unexpected error interrupted this page. Reload to continue browsing.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="inline-flex items-center justify-center rounded-md border border-[#303030] bg-[#222222] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:border-[#DC2626] transition-colors cursor-pointer"
              >
                Go to Home Page
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center rounded-md bg-[#E32636] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors cursor-pointer"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
