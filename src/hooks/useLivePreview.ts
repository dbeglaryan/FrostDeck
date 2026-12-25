// ---------------------------------------------------------------------------
// FrostDeck — useLivePreview
// ---------------------------------------------------------------------------
// Reusable debounced async resolver. Pairs with <ResolutionPreview/> for the
// "paste a URL, see it parsed" UX used by GitHub/Notion/S3/GDrive fields.
//
// Contract:
//   - status === 'idle'      → input is empty/whitespace
//   - status === 'resolving' → debounce window + resolver is running
//   - status === 'resolved'  → resolver returned a non-null value
//   - status === 'error'     → resolver threw OR returned null after running
//
// Pending resolutions are cancelled when the input changes; late results from
// superseded calls never reach state.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react'

export type PreviewStatus = 'idle' | 'resolving' | 'resolved' | 'error'

export interface PreviewState<T> {
  status: PreviewStatus
  result: T | null
  error: string | null
}

export interface UseLivePreviewOptions {
  /** Debounce window before the resolver runs. Default: 400ms. */
  debounceMs?: number
}

export function useLivePreview<T>(
  input: string,
  resolve: (raw: string) => Promise<T | null> | T | null,
  options: UseLivePreviewOptions = {},
): PreviewState<T> {
  const { debounceMs = 400 } = options

  const [state, setState] = useState<PreviewState<T>>({
    status: 'idle',
    result: null,
    error: null,
  })

  // Every time the input changes we bump this token; async continuations from
  // prior runs check it before mutating state so stale results stay silent.
  const runTokenRef = useRef(0)
  // Keep the latest resolver in a ref so we can rebind the effect only when
  // the input changes. If the caller passes a stable resolver (typical), this
  // avoids cancel-restart storms when a parent re-renders.
  const resolveRef = useRef(resolve)
  resolveRef.current = resolve

  useEffect(() => {
    const trimmed = typeof input === 'string' ? input.trim() : ''
    if (!trimmed) {
      runTokenRef.current += 1
      setState({ status: 'idle', result: null, error: null })
      return
    }

    const token = ++runTokenRef.current
    setState((prev) =>
      prev.status === 'resolving' ? prev : { status: 'resolving', result: null, error: null },
    )

    const timer = setTimeout(() => {
      let maybe: Promise<T | null> | T | null
      try {
        maybe = resolveRef.current(trimmed)
      } catch (err) {
        if (runTokenRef.current === token) {
          setState({ status: 'error', result: null, error: errMessage(err) })
        }
        return
      }

      Promise.resolve(maybe)
        .then((value) => {
          if (runTokenRef.current !== token) return
          if (value == null) {
            setState({ status: 'error', result: null, error: 'No match.' })
          } else {
            setState({ status: 'resolved', result: value, error: null })
          }
        })
        .catch((err) => {
          if (runTokenRef.current !== token) return
          setState({ status: 'error', result: null, error: errMessage(err) })
        })
    }, debounceMs)

    return () => {
      clearTimeout(timer)
      // Bump the token so an already-in-flight resolve() can't settle state.
      runTokenRef.current += 1
    }
  }, [input, debounceMs])

  return state
}

function errMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  return 'Resolution failed.'
}
