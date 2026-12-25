// ---------------------------------------------------------------------------
// FrostDeck — ResolutionPreview
// ---------------------------------------------------------------------------
// Visual partner for useLivePreview. Renders one of four states (idle →
// nothing; resolving → skeleton pulse; resolved → green check + formatted
// result; error → red warning + message). Design tokens use the existing
// `hsl(var(--color-*))` CSS variables.
// ---------------------------------------------------------------------------

import type { ReactNode } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import type { PreviewStatus } from '@/hooks/useLivePreview'

export interface ResolutionPreviewProps<T> {
  status: PreviewStatus
  result?: T | null
  error?: string | null
  /** Custom renderer for the resolved value. Defaults to `JSON.stringify`. */
  formatResult?: (result: T) => ReactNode
}

export function ResolutionPreview<T>(
  props: ResolutionPreviewProps<T>,
): React.ReactElement | null {
  const { status, result, error, formatResult } = props

  if (status === 'idle') return null

  if (status === 'resolving') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-small text-text-3"
      >
        <span
          className="inline-block h-2 w-16 rounded-full bg-hover"
          aria-hidden="true"
        />
        <span>Resolving…</span>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div
        role="alert"
        className="flex items-center gap-1.5 text-small text-danger"
      >
        <AlertTriangle className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
        <span>{error ?? 'Could not resolve.'}</span>
      </div>
    )
  }

  // resolved
  const body: ReactNode = result == null
    ? null
    : formatResult
      ? formatResult(result)
      : typeof result === 'string'
        ? result
        : JSON.stringify(result)

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-1.5 text-small text-text-3"
    >
      <Check
        className="h-3 w-3 flex-shrink-0 text-ok"
        aria-hidden="true"
      />
      <span className="font-mono truncate">{body}</span>
    </div>
  )
}
