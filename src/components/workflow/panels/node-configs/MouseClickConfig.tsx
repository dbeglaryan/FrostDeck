// ---------------------------------------------------------------------------
// FrostDeck  -  Mouse node config forms (click, mouse-move, scroll)
// ---------------------------------------------------------------------------

import { useCallback } from 'react'
import { Crosshair } from 'lucide-react'
import {
  Input,
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Slider,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Coordinate Picker Row
// ---------------------------------------------------------------------------

function CoordinateRow({
  label,
  field,
  config,
  onChange,
}: ConfigProps & { label: string; field: string }) {
  const value = (config[field] as number) ?? 0

  const handlePick = useCallback(async () => {
    const screen = window.api?.screen
    if (screen?.pickCoordinate) {
      const result = await screen.pickCoordinate()
      if (result) {
        onChange('x', result.x)
        onChange('y', result.y)
      }
    }
  }, [onChange])

  return (
    <div className="flex items-end gap-2">
      <Input
        label={label}
        type="number"
        value={String(value)}
        onChange={(e) =>
          onChange(field, e.target.value === '' ? 0 : Number(e.target.value))
        }
        wrapperClassName="flex-1"
      />
      <Button
        variant="secondary"
        size="sm"
        type="button"
        onClick={handlePick}
        className="shrink-0 h-9 px-2"
        title="Pick coordinate from screen"
      >
        <Crosshair className="w-4 h-4" />
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Screen position mini-diagram
// ---------------------------------------------------------------------------

function ScreenPositionIndicator({ x, y }: { x: number; y: number }) {
  // Assume a standard 1920x1080 screen for the diagram
  const screenW = 1920
  const screenH = 1080
  const pctX = Math.min(100, Math.max(0, (x / screenW) * 100))
  const pctY = Math.min(100, Math.max(0, (y / screenH) * 100))

  return (
    <div className="flex flex-col gap-1">
      <label className="text-note font-medium text-text-2">
        Click position
      </label>
      <div className="relative w-full h-16 rounded-small border border-edge bg-frost overflow-hidden">
        {/* Grid lines */}
        <div className="absolute inset-0 grid grid-cols-4 grid-rows-2 pointer-events-none">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="border-r border-b border-line" />
          ))}
        </div>
        {/* Crosshair dot */}
        <div
          className="absolute w-2.5 h-2.5 rounded-full bg-accent border border-edge -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${pctX}%`, top: `${pctY}%` }}
        />
        {/* Label */}
        <span className="absolute bottom-0.5 right-1 text-small text-text-3 font-mono">
          {x},{y}
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ClickConfig  (click, double-click, right-click)
// ---------------------------------------------------------------------------

export function ClickConfig({ config, onChange }: ConfigProps) {
  const x = (config.x as number) ?? 0
  const y = (config.y as number) ?? 0
  const button = (config.button as string) ?? 'left'
  const clicks = (config.clicks as number) ?? 1
  const relativeToWindow = (config.relativeToWindow as boolean) ?? false
  const windowTitle = (config.windowTitle as string) ?? ''
  const offsetX = (config.offsetX as number) ?? 0
  const offsetY = (config.offsetY as number) ?? 0

  return (
    <div className="flex flex-col gap-4">

      {relativeToWindow ? (
        <>
          <ExpressionInput
            label="Window title"
            value={windowTitle}
            onChange={(e) => onChange('windowTitle', e.target.value)}
            placeholder="e.g. Notepad, Chrome, {{variable}}"
          />
          <p className="text-small text-text-3 mt-0.5">
            Matches windows containing this text in the title bar
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Offset X"
              type="number"
              value={String(offsetX)}
              onChange={(e) => onChange('offsetX', e.target.value === '' ? 0 : Number(e.target.value))}
            />
            <Input
              label="Offset Y"
              type="number"
              value={String(offsetY)}
              onChange={(e) => onChange('offsetY', e.target.value === '' ? 0 : Number(e.target.value))}
            />
          </div>
          <p className="text-small text-text-3 mt-0.5">
            Offset from the top-left corner of the target window
          </p>
        </>
      ) : (
        <>
          {/* Absolute coordinates */}
          <CoordinateRow label="X" field="x" config={config} onChange={onChange} />
          <CoordinateRow label="Y" field="y" config={config} onChange={onChange} />

          <p className="text-small text-text-3 leading-relaxed">
            Click the <Crosshair className="inline w-3 h-3 align-text-bottom" /> button,
            then click anywhere on your screen to capture coordinates
          </p>

          {/* Visual position indicator */}
          <ScreenPositionIndicator x={x} y={y} />
        </>
      )}

      {/* Button */}
      <Select value={button} onValueChange={(v) => onChange('button', v)}>
        <label className="text-note font-medium text-text-2">
          Button
        </label>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="left">Left</SelectItem>
          <SelectItem value="right">Right</SelectItem>
          <SelectItem value="middle">Middle</SelectItem>
        </SelectContent>
      </Select>

      {/* Click count */}
      <Slider
        label="Click count"
        showValue
        min={1}
        max={5}
        step={1}
        value={[clicks]}
        onValueChange={([v]) => onChange('clicks', v)}
      />

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          {clicks > 1 ? `${clicks}x ` : ''}
          {button === 'left' ? 'Click' : button === 'right' ? 'Right-click' : 'Middle-click'}{' '}
          {relativeToWindow
            ? `at offset (${offsetX}, ${offsetY}) in "${windowTitle || '...'}"`
            : `at (${x}, ${y})`}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// MouseMoveConfig
// ---------------------------------------------------------------------------

export function MouseMoveConfig({ config, onChange }: ConfigProps) {
  const x = (config.x as number) ?? 0
  const y = (config.y as number) ?? 0
  const duration = (config.duration as number) ?? 200

  return (
    <div className="flex flex-col gap-4">
      <CoordinateRow label="X" field="x" config={config} onChange={onChange} />
      <CoordinateRow label="Y" field="y" config={config} onChange={onChange} />

      <p className="text-small text-text-3 leading-relaxed">
        Click the <Crosshair className="inline w-3 h-3 align-text-bottom" /> button,
        then click anywhere on your screen to capture coordinates
      </p>

      <Slider
        label="Duration"
        showValue
        unit="ms"
        min={0}
        max={2000}
        step={50}
        value={[duration]}
        onValueChange={([v]) => onChange('duration', v)}
      />

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          Move to ({x}, {y}) over {duration}ms
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ScrollConfig
// ---------------------------------------------------------------------------

export function ScrollConfig({ config, onChange }: ConfigProps) {
  const direction = (config.direction as string) ?? 'down'
  const amount = (config.amount as number) ?? 3

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Direction
        </label>
        <Select value={direction} onValueChange={(v) => onChange('direction', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="up">Up</SelectItem>
            <SelectItem value="down">Down</SelectItem>
            <SelectItem value="left">Left</SelectItem>
            <SelectItem value="right">Right</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Slider
        label="Number of scrolls"
        showValue
        unit=" ticks"
        min={1}
        max={20}
        step={1}
        value={[amount]}
        onValueChange={([v]) => onChange('amount', v)}
      />
      <p className="text-small text-text-3 mt-0.5">
        Each tick is equivalent to one notch on a mouse scroll wheel
      </p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          Scroll {direction} {amount} tick{amount !== 1 ? 's' : ''}
        </p>
      </div>
    </div>
  )
}
