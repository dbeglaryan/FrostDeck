// ---------------------------------------------------------------------------
// FrostDeck — ColorInput
// ---------------------------------------------------------------------------
// Hybrid color chooser: a native `<input type="color">` swatch, a hex text
// field that accepts both `#abc` and `#aabbcc` (always committed as 6-char
// lowercase), and a row of preset swatches. Invalid hex input shows the
// previous value until a valid entry is typed — this keeps onChange callers
// from seeing garbage strings.
// ---------------------------------------------------------------------------

import { useEffect, useState, type JSX } from 'react'
import { isValidHex, normalizeHex, PRESET_COLORS } from './picker-utils'

interface Props {
  value: string
  onChange: (hex: string) => void
  presets?: string[]
}

export function ColorInput(props: Props): JSX.Element {
  const { value, onChange, presets = PRESET_COLORS } = props
  const normalized = normalizeHex(value) ?? '#000000'
  const [text, setText] = useState(normalized)

  // Keep the raw text in sync when value changes externally.
  useEffect(() => {
    setText(normalizeHex(value) ?? value ?? '')
  }, [value])

  const handleTextChange = (raw: string): void => {
    setText(raw)
    const next = normalizeHex(raw)
    if (next) onChange(next)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={normalized}
          onChange={(e) => {
            const next = normalizeHex(e.target.value) ?? e.target.value
            setText(next)
            onChange(next)
          }}
          aria-label="Pick color"
          className="h-8 w-10 rounded-small cursor-pointer border border-edge bg-transparent"
        />
        <input
          type="text"
          value={text}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder="#3b82f6"
          aria-label="Hex color"
          aria-invalid={!isValidHex(text)}
          className="h-8 w-28 rounded-small px-2 font-mono text-note bg-clear border border-control text-text focus:border-accent"
        />
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Color presets">
        {presets.map((preset) => {
          const hex = normalizeHex(preset) ?? preset
          const selected = hex === normalized
          return (
            <button
              key={hex}
              type="button"
              onClick={() => {
                setText(hex)
                onChange(hex)
              }}
              aria-label={`Use color ${hex}`}
              aria-pressed={selected}
              style={{ backgroundColor: hex }}
              className={
                'h-6 w-6 rounded-small border ' +
                (selected
                  ? 'border-control ring-1 ring-control'
                  : 'border-edge')
              }
            />
          )
        })}
      </div>
    </div>
  )
}
