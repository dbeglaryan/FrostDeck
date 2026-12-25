// ---------------------------------------------------------------------------
// FrostDeck  -  Timing node config forms (wait, wait-random) — Enhanced
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import {
  Clock,
  Shuffle,
  AlertTriangle,
} from 'lucide-react'
import {
  Input,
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
// Helpers
// ---------------------------------------------------------------------------

type TimeUnit = 'ms' | 's' | 'min'

function msToDisplay(ms: number): { value: number; unit: TimeUnit } {
  if (ms >= 60000 && ms % 60000 === 0) return { value: ms / 60000, unit: 'min' }
  if (ms >= 1000 && ms % 1000 === 0) return { value: ms / 1000, unit: 's' }
  return { value: ms, unit: 'ms' }
}

function toMs(value: number, unit: TimeUnit): number {
  if (unit === 'min') return value * 60000
  if (unit === 's') return value * 1000
  return value
}

function formatDuration(ms: number): string {
  if (ms >= 60000) return `${(ms / 60000).toFixed(1).replace(/\.0$/, '')} minute${ms !== 60000 ? 's' : ''}`
  if (ms >= 1000) return `${(ms / 1000).toFixed(1).replace(/\.0$/, '')} second${ms !== 1000 ? 's' : ''}`
  return `${ms}ms`
}

function formatDurationShort(ms: number): string {
  if (ms >= 60000) return `${(ms / 60000).toFixed(1).replace(/\.0$/, '')}m`
  if (ms >= 1000) return `${(ms / 1000).toFixed(1).replace(/\.0$/, '')}s`
  return `${ms}ms`
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

const DURATION_PRESETS = [
  { label: '100ms', ms: 100 },
  { label: '250ms', ms: 250 },
  { label: '500ms', ms: 500 },
  { label: '1s', ms: 1000 },
  { label: '2s', ms: 2000 },
  { label: '5s', ms: 5000 },
  { label: '10s', ms: 10000 },
  { label: '30s', ms: 30000 },
  { label: '1m', ms: 60000 },
  { label: '5m', ms: 300000 },
]

// ---------------------------------------------------------------------------
// DurationInput (shared)
// ---------------------------------------------------------------------------

function DurationInput({
  label,
  valueMs,
  onChangeMs,
}: {
  label: string
  valueMs: number
  onChangeMs: (ms: number) => void
}) {
  const display = useMemo(() => msToDisplay(valueMs), [valueMs])

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <Input
          label={label}
          type="number"
          min={0}
          value={String(display.value)}
          onChange={(e) => {
            const v = e.target.value === '' ? 0 : Number(e.target.value)
            onChangeMs(toMs(v, display.unit))
          }}
          wrapperClassName="flex-1"
        />
        <Select
          value={display.unit}
          onValueChange={(u) => onChangeMs(toMs(display.value, u as TimeUnit))}
        >
          <SelectTrigger className="w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ms">ms</SelectItem>
            <SelectItem value="s">sec</SelectItem>
            <SelectItem value="min">min</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Duration Visualization
// ---------------------------------------------------------------------------

function DurationViz({
  ms,
  label,
  color = 'var(--fr-text-2)',
}: {
  ms: number
  label?: string
  color?: string
}) {
  const maxMs = 60000
  const pct = Math.min((ms / maxMs) * 100, 100)

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <span className="text-small text-text-3">
          {label}
        </span>
      )}
      <div className="h-2 rounded-full bg-hover overflow-hidden">
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${Math.max(pct, 2)}%`,
            backgroundColor: color,
          }}
        />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// WaitConfig — Enhanced
// ---------------------------------------------------------------------------

export function WaitConfig({ config, onChange }: ConfigProps) {
  const duration = (config.duration as number) ?? 1000
  const interruptible = (config.interruptible as boolean) ?? true

  return (
    <div className="flex flex-col gap-4">
      <DurationInput
        label="Duration"
        valueMs={duration}
        onChangeMs={(ms) => onChange('duration', ms)}
      />

      {/* Quick presets */}
      <div className="flex flex-col gap-1.5">
        <label className="text-small font-medium text-text-3">
          Quick presets
        </label>
        <div className="flex flex-wrap gap-1.5">
          {DURATION_PRESETS.map((preset) => {
            const active = duration === preset.ms
            return (
              <button
                key={preset.ms}
                type="button"
                onClick={() => onChange('duration', preset.ms)}
                className={`
                  px-2 py-1 rounded-check text-small font-medium border transition-all cursor-pointer
 ${
                    active
                      ? 'text-text-2 border-edge'
                      : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Duration visualization */}
      <DurationViz ms={duration} label="Duration relative to 1 minute" />

      {/* Warnings */}
      {duration > 60000 && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-edge">
          <AlertTriangle className="w-3 h-3 text-warn shrink-0" />
          <span className="text-small text-warn">
            Long wait ({formatDuration(duration)}). Consider using a schedule trigger instead.
          </span>
        </div>
      )}

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2 flex items-center gap-2">
        <Clock className="w-3.5 h-3.5 text-text-2" />
        <p className="text-small text-text-3">
          Wait for {formatDuration(duration)}
          {!interruptible ? ' (non-interruptible)' : ''}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// WaitRandomConfig — Enhanced
// ---------------------------------------------------------------------------

export function WaitRandomConfig({ config, onChange }: ConfigProps) {
  const min = (config.min as number) ?? 500
  const max = (config.max as number) ?? 2000
  const distribution = (config.distribution as string) ?? 'uniform'

  // Validation
  const isInvalid = min > max

  // Preview samples
  const samples = useMemo(() => {
    if (isInvalid) return []
    const range = max - min
    return Array.from({ length: 5 }, () => min + Math.random() * range)
  }, [min, max, isInvalid])

  return (
    <div className="flex flex-col gap-4">
      <DurationInput
        label="Minimum"
        valueMs={min}
        onChangeMs={(ms) => onChange('min', ms)}
      />
      <DurationInput
        label="Maximum"
        valueMs={max}
        onChangeMs={(ms) => onChange('max', ms)}
      />

      {/* Range visualization */}
      <div className="flex flex-col gap-2 rounded-small bg-frost border border-edge p-3">
        <label className="text-small font-medium text-text-3">
          Random range
        </label>
        <div className="relative h-3 rounded-full bg-hover">
          {!isInvalid && (
            <>
              <div
                className="absolute h-full rounded-full"
                style={{
                  left: `${(min / Math.max(max, 1)) * 100 * 0.8}%`,
                  right: `${100 - 100 * 0.8 - (min / Math.max(max, 1)) * 100 * 0.8}%`,
                }}
              />
              {/* Sample dots */}
              {samples.map((s, i) => (
                <div
                  key={i}
                  className="absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-accent"
                  style={{
                    left: `${((s - min) / Math.max(max - min, 1)) * 80 + (min / Math.max(max, 1)) * 80}%`,
                  }}
                />
              ))}
            </>
          )}
        </div>
        <div className="flex justify-between text-small text-text-3">
          <span>{formatDurationShort(min)}</span>
          <span className="text-text-2">
            avg: {formatDurationShort(Math.round((min + max) / 2))}
          </span>
          <span>{formatDurationShort(max)}</span>
        </div>
      </div>

      {/* Validation error */}
      {isInvalid && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-danger">
          <AlertTriangle className="w-3 h-3 text-danger shrink-0" />
          <span className="text-small text-danger">
            Minimum ({formatDurationShort(min)}) must be less than maximum ({formatDurationShort(max)})
          </span>
        </div>
      )}

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2 flex items-center gap-2">
        <Shuffle className="w-3.5 h-3.5 text-text-2" />
        <p className="text-small text-text-3">
          Wait between {formatDuration(min)} and {formatDuration(max)}{' '}
          ({distribution})
        </p>
      </div>
    </div>
  )
}
