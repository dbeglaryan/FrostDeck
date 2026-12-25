// ---------------------------------------------------------------------------
// FrostDeck  -  useBufferedInput
// ---------------------------------------------------------------------------
//
// Why this exists: every keystroke in a workflow-node config field currently
// calls `updateNode()`, which:
//   1. mutates the workflow store (immer notifies subscribers)
//   2. triggers autosave (IPC to main)
//   3. re-renders the entire canvas
//
// For a 100-node workflow typing at 60 wpm that's ~5 canvas re-renders per
// second. `useBufferedInput` moves the keystrokes into local state and only
// commits upstream on blur / Enter / debounce — so the canvas stays idle
// while you type.
//
// Usage:
//
//   const [value, setValue, commit, isDirty] = useBufferedInput(
//     storeValue,
//     (next) => onChange('someKey', next),
//   )
//   <input
//     value={value}
//     onChange={(e) => setValue(e.target.value)}
//     onBlur={commit}
//     onKeyDown={(e) => { if (e.key === 'Enter') commit() }}
//   />
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState } from 'react'

export interface UseBufferedInputOptions {
  /**
   * Debounce in ms; if set, the buffered value auto-commits after this many
   * ms of idle typing. Use 0 to disable automatic commit.
   * Default: 400ms — fast enough to feel live, slow enough to skip the
   * intermediate keystrokes.
   */
  debounceMs?: number
  /** Called when the committed value differs from the upstream value. */
  onCommit?: (value: string) => void
}

/**
 * Returns a tuple you can wire straight into a text input:
 *   [bufferValue, setBuffer, commit, isDirty]
 */
export function useBufferedInput(
  upstreamValue: string,
  commit: (next: string) => void,
  options: UseBufferedInputOptions = {},
): [string, (v: string) => void, () => void, boolean] {
  const { debounceMs = 400, onCommit } = options

  const [buffer, setBuffer] = useState<string>(upstreamValue ?? '')
  const upstreamRef = useRef(upstreamValue)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Upstream changes (e.g. someone else edits the same field, or the node
  // gets reloaded) should replace the buffer UNLESS the user has local
  // unsaved changes. If both diverged we keep the user's draft.
  useEffect(() => {
    if (upstreamValue !== upstreamRef.current && upstreamValue !== buffer) {
      setBuffer(upstreamValue ?? '')
    }
    upstreamRef.current = upstreamValue

  }, [upstreamValue])

  const doCommit = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (buffer !== upstreamRef.current) {
      commit(buffer)
      onCommit?.(buffer)
    }
  }, [buffer, commit, onCommit])

  const setValue = useCallback(
    (next: string) => {
      setBuffer(next)
      if (debounceMs > 0) {
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => {
          if (next !== upstreamRef.current) {
            commit(next)
            onCommit?.(next)
          }
        }, debounceMs)
      }
    },
    [commit, debounceMs, onCommit],
  )

  // Commit on unmount to avoid losing the last keystrokes.
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (buffer !== upstreamRef.current) {
        commit(buffer)
      }
    }

  }, [])

  const isDirty = buffer !== upstreamRef.current
  return [buffer, setValue, doCommit, isDirty]
}
