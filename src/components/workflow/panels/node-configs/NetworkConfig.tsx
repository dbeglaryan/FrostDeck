// ---------------------------------------------------------------------------
// FrostDeck  -  Network node config forms (http-request, webhook-send)
// ---------------------------------------------------------------------------

import { useState } from 'react'
import { Plus, X, Play, ChevronDown, FileCode, Loader2, ClipboardPaste, Terminal } from 'lucide-react'
import { parseCurl } from '@/lib/curl-parser'
import {
  Input,
  Button,
  Badge,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Switch,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Method badge colors
// ---------------------------------------------------------------------------

const METHOD_COLORS: Record<string, string> = {
  GET: 'var(--fr-text-2)',
  POST: 'var(--fr-text-2)',
  PUT: 'var(--fr-text-2)',
  PATCH: 'var(--fr-text-2)',
  DELETE: 'var(--fr-danger)',
}

// ---------------------------------------------------------------------------
// Common headers for quick-add
// ---------------------------------------------------------------------------

const COMMON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'Authorization': 'Bearer ',
  'Accept': 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache',
  'User-Agent': '',
  'X-API-Key': '',
  'X-Request-ID': '',
}

// ---------------------------------------------------------------------------
// Body templates
// ---------------------------------------------------------------------------

const BODY_TEMPLATES: { label: string; contentType: string; body: string }[] = [
  {
    label: 'JSON object',
    contentType: 'application/json',
    body: '{\n  "key": "value"\n}',
  },
  {
    label: 'JSON array',
    contentType: 'application/json',
    body: '[\n  { "id": 1, "name": "item" }\n]',
  },
  {
    label: 'Form data',
    contentType: 'application/x-www-form-urlencoded',
    body: 'field1=value1&field2=value2',
  },
  {
    label: 'XML',
    contentType: 'application/xml',
    body: '<?xml version="1.0" encoding="UTF-8"?>\n<root>\n  <element>value</element>\n</root>',
  },
  {
    label: 'GraphQL query',
    contentType: 'application/json',
    body: '{\n  "query": "{ users { id name } }",\n  "variables": {}\n}',
  },
]

// ---------------------------------------------------------------------------
// Key-Value pair editor
// ---------------------------------------------------------------------------

