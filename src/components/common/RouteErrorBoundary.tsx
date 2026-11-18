import { Component, type ErrorInfo, type ReactNode } from 'react'

interface RouteErrorBoundaryState {
  error: Error | null
}

export class RouteErrorBoundary extends Component<
  { children: ReactNode },
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[RouteErrorBoundary] Failed to render route:', error, errorInfo)
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="m-6 rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <p className="font-semibold">This module could not be loaded.</p>
          <p className="mt-1">Refresh the page to retry. If the problem continues, close unused application tabs and try again.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded bg-red-800 px-3 py-2 font-medium text-white hover:bg-red-900"
          >
            Refresh page
          </button>
        </div>
      )
    }

    return this.props.children
  }
}
