// ---------------------------------------------------------------------------
// FrostDeck  -  Advanced Data node config forms
// (regex-extract, date-time, math-expression)
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import {
  Input,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Textarea,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'
import { parseAnyDate } from '@/lib/nl-date-parser'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Pill button (reusable)
// ---------------------------------------------------------------------------

function Pill({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="px-2 py-0.5 rounded-full text-small bg-clear text-accent hover:bg-hover transition-colors"
      onClick={onClick}
    >
      {label}
    </button>
  )
}

// ---------------------------------------------------------------------------
// RegexExtractConfig
// ---------------------------------------------------------------------------

const REGEX_PRESETS: { label: string; pattern: string; flags: string }[] = [
  { label: '\\d+ (numbers)', pattern: '\\d+', flags: 'g' },
  { label: '[a-zA-Z]+ (words)', pattern: '[a-zA-Z]+', flags: 'g' },
  { label: 'https?://\\S+ (URLs)', pattern: 'https?://\\S+', flags: 'g' },
  { label: '[\\w.]+@[\\w.]+ (emails)', pattern: '[\\w.]+@[\\w.]+', flags: 'g' },
]

const REGEX_MODES = [
  { value: 'match', label: 'Match' },
  { value: 'extract-groups', label: 'Extract groups' },
  { value: 'replace', label: 'Replace' },
] as const

type RegexMode = typeof REGEX_MODES[number]['value']

// Highlights the first `limit` regex matches within `sample` using inline
// green-on-yellow spans. Only used for the live playground preview.
function renderMatchedSpans(sample: string, regex: RegExp, limit = 3) {
  const flagsWithG = regex.flags.includes('g') ? regex.flags : regex.flags + 'g'
  const matcher = new RegExp(regex.source, flagsWithG)
  const parts: Array<{ text: string; match: boolean }> = []
  let cursor = 0
  let m: RegExpExecArray | null
  let count = 0
  while ((m = matcher.exec(sample)) !== null && count < limit) {
    if (m.index > cursor) parts.push({ text: sample.slice(cursor, m.index), match: false })
    parts.push({ text: m[0], match: true })
    cursor = m.index + m[0].length
    count++
    if (m[0].length === 0) matcher.lastIndex++ // guard against zero-width match infinite loop
  }
  if (cursor < sample.length) parts.push({ text: sample.slice(cursor), match: false })
  return { parts, count }
}

export function RegexExtractConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const pattern = (config.pattern as string) ?? ''
  const flags = (config.flags as string) ?? 'g'
  const sample = (config.sampleInput as string) ?? ''
  const mode = ((config.mode as RegexMode) ?? 'match') as RegexMode
  const replacement = (config.replacement as string) ?? ''

  // Validate regex; return { regex, error }. Pulls triple-duty for the
  // pattern-warning chip, the live highlight renderer, and the replace preview.
  const { regex, regexError } = useMemo(() => {
    if (!pattern) return { regex: null as RegExp | null, regexError: null as string | null }
    try {
      return { regex: new RegExp(pattern, flags), regexError: null }
    } catch (err) {
      return { regex: null, regexError: (err as Error).message }
    }
  }, [pattern, flags])

  const highlight = useMemo(() => {
    if (!regex || !sample) return null
    try {
      return renderMatchedSpans(sample, regex, 3)
    } catch {
      return null
    }
  }, [regex, sample])

  const replacePreview = useMemo(() => {
    if (mode !== 'replace' || !regex || !sample) return null
    try {
      return sample.replace(regex, replacement)
    } catch {
      return null
    }
  }, [mode, regex, sample, replacement])

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{variable}} or text to search"
      />

      <div className="flex flex-col gap-1">
        <ExpressionInput
          label="Pattern"
          value={pattern}
          onChange={(e) => onChange('pattern', e.target.value)}
          placeholder="(\\d+)-(\\w+) or {{pattern}}"
          className="font-mono text-note"
        />
        {regexError && (
          <span className="inline-flex items-center self-start gap-1 rounded-full text-danger border border-danger px-2 py-0.5 text-small mt-1">
            Invalid pattern: {regexError}
          </span>
        )}
      </div>

      <ExpressionInput
        label="Flags"
        value={flags}
        onChange={(e) => onChange('flags', e.target.value)}
        placeholder="g, i, m, or {{flags}}"
        className="font-mono text-note"
      />

      {/* Mode selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Mode
        </label>
        <div className="flex gap-1.5">
          {REGEX_MODES.map((m) => {
            const active = mode === m.value
            return (
              <button
                key={m.value}
                type="button"
                onClick={() => onChange('mode', m.value)}
                className={`flex-1 px-2.5 py-1.5 rounded-check text-small font-medium border transition-all cursor-pointer ${
                  active
                    ? 'bg-clear text-accent border-control'
                    : 'bg-transparent text-text-3 border-edge hover:border-control'
                }`}
              >
                {m.label}
              </button>
            )
          })}
        </div>
      </div>

      {mode === 'replace' && (
        <ExpressionInput
          label="Replacement"
          value={replacement}
          onChange={(e) => onChange('replacement', e.target.value)}
          placeholder="replacement text (supports $1, $2 backreferences)"
          className="font-mono text-note"
        />
      )}

      {/* Live sample-playground textarea */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Sample input
        </label>
        <Textarea
          value={sample}
          onChange={(e) => onChange('sampleInput', e.target.value)}
          placeholder="Paste sample text here to preview matches…"
          rows={3}
          className="text-small font-mono resize-none"
        />
      </div>

      {/* Inline match/replace preview */}
      {highlight && (
        <div className="rounded-control bg-frost border border-edge px-3 py-2 text-small font-mono whitespace-pre-wrap break-words">
          <div className="text-small text-text-3 mb-1">
            {highlight.count} match{highlight.count === 1 ? '' : 'es'} (showing first 3)
          </div>
          {highlight.parts.map((p, i) =>
            p.match ? (
              <span
                key={i}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--fr-warn) 35%, transparent)',
                  color: 'var(--fr-ok)',
                  padding: '0 2px',
                  borderRadius: 2,
                }}
              >
                {p.text}
              </span>
            ) : (
              <span key={i}>{p.text}</span>
            ),
          )}
        </div>
      )}

      {mode === 'replace' && replacePreview !== null && (
        <div className="rounded-control bg-frost border border-edge px-3 py-2 text-small font-mono whitespace-pre-wrap break-words">
          <div className="text-small text-text-3 mb-1">Replaced output</div>
          {replacePreview}
        </div>
      )}

      <p className="text-small text-text-3 leading-relaxed -mt-2">
        Use capture groups () to extract specific parts. Named groups (?&lt;name&gt;...) are supported.
      </p>

      {/* Common pattern presets */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Common patterns
        </label>
        <div className="flex flex-wrap gap-1.5">
          {REGEX_PRESETS.map((preset) => (
            <Pill
              key={preset.pattern}
              label={preset.label}
              onClick={() => {
                onChange('pattern', preset.pattern)
                onChange('flags', preset.flags)
              }}
            />
          ))}
        </div>
        <p className="text-small text-text-3 mt-0.5">
          Click a pattern to insert it into the Pattern field
        </p>
      </div>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p className="font-mono">
          /{pattern || '...'}/{flags}
          {!regexError && pattern ? ' \u2714' : ''}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// DateTimeConfig
// ---------------------------------------------------------------------------

const DATE_OPERATIONS = [
  { value: 'now', label: 'Current Date/Time' },
  { value: 'format', label: 'Format date' },
  { value: 'parse', label: 'Parse date' },
  { value: 'add', label: 'Add time' },
  { value: 'subtract', label: 'Subtract time' },
]

const TIME_UNITS = [
  { value: 'milliseconds', label: 'Milliseconds' },
  { value: 'seconds', label: 'Seconds' },
  { value: 'minutes', label: 'Minutes' },
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
  { value: 'weeks', label: 'Weeks' },
]

const FORMAT_PRESETS: { label: string; format: string }[] = [
  { label: 'ISO 8601', format: 'YYYY-MM-DDTHH:mm:ssZ' },
  { label: 'US date', format: 'MM/DD/YYYY' },
  { label: 'EU date', format: 'DD/MM/YYYY' },
  { label: 'Time only', format: 'HH:mm:ss' },
]

function formatPreview(date: Date, tz: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: tz || undefined,
      timeZoneName: 'short',
    }).format(date)
  } catch {
    return date.toISOString()
  }
}

