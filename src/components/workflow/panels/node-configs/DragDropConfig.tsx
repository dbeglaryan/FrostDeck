// ---------------------------------------------------------------------------
// FrostDeck  -  Drag/Drop & Click-Hold node config forms
// (drag-drop, click-hold)
// ---------------------------------------------------------------------------

import { useCallback } from 'react'
import { Crosshair } from 'lucide-react'
import {
  Input,
  Button,
  Slider,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Coordinate Picker Button
// ---------------------------------------------------------------------------

function PickButton({
  xField,
  yField,
  onChange,
}: {
  xField: string
  yField: string
  onChange: (key: string, value: unknown) => void
}) {
  const handlePick = useCallback(async () => {
    const screen = window.api?.screen
    if (screen?.pickCoordinate) {
      const result = await screen.pickCoordinate()
      if (result) {
        onChange(xField, result.x)
        onChange(yField, result.y)
      }
    }
  }, [xField, yField, onChange])

  return (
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
  )
}

// ---------------------------------------------------------------------------
// DragDropNodeConfig
// ---------------------------------------------------------------------------

export function DragDropNodeConfig({ config, onChange }: ConfigProps) {
  const fromX = (config.fromX as number) ?? 0
  const fromY = (config.fromY as number) ?? 0
  const toX = (config.toX as number) ?? 0
  const toY = (config.toY as number) ?? 0
  const duration = (config.duration as number) ?? 500

  return (
    <div className="flex flex-col gap-4">
      {/* From position */}
      <p className="text-small font-medium text-text-2">
        From position
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-end gap-2">
          <Input
            label="From X"
            type="number"
            value={String(fromX)}
            onChange={(e) => onChange('fromX', e.target.value === '' ? 0 : Number(e.target.value))}
            wrapperClassName="flex-1"
          />
        </div>
        <div className="flex items-end gap-2">
          <Input
            label="From Y"
            type="number"
            value={String(fromY)}
            onChange={(e) => onChange('fromY', e.target.value === '' ? 0 : Number(e.target.value))}
            wrapperClassName="flex-1"
          />
          <PickButton xField="fromX" yField="fromY" onChange={onChange} />
        </div>
      </div>

      {/* To position */}
      <p className="text-small font-medium text-text-2">
        To position
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-end gap-2">
          <Input
            label="To X"
            type="number"
            value={String(toX)}
            onChange={(e) => onChange('toX', e.target.value === '' ? 0 : Number(e.target.value))}
            wrapperClassName="flex-1"
          />
        </div>
        <div className="flex items-end gap-2">
          <Input
            label="To Y"
            type="number"
            value={String(toY)}
            onChange={(e) => onChange('toY', e.target.value === '' ? 0 : Number(e.target.value))}
            wrapperClassName="flex-1"
          />
          <PickButton xField="toX" yField="toY" onChange={onChange} />
        </div>
      </div>

      <p className="text-small text-text-3 leading-relaxed">
        Click the <Crosshair className="inline w-3 h-3 align-text-bottom" /> button,
        then click anywhere on your screen to capture coordinates
      </p>

      {/* Duration */}
      <Slider
        label="Duration"
        showValue
        unit="ms"
        min={100}
        max={5000}
        step={50}
        value={[duration]}
        onValueChange={([v]) => onChange('duration', v)}
      />

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          Drag from ({fromX}, {fromY}) to ({toX}, {toY}) over {duration}ms
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ClickHoldConfig
// ---------------------------------------------------------------------------

export function ClickHoldConfig({ config, onChange }: ConfigProps) {
  const x = (config.x as number) ?? 0
  const y = (config.y as number) ?? 0
  const button = (config.button as string) ?? 'left'
  const holdMs = (config.holdMs as number) ?? 1000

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
    <div className="flex flex-col gap-4">
      {/* Coordinates */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-end gap-2">
          <Input
            label="X"
            type="number"
            value={String(x)}
            onChange={(e) => onChange('x', e.target.value === '' ? 0 : Number(e.target.value))}
            wrapperClassName="flex-1"
          />
        </div>
        <div className="flex items-end gap-2">
          <Input
            label="Y"
            type="number"
            value={String(y)}
            onChange={(e) => onChange('y', e.target.value === '' ? 0 : Number(e.target.value))}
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
      </div>

      <p className="text-small text-text-3 leading-relaxed">
        Click the <Crosshair className="inline w-3 h-3 align-text-bottom" /> button,
        then click anywhere on your screen to capture coordinates
      </p>

      {/* Button */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Button
        </label>
        <Select value={button} onValueChange={(v) => onChange('button', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="left">Left</SelectItem>
            <SelectItem value="right">Right</SelectItem>
            <SelectItem value="middle">Middle</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Hold duration */}
      <Input
        label="Hold duration (ms)"
        type="number"
        min={0}
        value={String(holdMs)}
        onChange={(e) =>
          onChange('holdMs', e.target.value === '' ? 1000 : Number(e.target.value))
        }
      />

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          {button === 'left' ? 'Click' : button === 'right' ? 'Right-click' : 'Middle-click'}{' '}
          and hold at ({x}, {y}) for {holdMs}ms
        </p>
      </div>
    </div>
  )
}
