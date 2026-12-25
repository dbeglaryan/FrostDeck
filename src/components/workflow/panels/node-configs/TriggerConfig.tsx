// ---------------------------------------------------------------------------
// FrostDeck  -  Trigger Config Forms
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react'
import { Input } from '@/components/ui/Input'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/Select'
import { Switch } from '@/components/ui/Switch'
import { Globe, Play, Clipboard } from 'lucide-react'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Schedule Trigger
// ---------------------------------------------------------------------------


const DAYS_OF_WEEK = [
  { value: 1, short: 'M', label: 'Monday' },
  { value: 2, short: 'T', label: 'Tuesday' },
  { value: 3, short: 'W', label: 'Wednesday' },
  { value: 4, short: 'T', label: 'Thursday' },
  { value: 5, short: 'F', label: 'Friday' },
  { value: 6, short: 'S', label: 'Saturday' },
  { value: 0, short: 'S', label: 'Sunday' },
] as const

const HOURS = Array.from({ length: 24 }, (_, i) => i)

// ---------------------------------------------------------------------------
// Firing Conditions — shared by the schedule and webhook triggers
// ---------------------------------------------------------------------------

const FIRING_DAYS: { key: string; label: string }[] = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
]

function FiringConditions({ config, onChange }: ConfigProps) {
  const allowedDays = (config.allowedDays as string[] | undefined) ?? FIRING_DAYS.map((d) => d.key)
  const timeRangeStart = (config.timeRangeStart as string | undefined) ?? ''
  const timeRangeEnd = (config.timeRangeEnd as string | undefined) ?? ''
  const debounceMinutes = (config.debounceMinutes as number | undefined) ?? 0

  const toggleDay = (key: string) => {
    const current = (config.allowedDays as string[] | undefined) ?? FIRING_DAYS.map((d) => d.key)
    const next = current.includes(key) ? current.filter((d) => d !== key) : [...current, key]
    // If all 7 checked, store undefined (no restriction)
    onChange('allowedDays', next.length === 7 ? undefined : next)
  }

  return (
    <div className="border-t border-line mt-3 pt-3 space-y-3">
      <p className="text-small text-text-3 mb-2">Firing conditions</p>

      {/* Weekday filter */}
      <div>
        <label className="text-small font-medium text-text-2 mb-1.5 block">
          Only fire on:
        </label>
        <div className="flex gap-1.5 flex-wrap">
          {FIRING_DAYS.map((day) => {
            const active = allowedDays.includes(day.key)
            return (
              <button
                key={day.key}
                type="button"
                onClick={() => toggleDay(day.key)}
                className={`px-2 py-1 rounded-check text-small font-medium border transition-all cursor-pointer ${
                  active
                    ? 'bg-clear text-accent border-control'
                    : 'text-text-3 border-edge hover:border-control'
                }`}
              >
                {day.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Time range */}
      <div>
        <label className="text-small font-medium text-text-2 mb-1.5 block">
          Only between:
        </label>
        <div className="flex items-center gap-2">
          <input
            type="time"
            value={timeRangeStart}
            onChange={(e) => onChange('timeRangeStart', e.target.value || undefined)}
            className="bg-frost border border-edge rounded-check px-2 py-1 text-small text-text w-[110px]"
          />
          <span className="text-small text-text-3">to</span>
          <input
            type="time"
            value={timeRangeEnd}
            onChange={(e) => onChange('timeRangeEnd', e.target.value || undefined)}
            className="bg-frost border border-edge rounded-check px-2 py-1 text-small text-text w-[110px]"
          />
        </div>
      </div>

      {/* Debounce */}
      <div>
        <label className="text-small font-medium text-text-2 mb-1.5 block">
          Minimum interval (minutes)
        </label>
        <input
          type="number"
          min={0}
          max={1440}
          value={debounceMinutes || ''}
          onChange={(e) => {
            const v = parseInt(e.target.value, 10)
            onChange('debounceMinutes', isNaN(v) || v <= 0 ? undefined : v)
          }}
          placeholder="0"
          className="bg-frost border border-edge rounded-check px-2 py-1 text-small text-text w-[80px]"
        />
        <p className="text-small text-text-3 mt-1">
          Prevents the trigger from firing more than once per N minutes
        </p>
      </div>
    </div>
  )
}

export function ScheduleTriggerConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="space-y-4">
      <p className="text-small text-text-2">
        This step does not start the workflow by itself. Save the workflow, open{' '}
        <strong>Scheduler</strong>, add a schedule and choose this workflow there.
      </p>
      <p className="text-small text-text-3">
        Below you can limit when a scheduled run may start.
      </p>
      <AdvancedScheduling config={config} onChange={onChange} />
      <FiringConditions config={config} onChange={onChange} />
    </div>
  )
}

/** Advanced scheduling sub-form: time window, date range, weekdays. */
function AdvancedScheduling({ config, onChange }: ConfigProps) {
  const enableTimeWindow = (config.enableTimeWindow as boolean) ?? false
  const startHour = (config.startHour as number) ?? 9
  const endHour = (config.endHour as number) ?? 17
  const weekdays = (config.weekdays as number[] | undefined) ?? [1, 2, 3, 4, 5]
  const enableDateRange = (config.enableDateRange as boolean) ?? false
  const startDate = (config.startDate as string) ?? ''
  const endDate = (config.endDate as string) ?? ''

  const toggleWeekday = (v: number) => {
    const next = weekdays.includes(v) ? weekdays.filter((w) => w !== v) : [...weekdays, v]
    onChange('weekdays', next)
  }

  return (
    <div className="space-y-3">
      {/* Time window */}
      <div className="flex items-center justify-between">
        <label className="text-small text-text-2">Restrict to time window</label>
        <Switch
          checked={enableTimeWindow}
          onCheckedChange={(v) => onChange('enableTimeWindow', v)}
        />
      </div>
      {enableTimeWindow && (
        <div className="flex items-center gap-2 pl-2">
          <Select value={String(startHour)} onValueChange={(v) => onChange('startHour', Number(v))}>
            <SelectTrigger className="w-[80px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {HOURS.map((h) => (
                <SelectItem key={h} value={String(h)}>{h.toString().padStart(2, '0')}:00</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-text-3 text-small">to</span>
          <Select value={String(endHour)} onValueChange={(v) => onChange('endHour', Number(v))}>
            <SelectTrigger className="w-[80px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {HOURS.map((h) => (
                <SelectItem key={h} value={String(h)}>{h.toString().padStart(2, '0')}:00</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Weekdays */}
      <div>
        <label className="text-small font-medium text-text-2 mb-1.5 block">
          Only on days
        </label>
        <div className="flex gap-1.5">
          {DAYS_OF_WEEK.map((day) => {
            const active = weekdays.includes(day.value)
            return (
              <button
                key={day.value}
                type="button"
                onClick={() => toggleWeekday(day.value)}
                title={day.label}
                className={`w-7 h-7 rounded-full text-small font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'bg-clear text-accent border-control'
                    : 'text-text-3 border-edge hover:border-control'
                }`}
              >
                {day.short}
              </button>
            )
          })}
        </div>
      </div>

      {/* Date range */}
      <div className="flex items-center justify-between">
        <label className="text-small text-text-2">Restrict to date range</label>
        <Switch
          checked={enableDateRange}
          onCheckedChange={(v) => onChange('enableDateRange', v)}
        />
      </div>
      {enableDateRange && (
        <div className="flex items-center gap-2 pl-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => onChange('startDate', e.target.value)}
            className="bg-frost border border-edge rounded-check px-2 py-1 text-small text-text"
          />
          <span className="text-text-3 text-small">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onChange('endDate', e.target.value)}
            className="bg-frost border border-edge rounded-check px-2 py-1 text-small text-text"
          />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Webhook Trigger
// ---------------------------------------------------------------------------

export function WebhookTriggerConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-text-3 text-small mb-2">
        <Globe className="w-3.5 h-3.5" />
        <span>Webhook configuration</span>
      </div>

      <div>
        <label className="text-small font-medium text-text-2 mb-1 block">
          Path
        </label>
        <ExpressionInput
          value={(config.path as string) || '/webhook'}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="/webhook"
        />
        <p className="text-small text-text-3 mt-1">
          URL path that will trigger this workflow
        </p>
      </div>

      <div>
        <label className="text-small font-medium text-text-2 mb-1 block">
          Method
        </label>
        <Select
          value={(config.method as string) || 'POST'}
          onValueChange={(v) => onChange('method', v)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="GET">GET</SelectItem>
            <SelectItem value="POST">POST</SelectItem>
            <SelectItem value="PUT">PUT</SelectItem>
            <SelectItem value="DELETE">DELETE</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <p className="text-small text-text-3">
        Turn the server on and choose its port on the <strong>Webhooks</strong> page.
      </p>

      {/* -------- Response mode: reply with result or ack-and-run -------- */}
      <div className="pt-1 border-t border-line pt-3">
        <label className="text-small font-medium text-text-2 mb-1 block">
          Response
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {([
            { v: 'immediate', title: 'Fire & forget', desc: 'Returns {received:true} instantly; runs in background.' },
            { v: 'await-result', title: 'Return result', desc: 'Holds the connection until the workflow finishes; returns the chosen node\u2019s output. Perfect for phone shortcuts.' },
          ] as const).map((opt) => {
            const active = ((config.responseMode as string) || 'immediate') === opt.v
            return (
              <button
                key={opt.v}
                type="button"
                onClick={() => onChange('responseMode', opt.v)}
                className={`text-left rounded-small border px-2.5 py-2 text-small transition-colors ${
                  active
                    ? 'border-control bg-clear text-text'
                    : 'border-edge bg-hover text-text-2 hover:bg-hover'
                }`}
              >
                <div className="font-medium">{opt.title}</div>
                <div className="text-small text-text-3 mt-0.5">{opt.desc}</div>
              </button>
            )
          })}
        </div>
      </div>

      {((config.responseMode as string) || 'immediate') === 'await-result' && (
        <div className="ml-2 pl-3 border-l border-control space-y-3">
          <div>
            <label className="text-small font-medium text-text-2 mb-1 block">
              Respond with this node's output
            </label>
            <Input
              value={(config.responseNodeId as string) ?? ''}
              onChange={(e) => onChange('responseNodeId', e.target.value)}
              placeholder="e.g. http-request-1 (leave blank to return all node outputs)"
            />
            <p className="text-small text-text-3 mt-1">
              Tip: right-click any node in the canvas and choose <em>Copy Node ID</em> to paste here.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-small font-medium text-text-2 mb-1 block">
                Timeout (seconds)
              </label>
              <Input
                type="number"
                min={1}
                max={120}
                value={Math.round(((config.responseTimeoutMs as number) ?? 30000) / 1000)}
                onChange={(e) => onChange('responseTimeoutMs', (parseInt(e.target.value) || 30) * 1000)}
              />
            </div>
            <div>
              <label className="text-small font-medium text-text-2 mb-1 block">
                Content type
              </label>
              <Select
                value={(config.responseContentType as string) || 'json'}
                onValueChange={(v) => onChange('responseContentType', v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="json">JSON</SelectItem>
                  <SelectItem value="text">Plain text</SelectItem>
                  <SelectItem value="html">HTML</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Listens on: {(config.method as string) || 'POST'} /{((config.path as string) || '/webhook').replace(/^\//, '')}
        {((config.responseMode as string) || 'immediate') === 'await-result' && (
          <span className="ml-1 text-accent">
            · replies with {(config.responseNodeId as string) ? `output of "${config.responseNodeId}"` : 'all node outputs'}
          </span>
        )}
      </div>

      <FiringConditions config={config} onChange={onChange} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Manual Trigger
// ---------------------------------------------------------------------------

export function ManualTriggerConfig(_props: ConfigProps) {
  return (
    <div className="flex flex-col items-center gap-4 py-6">
      <div className="flex items-center justify-center w-12 h-12 rounded-full bg-clear border border-control">
        <Play className="w-5 h-5 text-accent" />
      </div>

      <div className="text-center space-y-1.5">
        <p className="text-note font-medium text-text">
          Manual trigger
        </p>
        <p className="text-small text-text-3 max-w-[220px]">
          Click the Play button or press Space to start this workflow.
        </p>
      </div>

      <div className="flex items-center gap-1.5 mt-1">
        <kbd className="px-2 py-0.5 rounded-check bg-frost text-small font-mono text-text-2 border border-edge">
          Space
        </kbd>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Clipboard-change Trigger
// ---------------------------------------------------------------------------

export function ClipboardChangeTriggerConfig({ config, onChange }: ConfigProps) {
  const minLength = Number(config.minLength ?? 0)
  const contains = String(config.contains ?? '')
  const matchType = String(config.matchType ?? 'any') as 'any' | 'contains' | 'regex'
  const mimeType = String(config.mimeType ?? 'any') as 'text' | 'image' | 'html' | 'rtf' | 'any'

  const [clipboardPreview, setClipboardPreview] = useState<string | null>(null)
  const [clipboardError, setClipboardError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const read = async () => {
      try {
        if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
          setClipboardError('Clipboard read unavailable')
          return
        }
        const text = await navigator.clipboard.readText()
        if (!cancelled) {
          setClipboardPreview(text)
          setClipboardError(null)
        }
      } catch {
        if (!cancelled) setClipboardError('Permission required to read clipboard')
      }
    }
    read()
    return () => { cancelled = true }
  }, [])

  const matchesCurrent = (() => {
    if (clipboardPreview === null) return null
    if (clipboardPreview.length < minLength) return false
    if (matchType === 'any') return true
    if (matchType === 'contains') return !contains || clipboardPreview.includes(contains)
    if (matchType === 'regex') {
      if (!contains) return true
      try { return new RegExp(contains).test(clipboardPreview) } catch { return false }
    }
    return false
  })()

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-text-3 text-small mb-2">
        <Clipboard className="w-3.5 h-3.5" />
        <span>Clipboard watcher configuration</span>
      </div>

      {/* Live clipboard preview */}
      <div>
        <label className="text-small font-medium text-text-2 mb-1 flex items-center justify-between">
          <span>Current clipboard</span>
          {matchesCurrent !== null && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-small font-medium ${
                matchesCurrent
                  ? 'border border-edge text-ok'
                  : 'border border-danger text-danger'
              }`}
            >
              {matchesCurrent ? '✓ matches' : '✗ doesn\'t match'}
            </span>
          )}
        </label>
        <div className="rounded-small bg-frost border border-edge px-2.5 py-1.5 text-small font-mono text-text-3 max-h-20 overflow-auto whitespace-pre-wrap break-all">
          {clipboardError
            ? <em className="text-text-3">{clipboardError}</em>
            : clipboardPreview === null
              ? <em className="text-text-3">Reading…</em>
              : clipboardPreview === ''
                ? <em className="text-text-3">(empty)</em>
                : clipboardPreview.length > 200 ? `${clipboardPreview.slice(0, 200)}…` : clipboardPreview}
        </div>
      </div>

      <div>
        <label className="text-small font-medium text-text-2 mb-1 block">
          Content type
        </label>
        <Select value={mimeType} onValueChange={(v) => onChange('mimeType', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Any</SelectItem>
            <SelectItem value="text">Plain text</SelectItem>
            <SelectItem value="image">Image</SelectItem>
            <SelectItem value="html">HTML</SelectItem>
            <SelectItem value="rtf">Rich text (RTF)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <label className="text-small font-medium text-text-2 mb-1 block">
          Minimum length
        </label>
        <Input
          type="number"
          min={0}
          value={minLength}
          onChange={(e) => onChange('minLength', Math.max(0, Number(e.target.value) || 0))}
          placeholder="0"
        />
        <p className="text-small text-text-3 mt-1">
          Only fire when the clipboard text is at least this many characters.
        </p>
      </div>

      <div>
        <label className="text-small font-medium text-text-2 mb-1 block">
          Match type
        </label>
        <Select value={matchType} onValueChange={(v) => onChange('matchType', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Any change</SelectItem>
            <SelectItem value="contains">Contains substring</SelectItem>
            <SelectItem value="regex">Regex match</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {matchType !== 'any' && (
        <div>
          <label className="text-small font-medium text-text-2 mb-1 block">
            {matchType === 'regex' ? 'Regex pattern' : 'Substring'}
          </label>
          <ExpressionInput
            value={contains}
            onChange={(e) => onChange('contains', e.target.value)}
            placeholder={matchType === 'regex' ? '^https?://' : 'text to look for'}
          />
        </div>
      )}

      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Downstream nodes receive <code>{'{{clipboard_text}}'}</code>, <code>{'{{clipboard_length}}'}</code>, <code>{'{{clipboard_timestamp}}'}</code>, <code>{'{{mimeType}}'}</code>, <code>{'{{previousValue}}'}</code>, <code>{'{{lengthDelta}}'}</code> as workflow variables.
      </div>
    </div>
  )
}
