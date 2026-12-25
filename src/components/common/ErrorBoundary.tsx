// ---------------------------------------------------------------------------
// FrostDeck  -  Error Boundary
// ---------------------------------------------------------------------------

import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Copy, RotateCw } from 'lucide-react'
import { GlassPanel } from '@/components/ui/GlassPanel'

interface Props {
  children: ReactNode
  /** When set, renders a compact inline error instead of the full-screen crash page */
  fallbackLabel?: string
}

interface State {
  hasError: boolean
  error: Error | null
  copied: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null, copied: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  handleReload = () => {
    window.location.reload()
  }

  handleCopy = async () => {
    const { error } = this.state
    if (!error) return
    const text = `${error.message}\n\n${error.stack ?? ''}`
    try {
      await navigator.clipboard.writeText(text)
      this.setState({ copied: true })
      setTimeout(() => this.setState({ copied: false }), 2000)
    } catch {
      // Clipboard API may not be available in all contexts
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const { error, copied } = this.state

    // Compact inline error for granular boundaries
    if (this.props.fallbackLabel) {
      return (
        <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
          <AlertTriangle className="h-6 w-6 text-danger" />
          <p className="text-note text-text-3">
            {this.props.fallbackLabel} crashed. {error?.message}
          </p>
          <button
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 rounded-control border border-edge px-3 py-1.5 text-small text-text-2 hover:bg-hover"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )
    }

    return (
      <div className="flex h-screen items-center justify-center bg-clear p-8">
        <div className="flex max-w-lg flex-col items-center gap-6 text-center">
          {/* Icon */}
          <AlertTriangle className="fr-icon mb-3 text-danger" />

          {/* Heading */}
          <h1 className="text-hero font-semibold text-text">
            Something went wrong
          </h1>
          <p className="text-note text-text-3">
            An unexpected error occurred. You can try reloading the app or copy the error details for a bug report.
          </p>

          {/* Error details */}
          <GlassPanel variant="default" className="w-full p-4 text-left">
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-small text-text-2">
              {error?.message}
              {error?.stack && (
                <>
                  {'\n\n'}
                  {error.stack}
                </>
              )}
            </pre>
          </GlassPanel>

          {/* Actions */}
          <div className="flex items-center gap-3">
            <button
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2 text-note font-medium text-on-accent transition-colors hover:bg-accent-hover"
            >
              <RotateCw className="h-4 w-4" />
              Reload app
            </button>
            <button
              onClick={this.handleCopy}
              className="inline-flex items-center gap-2 rounded-control border border-edge bg-frost px-4 py-2 text-note font-medium text-text-2 transition-colors hover:bg-hover"
            >
              <Copy className="h-4 w-4" />
              {copied ? 'Copied!' : 'Copy error'}
            </button>
          </div>
        </div>
      </div>
    )
  }
}
