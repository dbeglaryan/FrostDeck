// ---------------------------------------------------------------------------
// FrostDeck  -  Utility Node Config Components
// ---------------------------------------------------------------------------
// base64 | json-path | generate-uuid | web-scrape
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import { Input, Textarea } from '@/components/ui'

type ConfigProps = {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Dot-path + simple JSONPath-prefix extractor. Mirrors the runtime helper in
// `utility-executor.ts` so the editor preview matches execution behaviour.
// ---------------------------------------------------------------------------

function extractByPath(obj: unknown, rawPath: string): unknown {
  const normalized = rawPath.replace(/^\$\.?/, '').replace(/\[(\d+)\]/g, '.$1')
  const keys = normalized.split('.').filter(Boolean)
  let current: unknown = obj
  for (const key of keys) {
    if (current === null || current === undefined) return undefined
    if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[key]
    } else {
      return undefined
    }
  }
  return current
}

// ---------------------------------------------------------------------------
// Base64
// ---------------------------------------------------------------------------

export function Base64Config({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          Operation
        </label>
        <div className="flex gap-2">
          {(['encode', 'decode'] as const).map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => onChange('operation', op)}
              className={`flex-1 py-1.5 rounded-control text-small font-medium border transition-colors ${
                (config.operation ?? 'encode') === op
                  ? 'bg-clear border-control text-accent'
                  : 'border-edge text-text-3 hover:border-control'
              }`}
            >
              {op.charAt(0).toUpperCase() + op.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          Input
        </label>
        <Textarea
          value={String(config.input ?? '')}
          onChange={(e) => onChange('input', e.target.value)}
          placeholder={config.operation === 'decode'
            ? 'Base64-encoded string to decode…'
            : 'Text to encode as Base64…'}
          rows={3}
          className="text-small font-mono resize-none"
        />
        <p className="mt-1 text-small text-text-3">
          Supports <code className="font-mono">{'{{variables}}'}</code> and expressions.
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// JSON Path
// ---------------------------------------------------------------------------

export function JsonPathConfig({ config, onChange }: ConfigProps) {
  const path = String(config.path ?? '')
  const data = String(config.data ?? '')
  const sampleJson = String(config.sampleJson ?? '')

  // Live resolution: parse `sampleJson` (falling back to `data` if sample is
  // empty and data already looks like JSON) and drill via `extractByPath`.
  // Any parse/path error surfaces inline rather than blowing up the form.
  const preview = useMemo(() => {
    const source = sampleJson || (data.trim().startsWith('{') || data.trim().startsWith('[') ? data : '')
    if (!source || !path) return null
    try {
      const parsed = JSON.parse(source)
      const value = extractByPath(parsed, path)
      return {
        ok: true as const,
        value,
        text: value === undefined ? '(not found)' : JSON.stringify(value, null, 2),
      }
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) }
    }
  }, [path, data, sampleJson])

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          Sample JSON <span className="text-text-3">(for preview)</span>
        </label>
        <Textarea
          value={sampleJson}
          onChange={(e) => onChange('sampleJson', e.target.value)}
          placeholder='{"users": [{"name": "Alice"}]}'
          rows={4}
          className="text-small font-mono resize-none"
        />
        <p className="mt-1 text-small text-text-3">
          Paste JSON here to live-preview how your path resolves. Not used at runtime.
        </p>
      </div>

      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          Path expression
        </label>
        <Input
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="$.users[0].name  or  data.items[2].id"
          className="text-small font-mono"
        />
        <p className="mt-1 text-small text-text-3">
          Supports dot notation (<code className="font-mono">a.b.c</code>) and bracket index (<code className="font-mono">[0]</code>). JSONPath <code className="font-mono">$.</code> prefix is optional.
        </p>
      </div>

      {preview && (
        <div>
          <label className="block text-small font-medium text-text-2 mb-1">
            Preview
          </label>
          {preview.ok ? (
            <pre
              className="rounded-control bg-frost border border-edge px-3 py-2 text-small font-mono overflow-auto"
              style={{ maxHeight: 200 }}
            >
              {preview.text}
            </pre>
          ) : (
            <p className="text-small text-danger">{preview.error}</p>
          )}
        </div>
      )}

      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          Data (JSON string or expression)
        </label>
        <Textarea
          value={data}
          onChange={(e) => onChange('data', e.target.value)}
          placeholder='{"users": [{"name": "Alice"}]}  or  {{httpRequest.body}}'
          rows={3}
          className="text-small font-mono resize-none"
        />
      </div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(config.required)}
          onChange={(e) => onChange('required', e.target.checked)}
          className="rounded"
        />
        <span className="text-small text-text-2">
          Fail if path not found
        </span>
      </label>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Generate UUID
// ---------------------------------------------------------------------------

export function GenerateUuidConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          Count
        </label>
        <Input
          type="number"
          value={String(config.count ?? '1')}
          onChange={(e) => onChange('count', parseInt(e.target.value, 10) || 1)}
          min={1}
          max={100}
          className="text-small"
        />
        <p className="mt-1 text-small text-text-3">
          Generates 1–100 RFC-4122 v4 UUIDs. The first is available as <code className="font-mono">{'{{generateUuid.uuid}}'}</code>, all as <code className="font-mono">{'{{generateUuid.uuids}}'}</code>.
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Web Scrape
// ---------------------------------------------------------------------------

export function WebScrapeConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          URL <span className="text-danger">*</span>
        </label>
        <Input
          value={String(config.url ?? '')}
          onChange={(e) => onChange('url', e.target.value)}
          placeholder="https://example.com/page"
          className="text-small"
        />
      </div>
      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          Return format
        </label>
        <div className="flex gap-2">
          {(['text', 'html', 'json'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => onChange('returnFormat', fmt)}
              className={`flex-1 py-1.5 rounded-control text-small font-medium border transition-colors ${
                (config.returnFormat ?? 'text') === fmt
                  ? 'bg-clear border-control text-accent'
                  : 'border-edge text-text-3 hover:border-control'
              }`}
            >
              {fmt.toUpperCase()}
            </button>
          ))}
        </div>
        <p className="mt-1 text-small text-text-3">
          <strong>TEXT</strong> strips HTML tags. <strong>HTML</strong> returns raw source. <strong>JSON</strong> parses a JSON API response.
        </p>
      </div>
      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          CSS selector <span className="text-text-3">(optional)</span>
        </label>
        <Input
          value={String(config.selector ?? '')}
          onChange={(e) => onChange('selector', e.target.value)}
          placeholder="article  or  main  or  h1"
          className="text-small font-mono"
        />
        <p className="mt-1 text-small text-text-3">
          Extract content from a specific HTML tag. Only simple tag names supported (e.g. <code className="font-mono">article</code>, <code className="font-mono">main</code>).
        </p>
      </div>
      <div>
        <label className="block text-small font-medium text-text-2 mb-1">
          Timeout (ms)
        </label>
        <Input
          type="number"
          value={String(config.timeoutMs ?? '15000')}
          onChange={(e) => onChange('timeoutMs', parseInt(e.target.value, 10) || 15000)}
          min={5000}
          max={60000}
          step={1000}
          className="text-small"
        />
      </div>
    </div>
  )
}
