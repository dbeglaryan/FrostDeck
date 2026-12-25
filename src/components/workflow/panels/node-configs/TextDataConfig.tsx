// ---------------------------------------------------------------------------
// FrostDeck  -  Text / Data Processing node config forms
// (text-case-convert, text-split, text-replace, url-encode-decode,
//  hash-generate, array-operations, object-operations, type-converter,
//  data-validator, csv-write)
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import { Plus, X, ArrowRight, Hash, Braces, Type, List } from 'lucide-react'
import {
  Input,
  Button,
  Switch,
  Slider,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Preview box  (reusable)
// ---------------------------------------------------------------------------

function PreviewBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control bg-frost border border-edge px-3 py-2">
      <div className="text-small text-text-3 font-mono break-all">
        {children}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Section label  (reusable)
// ---------------------------------------------------------------------------

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="text-note font-medium text-text-2">
      {children}
    </label>
  )
}

// ---------------------------------------------------------------------------
// 1. TextCaseConvertConfig
// ---------------------------------------------------------------------------

const CASE_OPERATIONS = [
  { value: 'uppercase', label: 'UPPERCASE' },
  { value: 'lowercase', label: 'lowercase' },
  { value: 'camelCase', label: 'camelCase' },
  { value: 'snake_case', label: 'snake_case' },
  { value: 'kebab-case', label: 'kebab-case' },
  { value: 'PascalCase', label: 'PascalCase' },
  { value: 'title-case', label: 'Title Case' },
]

function previewCaseConvert(input: string, op: string): string {
  if (!input) return '...'
  switch (op) {
    case 'uppercase':
      return input.toUpperCase()
    case 'lowercase':
      return input.toLowerCase()
    case 'camelCase':
      return input
        .toLowerCase()
        .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
    case 'snake_case':
      return input
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .replace(/[\s-]+/g, '_')
        .toLowerCase()
    case 'kebab-case':
      return input
        .replace(/([a-z])([A-Z])/g, '$1-$2')
        .replace(/[\s_]+/g, '-')
        .toLowerCase()
    case 'PascalCase':
      return input
        .toLowerCase()
        .replace(/(^|[^a-zA-Z0-9])(.)/g, (_, _sep, c) => c.toUpperCase())
    case 'title-case':
      return input.replace(/\b\w/g, (c) => c.toUpperCase())
    default:
      return input
  }
}

