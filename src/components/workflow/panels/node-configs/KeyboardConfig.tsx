// ---------------------------------------------------------------------------
// FrostDeck  -  Keyboard node config forms (type-text, send-keys)
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import {
  Button,
  Input,
  Slider,
  Switch,
  Checkbox,
  Kbd,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'
import { KeyCapture } from '@/components/workflow/pickers/KeyCapture'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Common shortcut presets
// ---------------------------------------------------------------------------

const COMMON_SHORTCUTS: { label: string; value: string }[] = [
  { label: 'Copy', value: 'ctrl+c' },
  { label: 'Paste', value: 'ctrl+v' },
  { label: 'Cut', value: 'ctrl+x' },
  { label: 'Select all', value: 'ctrl+a' },
  { label: 'Undo', value: 'ctrl+z' },
  { label: 'Redo', value: 'ctrl+y' },
  { label: 'Save', value: 'ctrl+s' },
  { label: 'Find', value: 'ctrl+f' },
  { label: 'Print', value: 'ctrl+p' },
  { label: 'New Tab', value: 'ctrl+t' },
  { label: 'Close Tab', value: 'ctrl+w' },
  { label: 'Refresh', value: 'ctrl+r' },
  { label: 'Switch Tab', value: 'ctrl+Tab' },
  { label: 'Alt-Tab', value: 'alt+Tab' },
]

/** Quick-access preset row for the send-keys config. */
const PRESET_SHORTCUTS: { label: string; value: string }[] = [
  { label: 'Copy', value: 'ctrl+c' },
  { label: 'Paste', value: 'ctrl+v' },
  { label: 'Cut', value: 'ctrl+x' },
  { label: 'Save', value: 'ctrl+s' },
  { label: 'Find', value: 'ctrl+f' },
  { label: 'Undo', value: 'ctrl+z' },
  { label: 'Redo', value: 'ctrl+y' },
  { label: 'Select all', value: 'ctrl+a' },
  { label: 'Close Tab', value: 'ctrl+w' },
]

// ---------------------------------------------------------------------------
// TypeTextConfig
// ---------------------------------------------------------------------------

export function TypeTextConfig({ config, onChange }: ConfigProps) {
  const text = (config.text as string) ?? ''
  const delay = (config.delay as number) ?? 50
  const useCsv = (config.useCsv as boolean) ?? false
  const csvPath = (config.csvPath as string) ?? ''
  const csvColumn = (config.csvColumn as string) ?? ''

  const charCount = text.length
  const estimatedTime = delay > 0 && charCount > 0 ? (charCount * delay) / 1000 : 0

  const previewText =
    text.length > 40 ? text.slice(0, 40) + '...' : text || '(empty)'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <ExpressionTextarea
          label="Text"
          value={text}
          onChange={(e) => onChange('text', e.target.value)}
          placeholder="Text to type... Use {{variable}} for dynamic values"
          className="min-h-[80px] font-mono text-note"
          autoResize
        />
        <div className="flex items-center justify-between mt-0.5">
          <p className="text-small text-text-3">
            {charCount} character{charCount !== 1 ? 's' : ''}
          </p>
          {estimatedTime > 0 && (
            <p className="text-small text-text-3">
              ~{estimatedTime < 1 ? `${Math.round(estimatedTime * 1000)}ms` : `${estimatedTime.toFixed(1)}s`} at {delay}ms/char
            </p>
          )}
        </div>
      </div>

      <Slider
        label="Typing speed"
        showValue
        unit="ms/char"
        min={0}
        max={200}
        step={5}
        value={[delay]}
        onValueChange={([v]) => onChange('delay', v)}
      />

      {/* CSV toggle */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Use CSV data
        </span>
        <Switch
          checked={useCsv}
          onCheckedChange={(v) => onChange('useCsv', v)}
        />
      </div>

      {useCsv && (
        <>
          <div className="flex items-end gap-2">
            <ExpressionInput
              label="CSV file"
              value={csvPath}
              onChange={(e) => onChange('csvPath', e.target.value)}
              wrapperClassName="flex-1"
              placeholder="path/to/data.csv"
            />
            <Button
              variant="secondary"
              size="sm"
              type="button"
              className="shrink-0 h-9"
              onClick={async () => {
                const result = await window.api.dialog.openFile({
                  title: 'Select CSV file',
                  filters: [{ name: 'CSV Files', extensions: ['csv'] }],
                })
                if (result) onChange('csvPath', result)
              }}
            >
              Browse
            </Button>
          </div>
          <Input
            label="Column"
            value={csvColumn}
            onChange={(e) => onChange('csvColumn', e.target.value)}
            placeholder="Column name or index"
          />
        </>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          Type: {previewText}{' '}
          {delay > 0 ? `(${delay}ms/char)` : '(instant)'}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// SendKeysConfig  (send-keys / hotkey)
// ---------------------------------------------------------------------------

export function SendKeysConfig({ config, onChange }: ConfigProps) {
  const keys = (config.keys as string) ?? ''
  const stagger = (config.stagger as boolean) ?? false

  // Parse key string into parts
  const parsed = useMemo(() => {
    const parts = keys
      .split('+')
      .map((k) => k.trim())
      .filter(Boolean)
    return {
      ctrl: parts.some((p) => p.toLowerCase() === 'ctrl'),
      alt: parts.some((p) => p.toLowerCase() === 'alt'),
      shift: parts.some((p) => p.toLowerCase() === 'shift'),
      win: parts.some((p) => p.toLowerCase() === 'win' || p.toLowerCase() === 'meta'),
      key: parts.filter(
        (p) =>
          !['ctrl', 'alt', 'shift', 'win', 'meta'].includes(p.toLowerCase())
      ).join('+'),
    }
  }, [keys])

  const buildKeyString = (
    ctrl: boolean,
    alt: boolean,
    shift: boolean,
    win: boolean,
    key: string
  ) => {
    const mods: string[] = []
    if (ctrl) mods.push('Ctrl')
    if (alt) mods.push('Alt')
    if (shift) mods.push('Shift')
    if (win) mods.push('Win')
    if (key) mods.push(key)
    return mods.join('+')
  }

  const handleModifier = (mod: 'ctrl' | 'alt' | 'shift' | 'win', checked: boolean) => {
    const newKeys = buildKeyString(
      mod === 'ctrl' ? checked : parsed.ctrl,
      mod === 'alt' ? checked : parsed.alt,
      mod === 'shift' ? checked : parsed.shift,
      mod === 'win' ? checked : parsed.win,
      parsed.key
    )
    onChange('keys', newKeys)
  }

  const handleKeyChange = (key: string) => {
    const newKeys = buildKeyString(
      parsed.ctrl,
      parsed.alt,
      parsed.shift,
      parsed.win,
      key
    )
    onChange('keys', newKeys)
  }

  // Split display keys for Kbd rendering
  const displayParts = keys
    .split('+')
    .map((k) => k.trim())
    .filter(Boolean)

  return (
    <div className="flex flex-col gap-4">
      {/* Primary input: preset row + capture-aware text field.
          Preset row → one-tap for the 9 most common shortcuts.
          KeyCapture → press-to-record OR type the combo. One input, not three. */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Shortcut
        </label>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_SHORTCUTS.map((s) => {
            const active = keys.toLowerCase() === s.value.toLowerCase()
            return (
              <button
                key={s.value}
                type="button"
                onClick={() => onChange('keys', s.value)}
                className={`px-2 py-1 rounded-small text-small font-medium border transition-all cursor-pointer ${
                  active
                    ? 'bg-clear text-accent border-control'
                    : 'text-text-3 border-edge hover:border-control'
                }`}
                title={s.value}
              >
                {s.label}
              </button>
            )
          })}
        </div>
        <KeyCapture value={keys} onChange={(v) => onChange('keys', v)} />
        <p className="text-small text-text-3">
          Click a preset, type directly, or press the capture button.
        </p>
      </div>

      {/* Preview — Kbd badges */}
      <div className="rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {displayParts.length > 0 ? (
            displayParts.map((part, i) => (
              <span key={i} className="flex items-center gap-1">
                <Kbd>{part}</Kbd>
                {i < displayParts.length - 1 && (
                  <span className="text-small text-text-3">+</span>
                )}
              </span>
            ))
          ) : (
            <span className="text-small text-text-3">
              No keys configured
            </span>
          )}
        </div>
      </div>

      {/* Stagger toggle — sometimes necessary for picky apps */}
      <div className="flex items-center justify-between">
        <span
          className="text-note font-medium text-text-2"
          title="Press each key one after another instead of simultaneously. Use if the target app isn't receiving modifier+key combos."
        >
          Send keys separately
        </span>
        <Switch
          checked={stagger}
          onCheckedChange={(v) => onChange('stagger', v)}
        />
      </div>

      {/* Advanced builder — collapsed by default. Gives power users the
          modifier-checkbox + separate-key-field + common-shortcuts dropdown
          that the old UI exposed at top level. */}
      <details className="group rounded-small border border-edge bg-frost">
        <summary className="cursor-pointer list-none px-3 py-2 text-small font-medium text-text-2 flex items-center justify-between select-none">
          <span>Advanced builder</span>
          <span className="text-small text-text-3 group-open:hidden">expand</span>
          <span className="text-small text-text-3 hidden group-open:inline">collapse</span>
        </summary>
        <div className="flex flex-col gap-3 px-3 py-3 pt-0 border-t border-line">
          {/* Modifier checkboxes */}
          <div className="flex flex-wrap gap-3">
            <Checkbox label="Ctrl"  checked={parsed.ctrl}  onCheckedChange={(v) => handleModifier('ctrl',  v === true)} />
            <Checkbox label="Alt"   checked={parsed.alt}   onCheckedChange={(v) => handleModifier('alt',   v === true)} />
            <Checkbox label="Shift" checked={parsed.shift} onCheckedChange={(v) => handleModifier('shift', v === true)} />
            <Checkbox label="Win"   checked={parsed.win}   onCheckedChange={(v) => handleModifier('win',   v === true)} />
          </div>

          {/* Key alone */}
          <Input
            label="Key"
            value={parsed.key}
            onChange={(e) => handleKeyChange(e.target.value)}
            placeholder="e.g. s, Enter, F1, Delete"
          />

          {/* Common shortcuts — kept as quick-pick in advanced */}
          <div className="flex flex-col gap-1">
            <label className="text-small font-medium text-text-3">
              Insert a common shortcut
            </label>
            <Select value="" onValueChange={(v) => onChange('keys', v)}>
              <SelectTrigger>
                <SelectValue placeholder="Pick from list…" />
              </SelectTrigger>
              <SelectContent>
                {COMMON_SHORTCUTS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label} ({s.value})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </details>

    </div>
  )
}