export function DateTimeConfig({ config, onChange }: ConfigProps) {
  const operation = (config.operation as string) ?? 'now'
  const format = (config.format as string) ?? 'YYYY-MM-DD HH:mm:ss'
  const input = (config.input as string) ?? ''
  const amount = (config.amount as number) ?? 0
  const unit = (config.unit as string) ?? 'hours'
  const timezone = (config.timezone as string) ?? ''

  const needsInput = ['format', 'parse', 'add', 'subtract'].includes(operation)
  const needsAmount = ['add', 'subtract'].includes(operation)
  const needsFormat = ['now', 'format', 'add', 'subtract'].includes(operation)

  const opLabel = DATE_OPERATIONS.find((o) => o.value === operation)?.label ?? operation

  // Live preview: try natural-language parse first, fall back to `new Date`.
  // Returns null when the input is empty/invalid so we can suppress the line.
  const nlPreview = useMemo(() => {
    if (!needsInput) return { date: new Date(), label: 'Now' }
    if (!input) return null
    const parsed = parseAnyDate(input)
    if (!parsed) return null
    return { date: parsed, label: formatPreview(parsed, timezone) }
  }, [needsInput, input, timezone])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Operation
        </label>
        <Select value={operation} onValueChange={(v) => onChange('operation', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DATE_OPERATIONS.map((op) => (
              <SelectItem key={op.value} value={op.value}>
                {op.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {needsInput && (
        <>
          <ExpressionInput
            label="Input date"
            value={input}
            onChange={(e) => onChange('input', e.target.value)}
            placeholder='"3 days ago", "next Friday", "tomorrow at 9am", or ISO date'
          />
          <p className="text-small text-text-3 leading-relaxed -mt-2">
            Accepts natural language ("in 2 hours", "yesterday") or ISO 8601.
          </p>
        </>
      )}

      {needsFormat && (
        <>
          <ExpressionInput
            label="Output format"
            value={format}
            onChange={(e) => onChange('format', e.target.value)}
            placeholder="YYYY-MM-DD HH:mm:ss or {{format}}"
            className="font-mono text-note"
          />

          {/* Format presets */}
          <div className="flex flex-wrap gap-1.5 -mt-2">
            {FORMAT_PRESETS.map((preset) => (
              <Pill
                key={preset.label}
                label={preset.label}
                onClick={() => onChange('format', preset.format)}
              />
            ))}
          </div>

          {/* Token reference */}
          <div className="mt-1 rounded-small bg-hover px-3 py-2 text-small text-text-3">
            <p className="font-semibold mb-1">Format tokens</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-small">
              <span>YYYY &ndash; Year (2024)</span>
              <span>YY &ndash; Year (24)</span>
              <span>MM &ndash; Month (01-12)</span>
              <span>DD &ndash; Day (01-31)</span>
              <span>HH &ndash; Hour 24h (00-23)</span>
              <span>hh &ndash; Hour 12h (01-12)</span>
              <span>mm &ndash; Minutes (00-59)</span>
              <span>ss &ndash; Seconds (00-59)</span>
              <span>SSS &ndash; Milliseconds</span>
              <span>A / a &ndash; AM/PM</span>
              <span>Z &ndash; Timezone offset</span>
              <span>X &ndash; Unix timestamp</span>
            </div>
          </div>
        </>
      )}

      {needsAmount && (
        <div className="grid grid-cols-2 gap-2">
          <Input
            label="Amount"
            type="number"
            value={String(amount)}
            onChange={(e) => onChange('amount', Number(e.target.value))}
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-note font-medium text-text-2">
              Unit
            </label>
            <Select value={unit} onValueChange={(v) => onChange('unit', v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIME_UNITS.map((u) => (
                  <SelectItem key={u.value} value={u.value}>
                    {u.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Formatted live preview */}
      {nlPreview && (
        <div className="rounded-control bg-frost border border-edge px-3 py-2">
          <p className="text-small text-text-2">
            <span className="text-text-3">Formatted: </span>
            {nlPreview.label}
          </p>
        </div>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          {opLabel}
          {needsInput ? ` "${input || '...'}"` : ''}
          {needsAmount ? ` ${operation === 'subtract' ? '-' : '+'}${amount} ${unit}` : ''}
          {needsFormat ? ` \u2192 ${format}` : ''}
          {timezone ? ` [${timezone}]` : ''}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// MathExpressionConfig
// ---------------------------------------------------------------------------

const MATH_PRESETS: { label: string; expression: string }[] = [
  { label: '{{price}} * 1.08', expression: '{{price}} * 1.08' },
  { label: 'Math.round({{value}})', expression: 'Math.round({{value}})' },
  { label: '{{total}} / {{count}}', expression: '{{total}} / {{count}}' },
]

export function MathExpressionConfig({ config, onChange }: ConfigProps) {
  const expression = (config.expression as string) ?? ''

  // NOTE: Variable autocomplete (trigger on "{{") would surface the current
  // workflow's variable names in a dropdown. The ConfigProps contract only
  // exposes `config` and `onChange` — workflow-wide variable context is not
  // plumbed through to this form, so the enhancement is deferred until
  // upstream wiring (e.g. via a WorkflowContext provider) is available.

  return (
    <div className="flex flex-col gap-4">
      <ExpressionTextarea
        label="Expression"
        value={expression}
        onChange={(e) => onChange('expression', e.target.value)}
        placeholder="(10 + 20) * 3 / 2"
        className="min-h-[60px] font-mono text-note"
        autoResize
      />

      {/* Operator & function reference */}
      <div className="mt-1 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p className="font-semibold mb-1">Operators</p>
        <p className="font-mono text-small">
          + &nbsp; - &nbsp; * &nbsp; / &nbsp; % (modulo) &nbsp; ** (power)
        </p>
        <p className="font-semibold mb-1 mt-2">Functions</p>
        <p className="font-mono text-small leading-relaxed">
          Math.abs, ceil, floor, round, sqrt, pow, min, max, sin, cos, tan, log, log2, log10
        </p>
        <p className="font-semibold mb-1 mt-2">Constants</p>
        <p className="font-mono text-small">
          Math.PI &nbsp; Math.E &nbsp; Math.random()
        </p>
      </div>

      <p className="text-small text-text-3 mt-0.5">
        Use {'{{variables}}'} for dynamic values.
      </p>

      {/* Example presets */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Examples
        </label>
        <div className="flex flex-wrap gap-1.5">
          {MATH_PRESETS.map((preset) => (
            <Pill
              key={preset.label}
              label={preset.label}
              onClick={() => onChange('expression', preset.expression)}
            />
          ))}
        </div>
      </div>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p className="font-mono">
          = {expression || '...'}
        </p>
      </div>
    </div>
  )
}