export function TextCaseConvertConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const operation = (config.operation as string) ?? 'uppercase'
  const outputVariable = (config.outputVariable as string) ?? ''

  const preview = useMemo(() => previewCaseConvert(input, operation), [input, operation])
  const opLabel = CASE_OPERATIONS.find((o) => o.value === operation)?.label ?? operation

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <SectionLabel>Operation</SectionLabel>
        <Select value={operation} onValueChange={(v) => onChange('operation', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CASE_OPERATIONS.map((op) => (
              <SelectItem key={op.value} value={op.value}>
                {op.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{variable}} or text to convert"
      />

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="result"
      />

      {/* Live preview */}
      <PreviewBox>
        <div className="flex items-center gap-2">
          <Type className="w-3 h-3 shrink-0 text-accent" />
          <span className="text-text-3">{opLabel}:</span>
          <span>{preview}</span>
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 2. TextSplitConfig
// ---------------------------------------------------------------------------

const SPLIT_MODES = [
  { value: 'delimiter', label: 'Delimiter' },
  { value: 'regex', label: 'Regex' },
  { value: 'newline', label: 'Newlines' },
  { value: 'chars', label: 'Characters' },
]

export function TextSplitConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const mode = (config.mode as string) ?? 'delimiter'
  const delimiter = (config.delimiter as string) ?? ','
  const regex = (config.regex as string) ?? ''
  const limit = (config.limit as number) ?? 0
  const outputVariable = (config.outputVariable as string) ?? ''

  const splitPreview = useMemo(() => {
    if (!input) return ['...']
    try {
      let parts: string[]
      switch (mode) {
        case 'regex':
          parts = regex ? input.split(new RegExp(regex)) : [input]
          break
        case 'newline':
          parts = input.split(/\r?\n/)
          break
        case 'chars':
          parts = input.split('')
          break
        default:
          parts = input.split(delimiter || ',')
      }
      if (limit > 0) parts = parts.slice(0, limit)
      return parts
    } catch {
      return ['(invalid regex)']
    }
  }, [input, mode, delimiter, regex, limit])

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{variable}} or text to split"
      />

      <div className="flex flex-col gap-1.5">
        <SectionLabel>Split mode</SectionLabel>
        <div className="flex flex-wrap gap-1.5">
          {SPLIT_MODES.map((m) => {
            const active = mode === m.value
            return (
              <button
                key={m.value}
                type="button"
                onClick={() => onChange('mode', m.value)}
                className={`
                  px-2.5 py-1 rounded-check text-small font-medium border transition-all cursor-pointer
 ${active
                    ? 'text-text-2 border-edge'
                    : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
              >
                {m.label}
              </button>
            )
          })}
        </div>
      </div>

      {mode === 'delimiter' && (
        <Input
          label="Delimiter"
          value={delimiter}
          onChange={(e) => onChange('delimiter', e.target.value)}
          placeholder=","
          className="font-mono text-note"
        />
      )}

      {mode === 'regex' && (
        <Input
          label="Regex pattern"
          value={regex}
          onChange={(e) => onChange('regex', e.target.value)}
          placeholder="\\s+"
          className="font-mono text-note"
        />
      )}

      <Input
        label="Limit (0 = no limit)"
        type="number"
        min={0}
        value={String(limit)}
        onChange={(e) => onChange('limit', e.target.value === '' ? 0 : Number(e.target.value))}
      />

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="parts"
      />

      {/* Preview */}
      <PreviewBox>
        <div className="flex flex-col gap-1">
          <span className="text-small text-text-3">
            Result ({splitPreview.length} items):
          </span>
          <span>[{splitPreview.map((s) => `"${s}"`).join(', ')}]</span>
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 3. TextReplaceConfig
// ---------------------------------------------------------------------------

export function TextReplaceConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const find = (config.find as string) ?? ''
  const replaceWith = (config.replaceWith as string) ?? ''
  const useRegex = (config.useRegex as boolean) ?? false
  const globalReplace = (config.globalReplace as boolean) ?? true
  const multiline = (config.multiline as boolean) ?? false
  const outputVariable = (config.outputVariable as string) ?? ''

  const preview = useMemo(() => {
    if (!input || !find) return input || '...'
    try {
      if (useRegex) {
        let flags = globalReplace ? 'g' : ''
        if (multiline) flags += 'm'
        return input.replace(new RegExp(find, flags), replaceWith)
      }
      if (globalReplace) {
        return input.split(find).join(replaceWith)
      }
      return input.replace(find, replaceWith)
    } catch {
      return '(invalid pattern)'
    }
  }, [input, find, replaceWith, useRegex, globalReplace, multiline])

  // Diff-style highlight: build two parallel trees — "before" with matched
  // spans marked red/struck-through and "after" with substitutions marked
  // green. Falls back to a plain dump when the regex/find pattern is empty
  // so the preview stays meaningful even while the user is typing.
  const diffPreview = useMemo(() => {
    if (!input || !find) return null
    try {
      let matcher: RegExp | null = null
      if (useRegex) {
        let flags = globalReplace ? 'g' : ''
        if (multiline) flags += 'm'
        matcher = new RegExp(find, flags)
      } else {
        // Escape the literal string and honour globalReplace via the 'g' flag.
        const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        matcher = new RegExp(escaped, globalReplace ? 'g' : '')
      }

      const beforeParts: Array<{ text: string; match: boolean }> = []
      const afterParts: Array<{ text: string; replaced: boolean }> = []
      let cursor = 0
      let safety = 0
      let m: RegExpExecArray | null
      while ((m = matcher.exec(input)) !== null && safety < 200) {
        safety++
        if (m.index > cursor) {
          beforeParts.push({ text: input.slice(cursor, m.index), match: false })
          afterParts.push({ text: input.slice(cursor, m.index), replaced: false })
        }
        beforeParts.push({ text: m[0], match: true })
        // Use String.replace against just the matched slice so
        // backreferences ($1, $&, etc.) resolve identically to runtime.
        const replacedText = useRegex ? m[0].replace(matcher, replaceWith) : replaceWith
        afterParts.push({ text: replacedText, replaced: true })
        cursor = m.index + m[0].length
        if (m[0].length === 0) matcher.lastIndex++
        if (!matcher.global) break
      }
      if (cursor < input.length) {
        beforeParts.push({ text: input.slice(cursor), match: false })
        afterParts.push({ text: input.slice(cursor), replaced: false })
      }
      return { beforeParts, afterParts }
    } catch {
      return null
    }
  }, [input, find, replaceWith, useRegex, globalReplace, multiline])

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{variable}} or text"
      />

      <Input
        label={useRegex ? 'Pattern (regex)' : 'Find'}
        value={find}
        onChange={(e) => onChange('find', e.target.value)}
        placeholder={useRegex ? '\\d+' : 'text to find'}
        className="font-mono text-note"
      />

      <Input
        label="Replace with"
        value={replaceWith}
        onChange={(e) => onChange('replaceWith', e.target.value)}
        placeholder="replacement text"
      />

      <div className="flex flex-col gap-2 rounded-small bg-frost border border-edge p-3">
        <div className="flex items-center justify-between">
          <span className="text-note text-text-2">
            Replace all (global)
          </span>
          <Switch
            checked={globalReplace}
            onCheckedChange={(v) => onChange('globalReplace', v)}
          />
        </div>
        <details className="mt-1 group">
          <summary className="cursor-pointer text-small text-text-3 hover:text-text-2 list-none flex items-center gap-1.5">
            <span className="inline-block transition-transform group-open:rotate-90">&#9656;</span>
            Advanced
          </summary>
          <div className="flex flex-col gap-2 mt-2">
            <div className="flex items-center justify-between">
              <span className="text-note text-text-2">
                Use regex
              </span>
              <Switch
                checked={useRegex}
                onCheckedChange={(v) => onChange('useRegex', v)}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-note text-text-2">
                Multiline (^/$ match line breaks)
              </span>
              <Switch
                checked={multiline}
                onCheckedChange={(v) => onChange('multiline', v)}
              />
            </div>
          </div>
        </details>
      </div>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="result"
      />

      {/* Diff preview */}
      {diffPreview && (
        <div className="rounded-control bg-frost border border-edge px-3 py-2 text-small font-mono">
          <div className="text-small text-text-3 mb-1">Before</div>
          <pre className="whitespace-pre-wrap break-words m-0">
            {diffPreview.beforeParts.map((p, i) =>
              p.match ? (
                <span
                  key={i}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--fr-danger) 18%, transparent)',
                    color: 'var(--fr-danger)',
                    textDecoration: 'line-through',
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
          </pre>
          <div className="text-small text-text-3 text-center my-1">&#8595;</div>
          <div className="text-small text-text-3 mb-1">After</div>
          <pre className="whitespace-pre-wrap break-words m-0">
            {diffPreview.afterParts.map((p, i) =>
              p.replaced ? (
                <span
                  key={i}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--fr-ok) 18%, transparent)',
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
          </pre>
        </div>
      )}

      {/* Preview */}
      <PreviewBox>
        <div className="flex items-center gap-2">
          <span className="text-text-3">Result:</span>
          <span>{preview}</span>
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 4. UrlEncodeDecodeConfig
// ---------------------------------------------------------------------------

type EncodingOperation = 'url-encode' | 'url-decode' | 'base64-encode' | 'base64-decode' | 'html-entities-encode' | 'html-entities-decode'

const ENCODING_TABS: { value: string; label: string; ops: { value: EncodingOperation; label: string }[] }[] = [
  {
    value: 'url',
    label: 'URL',
    ops: [
      { value: 'url-encode', label: 'Encode' },
      { value: 'url-decode', label: 'Decode' },
    ],
  },
  {
    value: 'base64',
    label: 'Base64',
    ops: [
      { value: 'base64-encode', label: 'Encode' },
      { value: 'base64-decode', label: 'Decode' },
    ],
  },
  {
    value: 'html',
    label: 'HTML entities',
    ops: [
      { value: 'html-entities-encode', label: 'Encode' },
      { value: 'html-entities-decode', label: 'Decode' },
    ],
  },
]

function previewEncoding(input: string, op: EncodingOperation): string {
  if (!input) return '...'
  try {
    switch (op) {
      case 'url-encode':
        return encodeURIComponent(input)
      case 'url-decode':
        return decodeURIComponent(input)
      case 'base64-encode':
        return btoa(input)
      case 'base64-decode':
        return atob(input)
      case 'html-entities-encode':
        return input.replace(/[&<>"']/g, (c) => {
          const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
          return map[c] ?? c
        })
      case 'html-entities-decode':
        return input
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
      default:
        return input
    }
  } catch {
    return '(invalid input for this operation)'
  }
}

export function UrlEncodeDecodeConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const operation = (config.operation as EncodingOperation) ?? 'url-encode'
  const outputVariable = (config.outputVariable as string) ?? ''

  // Determine which tab group the current operation belongs to
  const activeTabGroup = ENCODING_TABS.find((g) => g.ops.some((o) => o.value === operation))?.value ?? 'url'

  const preview = useMemo(() => previewEncoding(input, operation), [input, operation])

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{variable}} or text to encode/decode"
      />

      <Tabs value={activeTabGroup} onValueChange={(tab) => {
        const group = ENCODING_TABS.find((g) => g.value === tab)
        if (group) onChange('operation', group.ops[0].value)
      }}>
        <SectionLabel>Encoding type</SectionLabel>
        <TabsList className="w-full mt-1.5">
          {ENCODING_TABS.map((g) => (
            <TabsTrigger key={g.value} value={g.value} className="flex-1 text-small">
              {g.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {ENCODING_TABS.map((g) => (
          <TabsContent key={g.value} value={g.value}>
            <div className="flex gap-1.5 mt-1">
              {g.ops.map((op) => {
                const active = operation === op.value
                return (
                  <button
                    key={op.value}
                    type="button"
                    onClick={() => onChange('operation', op.value)}
                    className={`
                      flex-1 px-2.5 py-1.5 rounded-check text-small font-medium border transition-all cursor-pointer
 ${active
                        ? 'bg-clear text-accent border-control'
                        : 'bg-transparent text-text-3 border-edge hover:border-control'
                      }
                    `}
                  >
                    {op.label}
                  </button>
                )
              })}
            </div>
          </TabsContent>
        ))}
      </Tabs>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="encoded"
      />

      {/* Output preview */}
      <PreviewBox>
        <div className="flex flex-col gap-1">
          <span className="text-small text-text-3">Output:</span>
          <span className="break-all">{preview}</span>
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 5. HashGenerateConfig
// ---------------------------------------------------------------------------

const HASH_ALGORITHMS = [
  { value: 'md5', label: 'MD5' },
  { value: 'sha1', label: 'SHA-1' },
  { value: 'sha256', label: 'SHA-256' },
  { value: 'sha512', label: 'SHA-512' },
]

export function HashGenerateConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const algorithm = (config.algorithm as string) ?? 'sha256'
  const outputVariable = (config.outputVariable as string) ?? ''

  const algoLabel = HASH_ALGORITHMS.find((a) => a.value === algorithm)?.label ?? algorithm

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{variable}} or text to hash"
      />

      <div className="flex flex-col gap-1.5">
        <SectionLabel>Algorithm</SectionLabel>
        <div className="flex flex-wrap gap-1.5">
          {HASH_ALGORITHMS.map((a) => {
            const active = algorithm === a.value
            return (
              <button
                key={a.value}
                type="button"
                onClick={() => onChange('algorithm', a.value)}
                className={`
                  px-2.5 py-1 rounded-check text-small font-medium border transition-all cursor-pointer
 ${active
                    ? 'text-text-2 border-edge'
                    : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
              >
                {a.label}
              </button>
            )
          })}
        </div>
      </div>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="hash"
      />

      {/* Preview */}
      <PreviewBox>
        <div className="flex items-center gap-2">
          <Hash className="w-3 h-3 shrink-0 text-text-2" />
          <span className="text-text-3">{algoLabel}:</span>
          <span>{input ? `(computed at runtime)` : '...'}</span>
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 6. ArrayOperationsConfig
// ---------------------------------------------------------------------------

const ARRAY_OPS = [
  { value: 'filter', label: 'Filter' },
  { value: 'sort', label: 'Sort' },
  { value: 'unique', label: 'Unique' },
  { value: 'flatten', label: 'Flatten' },
  { value: 'reverse', label: 'Reverse' },
  { value: 'slice', label: 'Slice' },
  { value: 'group-by', label: 'Group by' },
]

const ARRAY_OPS_WITH_EXPRESSION = ['filter']
const ARRAY_OPS_WITH_KEY = ['sort', 'group-by']
const ARRAY_OPS_WITH_RANGE = ['slice']
const ARRAY_OPS_WITH_DEPTH = ['flatten']

export function ArrayOperationsConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const operation = (config.operation as string) ?? 'filter'
  const expression = (config.expression as string) ?? ''
  const sortKey = (config.sortKey as string) ?? ''
  const sortDirection = (config.sortDirection as string) ?? 'asc'
  const sliceStart = (config.sliceStart as number) ?? 0
  const sliceEnd = (config.sliceEnd as number) ?? 0
  const flattenDepth = (config.flattenDepth as number) ?? 1
  const groupByKey = (config.groupByKey as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''

  const opLabel = ARRAY_OPS.find((o) => o.value === operation)?.label ?? operation

  return (
    <div className="flex flex-col gap-4">
      <ExpressionTextarea
        label="Input (JSON array)"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder={'{{variable}} or [1, 2, 3, ...]'}
        className="min-h-[80px] font-mono text-note"
        autoResize
      />

      <div className="flex flex-col gap-1.5">
        <SectionLabel>Operation</SectionLabel>
        <Select value={operation} onValueChange={(v) => onChange('operation', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ARRAY_OPS.map((op) => (
              <SelectItem key={op.value} value={op.value}>
                {op.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Filter expression */}
      {ARRAY_OPS_WITH_EXPRESSION.includes(operation) && (
        <Input
          label="Filter expression"
          value={expression}
          onChange={(e) => onChange('expression', e.target.value)}
          placeholder="item.active === true"
          className="font-mono text-note"
        />
      )}

      {/* Sort key / Group by key */}
      {ARRAY_OPS_WITH_KEY.includes(operation) && (
        <>
          <Input
            label={operation === 'group-by' ? 'Group by key' : 'Sort key'}
            value={operation === 'group-by' ? groupByKey : sortKey}
            onChange={(e) =>
              onChange(operation === 'group-by' ? 'groupByKey' : 'sortKey', e.target.value)
            }
            placeholder="name, price, date"
            className="font-mono text-note"
          />
          {operation === 'sort' && (
            <div className="flex flex-col gap-1.5">
              <SectionLabel>Direction</SectionLabel>
              <div className="flex gap-1.5">
                {[
                  { value: 'asc', label: 'Ascending' },
                  { value: 'desc', label: 'Descending' },
                ].map((d) => {
                  const active = sortDirection === d.value
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => onChange('sortDirection', d.value)}
                      className={`
                        flex-1 px-2.5 py-1.5 rounded-check text-small font-medium border transition-all cursor-pointer
 ${active
                          ? 'text-text-2 border-edge'
                          : 'bg-transparent text-text-3 border-edge hover:border-control'
                        }
                      `}
                    >
                      {d.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Slice range */}
      {ARRAY_OPS_WITH_RANGE.includes(operation) && (
        <div className="flex gap-3">
          <Input
            label="Start index"
            type="number"
            value={String(sliceStart)}
            onChange={(e) => onChange('sliceStart', e.target.value === '' ? 0 : Number(e.target.value))}
            wrapperClassName="flex-1"
          />
          <Input
            label="End Index (0 = end)"
            type="number"
            value={String(sliceEnd)}
            onChange={(e) => onChange('sliceEnd', e.target.value === '' ? 0 : Number(e.target.value))}
            wrapperClassName="flex-1"
          />
        </div>
      )}

      {/* Flatten depth */}
      {ARRAY_OPS_WITH_DEPTH.includes(operation) && (
        <Slider
          label="Flatten depth"
          showValue
          min={1}
          max={10}
          step={1}
          value={[flattenDepth]}
          onValueChange={([v]) => onChange('flattenDepth', v)}
        />
      )}

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="result"
      />

      {/* Preview */}
      <PreviewBox>
        <div className="flex items-center gap-2">
          <List className="w-3 h-3 shrink-0 text-text-2" />
          <span>
            {opLabel}({input ? (input.length > 25 ? input.slice(0, 25) + '...' : input) : '...'})
            {outputVariable ? ` -> {{${outputVariable}}}` : ''}
          </span>
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 7. ObjectOperationsConfig
// ---------------------------------------------------------------------------

const OBJECT_OPS = [
  { value: 'pick', label: 'Pick keys' },
  { value: 'omit', label: 'Omit keys' },
  { value: 'merge', label: 'Merge' },
  { value: 'flatten', label: 'Flatten' },
  { value: 'get-path', label: 'Get path' },
]

export function ObjectOperationsConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const operation = (config.operation as string) ?? 'pick'
  const keys = (config.keys as string) ?? ''
  const path = (config.path as string) ?? ''
  const mergeSource = (config.mergeSource as string) ?? ''
  const flattenSeparator = (config.flattenSeparator as string) ?? '.'
  const outputVariable = (config.outputVariable as string) ?? ''

  const opLabel = OBJECT_OPS.find((o) => o.value === operation)?.label ?? operation
  const showKeys = ['pick', 'omit'].includes(operation)
  const showPath = operation === 'get-path'
  const showMergeSource = operation === 'merge'
  const showFlattenSep = operation === 'flatten'

  return (
    <div className="flex flex-col gap-4">
      <ExpressionTextarea
        label="Input (JSON object)"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder={'{{variable}} or { "key": "value" }'}
        className="min-h-[80px] font-mono text-note"
        autoResize
      />

      <div className="flex flex-col gap-1.5">
        <SectionLabel>Operation</SectionLabel>
        <Select value={operation} onValueChange={(v) => onChange('operation', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OBJECT_OPS.map((op) => (
              <SelectItem key={op.value} value={op.value}>
                {op.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {showKeys && (
        <Input
          label="Keys (comma-separated)"
          value={keys}
          onChange={(e) => onChange('keys', e.target.value)}
          placeholder="name, email, age"
          className="font-mono text-note"
        />
      )}

      {showPath && (
        <>
          <Input
            label="Path"
            value={path}
            onChange={(e) => onChange('path', e.target.value)}
            placeholder="data.users[0].name"
            className="font-mono text-note"
          />
          <p className="text-small text-text-3 leading-relaxed -mt-2">
            Dot-notation path: data.items[0].id
          </p>
        </>
      )}

      {showMergeSource && (
        <ExpressionTextarea
          label="Merge With (JSON or variable)"
          value={mergeSource}
          onChange={(e) => onChange('mergeSource', e.target.value)}
          placeholder={'{{otherObject}} or { "extra": true }'}
          className="min-h-[60px] font-mono text-note"
          autoResize
        />
      )}

      {showFlattenSep && (
        <Input
          label="Key separator"
          value={flattenSeparator}
          onChange={(e) => onChange('flattenSeparator', e.target.value)}
          placeholder="."
          className="font-mono text-note"
        />
      )}

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="result"
      />

      {/* Preview */}
      <PreviewBox>
        <div className="flex items-center gap-2">
          <Braces className="w-3 h-3 shrink-0 text-warn" />
          <span>
            {opLabel}(
            {showKeys && keys ? keys : showPath && path ? path : '...'}
            )
            {outputVariable ? ` -> {{${outputVariable}}}` : ''}
          </span>
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 8. TypeConverterConfig
// ---------------------------------------------------------------------------

const TYPE_CONVERSIONS = [
  { value: 'string-to-number', label: 'String -> Number' },
  { value: 'number-to-string', label: 'Number -> String' },
  { value: 'string-to-boolean', label: 'String -> Boolean' },
  { value: 'boolean-to-string', label: 'Boolean -> String' },
  { value: 'string-to-json', label: 'String -> JSON' },
  { value: 'json-to-string', label: 'JSON -> String' },
  { value: 'string-to-array', label: 'String -> Array' },
  { value: 'array-to-string', label: 'Array -> String' },
  { value: 'number-to-boolean', label: 'Number -> Boolean' },
  { value: 'boolean-to-number', label: 'Boolean -> Number' },
]

function previewConversion(input: string, conversion: string): string {
  if (!input) return '...'
  try {
    switch (conversion) {
      case 'string-to-number': {
        const n = Number(input)
        return isNaN(n) ? 'NaN' : String(n)
      }
      case 'number-to-string':
        return `"${input}"`
      case 'string-to-boolean':
        return String(
          input === 'true' || input === '1' || input === 'yes'
        )
      case 'boolean-to-string':
        return `"${input}"`
      case 'string-to-json':
        return JSON.stringify(JSON.parse(input), null, 2).slice(0, 60)
      case 'json-to-string':
        return `"${input.replace(/\n/g, '\\n').slice(0, 40)}..."`
      case 'string-to-array':
        return `["${input}"]`
      case 'array-to-string':
        return input.replace(/[\[\]]/g, '')
      case 'number-to-boolean':
        return String(Number(input) !== 0)
      case 'boolean-to-number':
        return input === 'true' ? '1' : '0'
      default:
        return input
    }
  } catch {
    return '(conversion error)'
  }
}

export function TypeConverterConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const conversion = (config.conversion as string) ?? 'string-to-number'
  const outputVariable = (config.outputVariable as string) ?? ''

  const preview = useMemo(() => previewConversion(input, conversion), [input, conversion])
  const convLabel = TYPE_CONVERSIONS.find((c) => c.value === conversion)?.label ?? conversion

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{variable}} or value"
      />

      <div className="flex flex-col gap-1.5">
        <SectionLabel>Conversion</SectionLabel>
        <Select value={conversion} onValueChange={(v) => onChange('conversion', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPE_CONVERSIONS.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="converted"
      />

      {/* Preview */}
      <PreviewBox>
        <div className="flex items-center gap-2">
          <ArrowRight className="w-3 h-3 shrink-0 text-accent" />
          <span className="text-text-3">{convLabel}:</span>
          <span>{preview}</span>
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 9. DataValidatorConfig
// ---------------------------------------------------------------------------

type ValidationRule = {
  type: string
  value?: string
}

const RULE_TYPES = [
  { value: 'required', label: 'Required', hasValue: false },
  { value: 'min', label: 'Min value', hasValue: true },
  { value: 'max', label: 'Max value', hasValue: true },
  { value: 'minLength', label: 'Min length', hasValue: true },
  { value: 'maxLength', label: 'Max length', hasValue: true },
  { value: 'email', label: 'Email', hasValue: false },
  { value: 'url', label: 'URL', hasValue: false },
  { value: 'regex', label: 'Regex', hasValue: true },
  { value: 'type', label: 'Type check', hasValue: true },
]

export function DataValidatorConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const rules = (config.rules as ValidationRule[]) ?? []
  const outputVariable = (config.outputVariable as string) ?? ''
  const throwOnFail = (config.throwOnFail as boolean) ?? false

  const addRule = () => {
    onChange('rules', [...rules, { type: 'required' }])
  }

  const updateRule = (index: number, field: keyof ValidationRule, value: string) => {
    const updated = [...rules]
    updated[index] = { ...updated[index], [field]: value }
    onChange('rules', updated)
  }

  const removeRule = (index: number) => {
    onChange(
      'rules',
      rules.filter((_, i) => i !== index)
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Input"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder="{{variable}} or value to validate"
      />

      {/* Rules builder */}
      <div className="flex flex-col gap-1.5">
        <SectionLabel>Validation rules</SectionLabel>
        <div className="flex flex-col gap-2">
          {rules.map((rule, i) => {
            const ruleInfo = RULE_TYPES.find((r) => r.value === rule.type)
            return (
              <div
                key={i}
                className="flex items-center gap-1.5 rounded-small bg-frost border border-edge px-2 py-1.5"
              >
                <Select
                  value={rule.type}
                  onValueChange={(v) => updateRule(i, 'type', v)}
                >
                  <SelectTrigger className="h-7 text-small flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RULE_TYPES.map((rt) => (
                      <SelectItem key={rt.value} value={rt.value}>
                        {rt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {ruleInfo?.hasValue && (
                  <Input
                    value={rule.value ?? ''}
                    onChange={(e) => updateRule(i, 'value', e.target.value)}
                    placeholder={
                      rule.type === 'regex'
                        ? '^[a-z]+$'
                        : rule.type === 'type'
                        ? 'string'
                        : '0'
                    }
                    wrapperClassName="flex-1"
                    className="h-7 text-small font-mono"
                  />
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => removeRule(i)}
                  className="shrink-0 h-7 w-7 p-0"
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            )
          })}
        </div>

        <Button
          variant="secondary"
          size="sm"
          type="button"
          onClick={addRule}
          className="w-full mt-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Add rule
        </Button>
      </div>

      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-note font-medium text-text-2">
            Throw on failure
          </span>
          <span className="text-small text-text-3">
            Stop workflow if validation fails
          </span>
        </div>
        <Switch
          checked={throwOnFail}
          onCheckedChange={(v) => onChange('throwOnFail', v)}
        />
      </div>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="validationResult"
      />

      {/* Preview */}
      <PreviewBox>
        <div className="flex flex-col gap-1">
          <span className="text-small text-text-3">
            Validate: {input || '...'} ({rules.length} rule{rules.length !== 1 ? 's' : ''})
          </span>
          {rules.length > 0 && (
            <span className="text-small">
              [{rules.map((r) => r.type).join(', ')}]
            </span>
          )}
        </div>
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 10. CsvWriteConfig
// ---------------------------------------------------------------------------

export function CsvWriteConfig({ config, onChange }: ConfigProps) {
  const input = (config.input as string) ?? ''
  const delimiter = (config.delimiter as string) ?? ','
  const includeHeaders = (config.includeHeaders as boolean) ?? true
  const outputPath = (config.outputPath as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''

  const DELIMITER_PRESETS = [
    { label: 'Comma (,)', value: ',' },
    { label: 'Tab', value: '\t' },
    { label: 'Semicolon (;)', value: ';' },
    { label: 'Pipe (|)', value: '|' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <ExpressionTextarea
        label="Input (JSON array)"
        value={input}
        onChange={(e) => onChange('input', e.target.value)}
        placeholder={'{{variable}} or [\n  { "name": "Alice", "age": 30 },\n  { "name": "Bob", "age": 25 }\n]'}
        className="min-h-[100px] font-mono text-note"
        autoResize
      />

      {/* Delimiter */}
      <div className="flex flex-col gap-1.5">
        <SectionLabel>Delimiter</SectionLabel>
        <div className="flex flex-wrap gap-1.5">
          {DELIMITER_PRESETS.map((d) => {
            const active = delimiter === d.value
            return (
              <button
                key={d.value}
                type="button"
                onClick={() => onChange('delimiter', d.value)}
                className={`
                  px-2.5 py-1 rounded-check text-small font-medium border transition-all cursor-pointer
 ${active
                    ? 'text-text-2 border-edge'
                    : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
              >
                {d.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Include headers */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Include headers
        </span>
        <Switch
          checked={includeHeaders}
          onCheckedChange={(v) => onChange('includeHeaders', v)}
        />
      </div>

      {/* Output path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Output file path"
          value={outputPath}
          onChange={(e) => onChange('outputPath', e.target.value)}
          placeholder="C:\\path\\to\\output.csv"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (window.api?.dialog?.saveFile) {
              const result = await window.api.dialog.saveFile({
                title: 'Save CSV file',
                filters: [
                  { name: 'CSV Files', extensions: ['csv'] },
                  { name: 'All Files', extensions: ['*'] },
                ],
              })
              if (result) onChange('outputPath', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="csvResult"
      />

      {/* Preview */}
      <PreviewBox>
        <div className="flex flex-col gap-1">
          <span>
            Write CSV: {outputPath || '(no path)'}
          </span>
          <span className="text-small text-text-3">
            delimiter={delimiter === '\t' ? 'TAB' : `"${delimiter}"`}
            {includeHeaders ? ' | headers' : ' | no headers'}
          </span>
        </div>
      </PreviewBox>
    </div>
  )
}
