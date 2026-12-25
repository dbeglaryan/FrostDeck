// ---------------------------------------------------------------------------
// FrostDeck — KeyCapture
// ---------------------------------------------------------------------------
// A "Press keys…" button that puts the field into listening mode and captures
// the next non-modifier keypress (with all held modifiers) into a normalized
// combo string like "Ctrl+Shift+F1". Clicking the button again, pressing
// Escape, or losing focus all cancel the capture without committing.
//
// The normalization is delegated to picker-utils.normalizeKeyCombo so the
// logic stays unit-testable in a Node-only Vitest environment.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useState, type JSX } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { isModifierKey, normalizeKeyCombo } from './picker-utils'

interface Props {
  value: string
  onChange: (combo: string) => void
}

export function KeyCapture(props: Props): JSX.Element {
  const { value, onChange } = props
  const [listening, setListening] = useState(false)

  const stop = useCallback(() => setListening(false), [])

  useEffect(() => {
    if (!listening) return

    const handleKey = (evt: KeyboardEvent): void => {
      // Always swallow — we're in capture mode.
      evt.preventDefault()
      evt.stopPropagation()

      if (evt.key === 'Escape') {
        setListening(false)
        return
      }
      if (isModifierKey(evt.key)) {
        // Wait for the actual trigger key.
        return
      }
      const combo = normalizeKeyCombo({
        key: evt.key,
        code: evt.code,
        ctrlKey: evt.ctrlKey,
        shiftKey: evt.shiftKey,
        altKey: evt.altKey,
        metaKey: evt.metaKey,
      })
      if (combo) {
        onChange(combo)
        setListening(false)
      }
    }

    window.addEventListener('keydown', handleKey, { capture: true })
    return () => window.removeEventListener('keydown', handleKey, { capture: true })
  }, [listening, onChange])

  return (
    <div className="flex items-center gap-2">
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. Ctrl+Shift+P"
        aria-label="Key combination"
        disabled={listening}
      />
      <Button
        type="button"
        variant={listening ? 'danger' : 'secondary'}
        size="sm"
        onClick={() => (listening ? stop() : setListening(true))}
      >
        {listening ? 'Listening… (Esc to cancel)' : 'Press keys…'}
      </Button>
    </div>
  )
}