function KeyValueEditor({
  label,
  entries,
  onChange,
  addLabel = 'Add Header',
  commonItems,
}: {
  label: string
  entries: Record<string, string>
  onChange: (entries: Record<string, string>) => void
  addLabel?: string
  commonItems?: Record<string, string>
}) {
  const pairs = Object.entries(entries)

  const addPair = () => {
    onChange({ ...entries, '': '' })
  }

  const addCommonPair = (key: string, defaultValue: string) => {
    onChange({ ...entries, [key]: defaultValue })
  }

  const updateKey = (_oldKey: string, newKey: string, index: number) => {
    const newEntries: Record<string, string> = {}
    let i = 0
    for (const [k, v] of Object.entries(entries)) {
      if (i === index) {
        newEntries[newKey] = v
      } else {
        newEntries[k] = v
      }
      i++
    }
    onChange(newEntries)
  }

  const updateValue = (key: string, value: string) => {
    onChange({ ...entries, [key]: value })
  }

  const removePair = (_key: string, index: number) => {
    const newEntries: Record<string, string> = {}
    let i = 0
    for (const [k, v] of Object.entries(entries)) {
      if (i !== index) {
        newEntries[k] = v
      }
      i++
    }
    onChange(newEntries)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-note font-medium text-text-2">
        {label}
      </label>
      <div className="flex flex-col gap-2">
        {pairs.map(([key, value], i) => (
          <div key={i} className="flex items-center gap-1.5">
            <Input
              value={key}
              onChange={(e) => updateKey(key, e.target.value, i)}
              placeholder="Key"
              wrapperClassName="flex-1"
            />
            <ExpressionInput
              value={value}
              onChange={(e) => updateValue(key, e.target.value)}
              placeholder="Value"
              wrapperClassName="flex-1"
            />
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => removePair(key, i)}
              className="shrink-0 h-9 w-9 p-0"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 mt-1">
        <Button
          variant="secondary"
          size="sm"
          type="button"
          onClick={addPair}
          className="flex-1"
        >
          <Plus className="w-3.5 h-3.5" />
          {addLabel}
        </Button>
        {commonItems && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                size="sm"
                type="button"
                className="shrink-0"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {Object.entries(commonItems).map(([key, defaultVal]) => (
                <DropdownMenuItem
                  key={key}
                  onClick={() => addCommonPair(key, defaultVal)}
                >
                  <span className="font-mono text-small">{key}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// HttpRequestConfig
// ---------------------------------------------------------------------------

export function HttpRequestConfig({ config, onChange }: ConfigProps) {
  const method = (config.method as string) ?? 'GET'
  const url = (config.url as string) ?? ''
  const headers =
    (config.headers as Record<string, string>) ?? {}
  const body = (config.body as string) ?? ''
  const contentType = (config.contentType as string) ?? 'application/json'
  const authType = (config.authType as string) ?? 'none'
  const bearerToken = (config.bearerToken as string) ?? ''
  const basicUser = (config.basicUser as string) ?? ''
  const basicPass = (config.basicPass as string) ?? ''
  const apiKeyName = (config.apiKeyName as string) ?? ''
  const apiKeyValue = (config.apiKeyValue as string) ?? ''
  const apiKeyLocation = (config.apiKeyLocation as string) ?? 'header'
  const timeout = (config.timeout as number) ?? 30000
  const responseVariable = (config.responseVariable as string) ?? ''
  const methodColor = METHOD_COLORS[method] ?? 'var(--fr-text-2)'
  const showBody = ['POST', 'PUT', 'PATCH'].includes(method)

  // New fields
  const graphqlMode = (config.graphqlMode as boolean) ?? false
  const graphqlQuery = (config.graphqlQuery as string) ?? ''
  const graphqlVariables = (config.graphqlVariables as string) ?? '{}'
  const fileUpload = (config.fileUpload as boolean) ?? false
  const validateStatus = (config.validateStatus as string) ?? ''
  const retryOnErrors = (config.retryOnErrors as boolean) ?? false
  const retryCount = (config.retryCount as number) ?? 3
  const followRedirects = (config.followRedirects as boolean) ?? true

  // Test request state
  const [testLoading, setTestLoading] = useState(false)
  const [testResult, setTestResult] = useState<{
    status?: number
    statusText?: string
    bodyPreview?: string
    error?: string
  } | null>(null)

  // cURL paste state — small inline textarea appears when the user clicks
  // "Paste cURL". On submit, we parse the command and populate the fields.
  const [curlPasteOpen, setCurlPasteOpen] = useState(false)
  const [curlPasteText, setCurlPasteText] = useState('')

  const handleCurlImport = () => {
    const parsed = parseCurl(curlPasteText)
    if (!parsed.url) {
      setCurlPasteText('')
      setCurlPasteOpen(false)
      return
    }
    onChange('method', parsed.method || 'GET')
    onChange('url', parsed.url)
    if (Object.keys(parsed.headers).length > 0) {
      // Merge into existing headers — user may have other keys set
      onChange('headers', { ...headers, ...parsed.headers })
    }
    if (parsed.body) {
      onChange('body', parsed.body)
    }
    if (parsed.headers['Authorization']?.startsWith('Bearer ')) {
      onChange('authType', 'bearer')
      onChange('bearerToken', parsed.headers['Authorization'].slice(7))
    } else if (parsed.headers['Authorization']?.startsWith('Basic ')) {
      onChange('authType', 'basic')
    }
    setCurlPasteText('')
    setCurlPasteOpen(false)
  }

  const handleTestRequest = async () => {
    if (!url) return
    setTestLoading(true)
    setTestResult(null)
    try {
      const result = await window.api.network.fetch({ url, method, headers, body: showBody ? body : undefined })
      // Status 0 means the request was not sent; the reason is in statusText.
      setTestResult(
        result.status === 0
          ? { error: result.statusText }
          : { status: result.status, statusText: result.statusText, bodyPreview: result.body.slice(0, 500) },
      )
    } catch (err) {
      setTestResult({ error: String(err) })
    } finally {
      setTestLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* cURL paste import */}
      <div className="flex flex-col gap-1.5">
        {!curlPasteOpen ? (
          <button
            type="button"
            onClick={() => setCurlPasteOpen(true)}
            className="flex items-center justify-center gap-1.5 py-1.5 rounded-small text-small font-medium border border-edge bg-frost text-text-2 hover:bg-hover transition-colors"
          >
            <Terminal className="w-3 h-3" />
            Paste cURL
          </button>
        ) : (
          <div className="flex flex-col gap-1.5 p-2 rounded-small border border-control bg-clear">
            <div className="flex items-center justify-between">
              <span className="text-small text-text-3">
                Paste your cURL command
              </span>
              <button
                type="button"
                onClick={() => { setCurlPasteOpen(false); setCurlPasteText('') }}
                className="text-text-3 hover:text-text"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <textarea
              autoFocus
              rows={4}
              value={curlPasteText}
              onChange={(e) => setCurlPasteText(e.target.value)}
              placeholder={`curl -X POST https://api.example.com/users \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Dan"}'`}
              className="font-mono text-small px-2 py-1.5 rounded-small border border-control bg-clear text-text resize-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCurlImport}
                disabled={!curlPasteText.trim()}
                className="flex items-center gap-1 px-2 py-1 rounded-small text-small font-medium bg-accent text-on-accent disabled:opacity-50 disabled:cursor-not-allowed hover:bg-accent-hover transition-colors"
              >
                <ClipboardPaste className="w-3 h-3" />
                Import into fields
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Method */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Method
        </label>
        <Select value={method} onValueChange={(v) => onChange('method', v)}>
          <SelectTrigger>
            <div className="flex items-center gap-2">
              <Badge
                style={{
                  color: methodColor,
                  borderColor: 'var(--fr-edge)',
                }}
              >
                {method}
              </Badge>
            </div>
          </SelectTrigger>
          <SelectContent>
            {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => {
              const c = METHOD_COLORS[m] ?? 'var(--fr-text-2)'
              return (
                <SelectItem key={m} value={m}>
                  <div className="flex items-center gap-2">
                    <Badge
                      style={{
                        color: c,
                        borderColor: 'var(--fr-edge)',
                      }}
                    >
                      {m}
                    </Badge>
                  </div>
                </SelectItem>
              )
            })}
          </SelectContent>
        </Select>
      </div>

      {/* URL */}
      <ExpressionInput
        label="URL"
        value={url}
        onChange={(e) => onChange('url', e.target.value)}
        placeholder="https://api.example.com/endpoint"
      />
      {url && !url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('{{') && (
        <p className="text-small text-warn mt-1">&#9888; URL should start with http:// or https://</p>
      )}

      {/* GraphQL mode toggle */}
      {showBody && (
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-note font-medium text-text-2">
              GraphQL mode
            </span>
            <span className="text-small text-text-3">
              Structured query and variables editor
            </span>
          </div>
          <Switch
            checked={graphqlMode}
            onCheckedChange={(v) => {
              onChange('graphqlMode', v)
              if (v) onChange('contentType', 'application/json')
            }}
          />
        </div>
      )}

      {/* Headers with common header dropdown */}
      <KeyValueEditor
        label="Headers"
        entries={headers}
        onChange={(v) => onChange('headers', v)}
        addLabel="Add Header"
        commonItems={COMMON_HEADERS}
      />

      {/* Auth */}
      <Tabs
        value={authType}
        onValueChange={(v) => onChange('authType', v)}
      >
        <label className="text-note font-medium text-text-2">
          Authentication
        </label>
        <TabsList className="w-full mt-1.5">
          <TabsTrigger value="none" className="flex-1 text-small">None</TabsTrigger>
          <TabsTrigger value="bearer" className="flex-1 text-small">Bearer</TabsTrigger>
          <TabsTrigger value="basic" className="flex-1 text-small">Basic</TabsTrigger>
          <TabsTrigger value="apikey" className="flex-1 text-small">API key</TabsTrigger>
        </TabsList>

        <TabsContent value="none">
          <p className="text-small text-text-3">No authentication</p>
        </TabsContent>

        <TabsContent value="bearer">
          <ExpressionInput
            label="Token"
            type="password"
            value={bearerToken}
            onChange={(e) => onChange('bearerToken', e.target.value)}
            placeholder="your-token-here"
            className="font-mono text-note"
          />
          {bearerToken && (
            <p className="text-small text-text-3 mt-0.5">
              Token: {'*'.repeat(Math.max(0, bearerToken.length - 4))}{bearerToken.slice(-4)}
            </p>
          )}
        </TabsContent>

        <TabsContent value="basic">
          <div className="flex flex-col gap-3">
            <Input
              label="Username"
              value={basicUser}
              onChange={(e) => onChange('basicUser', e.target.value)}
            />
            <Input
              label="Password"
              type="password"
              value={basicPass}
              onChange={(e) => onChange('basicPass', e.target.value)}
            />
          </div>
        </TabsContent>

        <TabsContent value="apikey">
          <div className="flex flex-col gap-3">
            <Input
              label="Key name"
              value={apiKeyName}
              onChange={(e) => onChange('apiKeyName', e.target.value)}
              placeholder="X-API-Key"
            />
            <ExpressionInput
              label="Key value"
              value={apiKeyValue}
              onChange={(e) => onChange('apiKeyValue', e.target.value)}
              placeholder="your-api-key"
              className="font-mono text-note"
            />
            <Select
              value={apiKeyLocation}
              onValueChange={(v) => onChange('apiKeyLocation', v)}
            >
              <label className="text-note font-medium text-text-2">
                Location
              </label>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="header">Header</SelectItem>
                <SelectItem value="query">Query parameter</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </TabsContent>
      </Tabs>

      {/* Body (only for POST/PUT/PATCH) */}
      {showBody && !graphqlMode && (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="text-note font-medium text-text-2">
                Content-Type
              </label>
              {/* Body template dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" type="button" className="h-6 px-2 text-small">
                    <FileCode className="w-3 h-3" />
                    Templates
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {BODY_TEMPLATES.map((t) => (
                    <DropdownMenuItem
                      key={t.label}
                      onClick={() => {
                        onChange('contentType', t.contentType)
                        onChange('body', t.body)
                      }}
                    >
                      {t.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Select
              value={contentType}
              onValueChange={(v) => onChange('contentType', v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="application/json">JSON</SelectItem>
                <SelectItem value="application/x-www-form-urlencoded">Form data</SelectItem>
                <SelectItem value="text/plain">Text</SelectItem>
                <SelectItem value="application/xml">XML</SelectItem>
                <SelectItem value="multipart/form-data">Multipart form data</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-small text-text-3 mt-0.5">
              {contentType === 'application/json' ? 'JSON: structured key-value data (most common for APIs)' :
               contentType === 'application/x-www-form-urlencoded' ? 'Form Data: URL-encoded key=value pairs (like HTML forms)' :
               contentType === 'text/plain' ? 'Text: raw unstructured text content' :
               contentType === 'multipart/form-data' ? 'Multipart: for file uploads and mixed data' :
               'XML: structured markup data'}
            </p>
          </div>

          <ExpressionTextarea
            label="Body"
            value={body}
            onChange={(e) => onChange('body', e.target.value)}
            placeholder={
              contentType === 'application/json'
                ? '{\n  "key": "value"\n}'
                : 'Request body...'
            }
            className="min-h-[100px] font-mono text-note"
            autoResize
          />
        </>
      )}

      {/* GraphQL mode */}
      {showBody && graphqlMode && (
        <div className="flex flex-col gap-3">
          <ExpressionTextarea
            label="GraphQL query"
            value={graphqlQuery}
            onChange={(e) => onChange('graphqlQuery', e.target.value)}
            placeholder={'query {\n  users {\n    id\n    name\n  }\n}'}
            className="min-h-[100px] font-mono text-note"
            autoResize
          />
          <ExpressionTextarea
            label="Variables (JSON)"
            value={graphqlVariables}
            onChange={(e) => onChange('graphqlVariables', e.target.value)}
            placeholder={'{\n  "id": 1\n}'}
            className="min-h-[60px] font-mono text-note"
            autoResize
          />
        </div>
      )}

      {/* Response Validation */}
      <div className="flex flex-col gap-3 rounded-small bg-frost border border-edge p-3">
        <label className="text-small font-medium text-text-3">
          Response validation
        </label>
        <Input
          label="Expected status codes"
          value={validateStatus}
          onChange={(e) => onChange('validateStatus', e.target.value)}
          placeholder="200-299 or 200,201,204"
        />
      </div>

      {/* Follow redirects */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Follow redirects
        </span>
        <Switch
          checked={followRedirects}
          onCheckedChange={(v) => onChange('followRedirects', v)}
        />
      </div>

      {/* Request Timeout */}
      <Input
        label="Timeout (ms)"
        type="number"
        min={0}
        value={String(timeout)}
        onChange={(e) =>
          onChange('timeout', e.target.value === '' ? 30000 : Number(e.target.value))
        }
        placeholder="30000"
      />

      {/* Response variable */}
      <Input
        label="Response variable"
        value={responseVariable}
        onChange={(e) => onChange('responseVariable', e.target.value)}
        placeholder="response"
      />

      {/* Test Request button */}
      <Button
        variant="secondary"
        size="sm"
        type="button"
        onClick={handleTestRequest}
        disabled={!url || testLoading}
        className="w-full"
      >
        {testLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Sending...
          </>
        ) : (
          <>
            <Play className="w-3.5 h-3.5" />
            Test request
          </>
        )}
      </Button>

      {/* Test result */}
      {testResult && (
        <div className={`rounded-small px-3 py-2 text-small ${
          testResult.error
            ? 'border border-danger'
            : 'border border-edge'
        }`}>
          {testResult.error ? (
            <p className="text-danger">{testResult.error}</p>
          ) : (
            <div className="flex flex-col gap-1">
              <p className="font-medium text-ok">
                {testResult.status} {testResult.statusText}
              </p>
              {testResult.bodyPreview && (
                <pre className="text-small text-text-3 font-mono whitespace-pre-wrap max-h-[120px] overflow-auto">
                  {testResult.bodyPreview}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <span style={{ color: methodColor, fontWeight: 600 }}>{method}</span>{' '}
        {url || '...'}
        {graphqlMode ? ' (GraphQL)' : ''}
        {fileUpload ? ' [file]' : ''}
        {retryOnErrors ? ` [retry:${retryCount}]` : ''}
        {!followRedirects ? ' [no-redirect]' : ''}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// WebhookSendConfig
// ---------------------------------------------------------------------------

export function WebhookSendConfig({ config, onChange }: ConfigProps) {
  const url = (config.url as string) ?? ''
  const payload = (config.payload as string) ?? '{}'

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="Webhook URL"
        value={url}
        onChange={(e) => onChange('url', e.target.value)}
        placeholder="https://hooks.example.com/webhook or {{webhookUrl}}"
      />

      <ExpressionTextarea
        label="Payload"
        value={payload}
        onChange={(e) => onChange('payload', e.target.value)}
        placeholder='{\n  "event": "completed"\n} or {{payload}}'
        className="min-h-[100px] font-mono text-note"
        autoResize
      />

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3 break-all">
          <span className="font-semibold" style={{ color: 'var(--fr-text-2)' }}>POST</span>{' '}
          {url || '...'}
        </p>
      </div>
    </div>
  )
}
