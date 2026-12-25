// ---------------------------------------------------------------------------
// FrostDeck  -  Window Management node config forms
// (find-window, focus-window, move-window, close-window, wait-for-window)
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import {
  Input,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Switch,
  Button,
} from '@/components/ui'
import { WindowPicker } from '@/components/workflow/pickers'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// FindWindowConfig
// ---------------------------------------------------------------------------

export function FindWindowConfig({ config, onChange }: ConfigProps) {
  const match = (config.match as string) ?? ''
  const matchType = (config.matchType as string) ?? 'contains'
  const caseSensitive = (config.caseSensitive as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Window title
        </label>
        <WindowPicker
          value={match}
          onChange={(v) => onChange('match', v)}
          placeholder="e.g. Notepad, Chrome - Google, {{windowTitle}}"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Match type
        </label>
        <Select value={matchType} onValueChange={(v) => onChange('matchType', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="contains">Contains</SelectItem>
            <SelectItem value="exact">Exact match</SelectItem>
            <SelectItem value="regex">Regex</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-small text-text-3 mt-0.5">Contains: partial title match, Exact: full title, Regex: regular expression</p>
      </div>

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3">
          Find windows where title {matchType === 'regex' ? 'matches' : matchType === 'exact' ? 'equals' : 'contains'}{' '}
          &quot;{match || '...'}&quot;{caseSensitive ? ' (case sensitive)' : ''}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// FocusWindowConfig
// ---------------------------------------------------------------------------

export function FocusWindowConfig({ config, onChange }: ConfigProps) {
  const match = (config.match as string) ?? ''
  const bringToFront = (config.bringToFront as boolean) ?? true

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Window title
        </label>
        <WindowPicker
          value={match}
          onChange={(v) => onChange('match', v)}
          placeholder="e.g. Notepad, Chrome - Google, {{windowTitle}}"
        />
      </div>

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3">
          Focus window: &quot;{match || '...'}&quot;{bringToFront ? ' (bring to front)' : ''}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// MoveWindowConfig
// ---------------------------------------------------------------------------

type MovePreset = 'left' | 'right' | 'top' | 'bottom' | 'maximize' | 'center'

async function getPrimaryDisplayBounds(): Promise<{ x: number; y: number; width: number; height: number }> {
  // Attempt to read the primary display's work area via window.api.screen.
  // Fallback to a sensible 1920x1080 default if IPC is unavailable.
  try {
    const api = (typeof window !== 'undefined' ? window.api : undefined) as
      | { screen?: { getDisplays?: () => Promise<Array<{ workArea: { x: number; y: number; width: number; height: number }; isPrimary: boolean }>> } }
      | undefined
    if (api?.screen?.getDisplays) {
      const displays = await api.screen.getDisplays()
      const primary = displays.find((d) => d.isPrimary) ?? displays[0]
      if (primary) return { ...primary.workArea }
    }
  } catch {
    // fall through
  }
  return { x: 0, y: 0, width: 1920, height: 1080 }
}

function computePresetBounds(
  preset: MovePreset,
  area: { x: number; y: number; width: number; height: number },
  win: { width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  const halfW = Math.floor(area.width / 2)
  const halfH = Math.floor(area.height / 2)
  switch (preset) {
    case 'left':
      return { x: area.x, y: area.y, width: halfW, height: area.height }
    case 'right':
      return { x: area.x + halfW, y: area.y, width: area.width - halfW, height: area.height }
    case 'top':
      return { x: area.x, y: area.y, width: area.width, height: halfH }
    case 'bottom':
      return { x: area.x, y: area.y + halfH, width: area.width, height: area.height - halfH }
    case 'maximize':
      return { x: area.x, y: area.y, width: area.width, height: area.height }
    case 'center': {
      const w = Math.min(win.width, area.width)
      const h = Math.min(win.height, area.height)
      return {
        x: area.x + Math.floor((area.width - w) / 2),
        y: area.y + Math.floor((area.height - h) / 2),
        width: w,
        height: h,
      }
    }
    default:
      return { x: area.x, y: area.y, width: area.width, height: area.height }
  }
}

export function MoveWindowConfig({ config, onChange }: ConfigProps) {
  const match = (config.match as string) ?? ''
  const x = (config.x as number) ?? 0
  const y = (config.y as number) ?? 0
  const width = (config.width as number) ?? 800
  const height = (config.height as number) ?? 600

  const applyPreset = async (preset: MovePreset): Promise<void> => {
    const area = await getPrimaryDisplayBounds()
    const bounds = computePresetBounds(preset, area, { width, height })
    onChange('x', bounds.x)
    onChange('y', bounds.y)
    onChange('width', bounds.width)
    onChange('height', bounds.height)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Window title
        </label>
        <WindowPicker
          value={match}
          onChange={(v) => onChange('match', v)}
          placeholder="e.g. Notepad, Chrome - Google, {{windowTitle}}"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Presets
        </label>
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" variant="secondary" size="sm" onClick={() => void applyPreset('left')}>Left half</Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void applyPreset('right')}>Right half</Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void applyPreset('top')}>Top half</Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void applyPreset('bottom')}>Bottom half</Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void applyPreset('maximize')}>Maximize</Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void applyPreset('center')}>Center</Button>
        </div>
      </div>

      <p className="text-small text-text-3 mt-0.5">Current Position: X={x}, Y={y} | Size: {width}x{height}</p>

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="X"
          type="number"
          value={String(x)}
          onChange={(e) => onChange('x', e.target.value === '' ? 0 : Number(e.target.value))}
        />
        <Input
          label="Y"
          type="number"
          value={String(y)}
          onChange={(e) => onChange('y', e.target.value === '' ? 0 : Number(e.target.value))}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Width"
          type="number"
          min={1}
          value={String(width)}
          onChange={(e) => onChange('width', e.target.value === '' ? 800 : Number(e.target.value))}
        />
        <Input
          label="Height"
          type="number"
          min={1}
          value={String(height)}
          onChange={(e) => onChange('height', e.target.value === '' ? 600 : Number(e.target.value))}
        />
      </div>

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3">
          Move &quot;{match || '...'}&quot; to ({x}, {y}) size {width}x{height}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// CloseWindowConfig
// ---------------------------------------------------------------------------

export function CloseWindowConfig({ config, onChange }: ConfigProps) {
  const match = (config.match as string) ?? ''
  const force = (config.force as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Window title
        </label>
        <WindowPicker
          value={match}
          onChange={(v) => onChange('match', v)}
          placeholder="Window title to close or {{windowTitle}}"
        />
      </div>

      <div className="flex items-center justify-between">
        <label className="text-note font-medium text-text-2">
          Force close (kill process on failure)
        </label>
        <Switch
          checked={force}
          onCheckedChange={(v) => onChange('force', v)}
        />
      </div>

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3">
          {force ? 'Force close' : 'Close'} window: &quot;{match || '...'}&quot;
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// WaitForWindowConfig
// ---------------------------------------------------------------------------

type TimeUnit = 'ms' | 's' | 'min'

function toMs(value: number, unit: TimeUnit): number {
  switch (unit) {
    case 'ms': return Math.max(0, Math.round(value))
    case 's': return Math.max(0, Math.round(value * 1000))
    case 'min': return Math.max(0, Math.round(value * 60000))
  }
}

function msToDisplay(ms: number): { value: number; unit: TimeUnit } {
  if (ms >= 60000 && ms % 60000 === 0) return { value: ms / 60000, unit: 'min' }
  if (ms >= 1000 && ms % 1000 === 0) return { value: ms / 1000, unit: 's' }
  return { value: ms, unit: 'ms' }
}

export function WaitForWindowConfig({ config, onChange }: ConfigProps) {
  const match = (config.match as string) ?? ''
  const timeout = (config.timeout as number) ?? 10000
  const pollInterval = (config.pollInterval as number) ?? 500
  const waitForClose = (config.waitForClose as boolean) ?? false
  const display = useMemo(() => msToDisplay(timeout), [timeout])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Window title
        </label>
        <WindowPicker
          value={match}
          onChange={(v) => onChange('match', v)}
          placeholder="Window title to wait for or {{windowTitle}}"
        />
      </div>

      <div className="flex items-center justify-between">
        <label className="text-note font-medium text-text-2">
          Wait for window to close (disappear)
        </label>
        <Switch
          checked={waitForClose}
          onCheckedChange={(v) => onChange('waitForClose', v)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Timeout
        </label>
        <div className="flex items-end gap-2">
          <Input
            type="number"
            min={0}
            value={String(display.value)}
            onChange={(e) => {
              const v = e.target.value === '' ? 0 : Number(e.target.value)
              onChange('timeout', toMs(v, display.unit))
            }}
            wrapperClassName="flex-1"
          />
          <Select
            value={display.unit}
            onValueChange={(u) => onChange('timeout', toMs(display.value, u as TimeUnit))}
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

      <Input
        label="Poll interval (ms)"
        type="number"
        min={50}
        value={String(pollInterval)}
        onChange={(e) =>
          onChange('pollInterval', e.target.value === '' ? 500 : Number(e.target.value))
        }
      />

      <p className="text-small text-text-3 -mt-2">
        Checks every {pollInterval}ms until the window {waitForClose ? 'disappears' : 'appears'} or timeout is reached
      </p>

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3">
          Wait up to {timeout >= 60000 ? `${(timeout / 60000).toFixed(1).replace(/\.0$/, '')}m` : timeout >= 1000 ? `${(timeout / 1000).toFixed(1).replace(/\.0$/, '')}s` : `${timeout}ms`} for &quot;{match || '...'}&quot; to {waitForClose ? 'close' : 'appear'} (poll every {pollInterval}ms)
        </p>
      </div>
    </div>
  )
}
