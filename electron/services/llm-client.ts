// ---------------------------------------------------------------------------
// FrostDeck  -  LLM Client
// ---------------------------------------------------------------------------
// Single entry point for every AI call the app makes (AI Chat Completion
// workflow node, AI Workflow Builder, AI Tile Builder, future AI helpers).
//
// Design notes:
//   • Main-process-only — renderer uses IPC. Keys never leave the main
//     process, which is safer and dodges CORS/CSP issues entirely.
//   • Stateless. Uses OpenAI Chat Completions + Claude Messages API with
//     structured JSON output support. We deliberately don't use Assistants
//     / threads / runs — they add round-trips, state, and cost for no
//     gain in a one-shot desktop-automation context.
//   • Keys resolved from the secrets vault by default with sensible aliases
//     (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`). Callers can override by
//     passing `apiKey` explicitly (per-node overrides still work).
//   • Errors are normalized so the caller gets a predictable shape.
// ---------------------------------------------------------------------------

import { getSecret } from './secrets-vault'

// ── Types ──────────────────────────────────────────────────────────────────

export type LlmProvider = 'openai' | 'anthropic' | 'ollama'

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LlmCompletionRequest {
  provider: LlmProvider
  model: string
  messages: LlmMessage[]
  temperature?: number
  maxTokens?: number
  /** Override the key from the secrets vault. Ignored for Ollama (local). */
  apiKey?: string
  /**
   * Base URL override. Only used by the Ollama provider to locate the local
   * (or LAN) Ollama daemon. Default: `http://localhost:11434`. Unused by
   * OpenAI/Anthropic — those always hit the official endpoints.
   */
  baseUrl?: string
  /** Abort controller signal for cancellation. */
  signal?: AbortSignal
  /** Optional request timeout (ms). Default 90s — LLMs can be slow. */
  timeoutMs?: number
}

/** Default Ollama host — overridable via per-request `baseUrl` or the
 * `OLLAMA_BASE_URL` secret. */
export const DEFAULT_OLLAMA_URL = 'http://localhost:11434'

export interface LlmStructuredRequest<TSchema = unknown> extends LlmCompletionRequest {
  /**
   * JSON Schema describing the expected response shape. Used to coerce the
   * model into returning clean parseable JSON. If the provider supports
   * native structured output (OpenAI's `response_format`), we use it;
   * otherwise we fall back to a strict system instruction + best-effort
   * parsing.
   */
  schema: TSchema
  /** Name for the schema in OpenAI's response_format. Default "response". */
  schemaName?: string
}

export interface LlmCompletionResponse {
  content: string
  provider: LlmProvider
  model: string
  usage?: {
    promptTokens?: number
    completionTokens?: number
    totalTokens?: number
  }
}

export interface LlmStructuredResponse<TData = unknown> extends LlmCompletionResponse {
  data: TData
}

export class LlmError extends Error {
  public readonly code: string
  public readonly status?: number
  public readonly provider: LlmProvider
  constructor(msg: string, code: string, provider: LlmProvider, status?: number) {
    super(msg)
    this.name = 'LlmError'
    this.code = code
    this.provider = provider
    this.status = status
  }
}

// ── Key / base URL resolution ──────────────────────────────────────────────

function resolveApiKey(provider: LlmProvider, override?: string): string {
  // Ollama is local and does not require an API key.
  if (provider === 'ollama') return ''

  const trimmedOverride = override?.trim()
  if (trimmedOverride) return trimmedOverride
  const key = provider === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY'
  const stored = getSecret(key)
  if (stored && stored.trim()) return stored.trim()
  throw new LlmError(
    `No ${provider === 'openai' ? 'OpenAI' : 'Anthropic'} API key configured. Add it in Settings → AI or in the Secrets vault as ${key}.`,
    'missing-api-key',
    provider,
  )
}

function resolveOllamaBaseUrl(override?: string): string {
  const trimmedOverride = override?.trim()
  if (trimmedOverride) return trimmedOverride.replace(/\/+$/, '')
  const stored = getSecret('OLLAMA_BASE_URL')
  if (stored && stored.trim()) return stored.trim().replace(/\/+$/, '')
  return DEFAULT_OLLAMA_URL
}

// ── Fetch helper with timeout + abort ──────────────────────────────────────

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 90_000,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  const onExternalAbort = () => ctrl.abort()
  if (externalSignal) externalSignal.addEventListener('abort', onExternalAbort)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } finally {
    clearTimeout(timer)
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort)
  }
}

// ── OpenAI implementation ──────────────────────────────────────────────────

async function openaiComplete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
  const apiKey = resolveApiKey('openai', req.apiKey)
  const res = await fetchWithTimeout(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: req.model || 'gpt-4o-mini',
        messages: req.messages,
        temperature: req.temperature ?? 0.7,
        max_tokens: req.maxTokens ?? 2048,
      }),
    },
    req.timeoutMs,
    req.signal,
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new LlmError(
      `OpenAI error ${res.status}: ${errText.slice(0, 400)}`,
      'provider-error',
      'openai',
      res.status,
    )
  }
  const body = (await res.json()) as {
    choices: Array<{ message: { content: string } }>
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
    model?: string
  }
  const content = body.choices?.[0]?.message?.content ?? ''
  return {
    content,
    provider: 'openai',
    model: body.model ?? req.model,
    usage: body.usage
      ? {
          promptTokens: body.usage.prompt_tokens,
          completionTokens: body.usage.completion_tokens,
          totalTokens: body.usage.total_tokens,
        }
      : undefined,
  }
}

async function openaiStructured<T>(req: LlmStructuredRequest): Promise<LlmStructuredResponse<T>> {
  const apiKey = resolveApiKey('openai', req.apiKey)
  const res = await fetchWithTimeout(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: req.model || 'gpt-4o-mini',
        messages: req.messages,
        temperature: req.temperature ?? 0.3,
        max_tokens: req.maxTokens ?? 2048,
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: req.schemaName || 'response',
            strict: true,
            schema: req.schema,
          },
        },
      }),
    },
    req.timeoutMs,
    req.signal,
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    // Some older models don't support strict structured mode — retry without
    // `strict: true` if the server rejected us for that reason.
    if (res.status === 400 && /strict|response_format|json_schema/i.test(errText)) {
      return openaiStructuredFallback<T>(req, apiKey)
    }
    throw new LlmError(
      `OpenAI error ${res.status}: ${errText.slice(0, 400)}`,
      'provider-error',
      'openai',
      res.status,
    )
  }
  const body = (await res.json()) as {
    choices: Array<{ message: { content: string } }>
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
    model?: string
  }
  const content = body.choices?.[0]?.message?.content ?? ''
  let data: T
  try { data = JSON.parse(content) as T } catch {
    throw new LlmError('OpenAI returned non-JSON content for structured request', 'parse-error', 'openai')
  }
  return {
    data,
    content,
    provider: 'openai',
    model: body.model ?? req.model,
    usage: body.usage
      ? {
          promptTokens: body.usage.prompt_tokens,
          completionTokens: body.usage.completion_tokens,
          totalTokens: body.usage.total_tokens,
        }
      : undefined,
  }
}

/** Older-model fallback: use json_object mode + schema in the system prompt. */
async function openaiStructuredFallback<T>(req: LlmStructuredRequest, apiKey: string): Promise<LlmStructuredResponse<T>> {
  const augmented: LlmMessage[] = [
    {
      role: 'system',
      content:
        'You MUST respond with a single JSON object and nothing else. The JSON must conform to this schema: '
        + JSON.stringify(req.schema),
    },
    ...req.messages,
  ]
  const res = await fetchWithTimeout(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: req.model || 'gpt-4o-mini',
        messages: augmented,
        temperature: req.temperature ?? 0.3,
        max_tokens: req.maxTokens ?? 2048,
        response_format: { type: 'json_object' },
      }),
    },
    req.timeoutMs,
    req.signal,
  )
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new LlmError(`OpenAI error ${res.status}: ${errText.slice(0, 400)}`, 'provider-error', 'openai', res.status)
  }
  const body = (await res.json()) as { choices: Array<{ message: { content: string } }>; model?: string }
  const content = body.choices?.[0]?.message?.content ?? ''
  let data: T
  try { data = JSON.parse(content) as T } catch {
    throw new LlmError('OpenAI returned non-JSON content', 'parse-error', 'openai')
  }
  return { data, content, provider: 'openai', model: body.model ?? req.model }
}

// ── Anthropic (Claude) implementation ──────────────────────────────────────

async function anthropicComplete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
  const apiKey = resolveApiKey('anthropic', req.apiKey)
  // Anthropic uses a separate `system` field; extract it from messages.
  const systemMsg = req.messages.find((m) => m.role === 'system')?.content
  const nonSystem = req.messages.filter((m) => m.role !== 'system')

  const res = await fetchWithTimeout(
    'https://api.anthropic.com/v1/messages',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: req.model || 'claude-haiku-4-5-20251001',
        max_tokens: req.maxTokens ?? 2048,
        temperature: req.temperature ?? 0.7,
        system: systemMsg,
        messages: nonSystem.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
      }),
    },
    req.timeoutMs,
    req.signal,
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new LlmError(
      `Anthropic error ${res.status}: ${errText.slice(0, 400)}`,
      'provider-error',
      'anthropic',
      res.status,
    )
  }
  const body = (await res.json()) as {
    content: Array<{ type: string; text?: string }>
    model?: string
    usage?: { input_tokens?: number; output_tokens?: number }
  }
  const text = body.content?.map((c) => (c.type === 'text' ? c.text ?? '' : '')).join('') ?? ''
  return {
    content: text,
    provider: 'anthropic',
    model: body.model ?? req.model,
    usage: body.usage
      ? {
          promptTokens: body.usage.input_tokens,
          completionTokens: body.usage.output_tokens,
          totalTokens:
            (body.usage.input_tokens ?? 0) + (body.usage.output_tokens ?? 0),
        }
      : undefined,
  }
}

async function anthropicStructured<T>(req: LlmStructuredRequest): Promise<LlmStructuredResponse<T>> {
  // Claude doesn't have `response_format: json_schema`, but it honors strict
  // system instructions + schema-in-prompt extremely well. We prepend a
  // system message telling it to output ONLY JSON, and then extract the JSON
  // block from the reply robustly.
  const augmented: LlmCompletionRequest = {
    ...req,
    messages: [
      {
        role: 'system',
        content:
          'You MUST respond with a single JSON object and nothing else — no markdown fences, no commentary. The JSON must conform to this schema: '
          + JSON.stringify(req.schema),
      },
      ...req.messages,
    ],
  }
  const raw = await anthropicComplete(augmented)
  const parsed = extractJson<T>(raw.content)
  if (!parsed) throw new LlmError('Claude returned non-JSON content for structured request', 'parse-error', 'anthropic')
  return { ...raw, data: parsed }
}

// ── Ollama (local) implementation ──────────────────────────────────────────

/**
 * Ollama uses a chat API shaped like OpenAI's. No auth header, just POST to
 * `<base>/api/chat` and read the last message. `stream: false` returns the
 * whole response in one shot. For structured output we set `format: 'json'`
 * and instruct the model with the schema in the system prompt.
 */
async function ollamaComplete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
  const base = resolveOllamaBaseUrl(req.baseUrl)

  // Ollama treats `max_tokens` via the `num_predict` option.
  // `temperature` also goes under `options`.
  const options: Record<string, unknown> = {}
  if (req.temperature !== undefined) options.temperature = req.temperature
  if (req.maxTokens !== undefined) options.num_predict = req.maxTokens

  const res = await fetchWithTimeout(
    `${base}/api/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: req.model || 'llama3.2',
        messages: req.messages,
        stream: false,
        options: Object.keys(options).length ? options : undefined,
      }),
    },
    req.timeoutMs,
    req.signal,
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    // Surface the most common misconfiguration as a specific code
    const code =
      res.status === 404 ? 'ollama-model-missing' : 'provider-error'
    throw new LlmError(
      `Ollama error ${res.status}: ${errText.slice(0, 400)}`,
      code,
      'ollama',
      res.status,
    )
  }

  const body = (await res.json()) as {
    message?: { content?: string }
    model?: string
    prompt_eval_count?: number
    eval_count?: number
  }
  return {
    content: body.message?.content ?? '',
    provider: 'ollama',
    model: body.model ?? req.model,
    usage:
      body.prompt_eval_count !== undefined || body.eval_count !== undefined
        ? {
            promptTokens: body.prompt_eval_count,
            completionTokens: body.eval_count,
            totalTokens:
              (body.prompt_eval_count ?? 0) + (body.eval_count ?? 0),
          }
        : undefined,
  }
}

async function ollamaStructured<T>(req: LlmStructuredRequest): Promise<LlmStructuredResponse<T>> {
  const base = resolveOllamaBaseUrl(req.baseUrl)

  const augmented: LlmMessage[] = [
    {
      role: 'system',
      content:
        'You MUST respond with a single JSON object and nothing else — no markdown fences, no commentary. The JSON must conform to this schema: '
        + JSON.stringify(req.schema),
    },
    ...req.messages,
  ]

  const options: Record<string, unknown> = {}
  if (req.temperature !== undefined) options.temperature = req.temperature
  if (req.maxTokens !== undefined) options.num_predict = req.maxTokens

  const res = await fetchWithTimeout(
    `${base}/api/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: req.model || 'llama3.2',
        messages: augmented,
        stream: false,
        format: 'json',
        options: Object.keys(options).length ? options : undefined,
      }),
    },
    req.timeoutMs,
    req.signal,
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new LlmError(
      `Ollama error ${res.status}: ${errText.slice(0, 400)}`,
      'provider-error',
      'ollama',
      res.status,
    )
  }

  const body = (await res.json()) as {
    message?: { content?: string }
    model?: string
  }
  const content = body.message?.content ?? ''
  const parsed = extractJson<T>(content)
  if (!parsed) throw new LlmError('Ollama returned non-JSON content for structured request', 'parse-error', 'ollama')
  return {
    data: parsed,
    content,
    provider: 'ollama',
    model: body.model ?? req.model,
  }
}

/**
 * Probe an Ollama instance — returns true when `/api/tags` responds OK.
 * Short timeout so an unreachable daemon doesn't stall the UI.
 */
async function ollamaAvailable(baseUrl?: string): Promise<boolean> {
  const base = resolveOllamaBaseUrl(baseUrl)
  try {
    const res = await fetchWithTimeout(`${base}/api/tags`, { method: 'GET' }, 1_500)
    return res.ok
  } catch {
    return false
  }
}

/** List installed Ollama models — used by the AI config UI model picker. */
export async function ollamaListModels(baseUrl?: string): Promise<string[]> {
  const base = resolveOllamaBaseUrl(baseUrl)
  try {
    const res = await fetchWithTimeout(`${base}/api/tags`, { method: 'GET' }, 2_000)
    if (!res.ok) return []
    const body = (await res.json()) as { models?: Array<{ name: string }> }
    return (body.models ?? []).map((m) => m.name).sort()
  } catch {
    return []
  }
}

// ── Utilities ──────────────────────────────────────────────────────────────

/** Robust JSON extraction: handles ```json fences, leading prose, etc. */
export function extractJson<T>(text: string): T | null {
  if (!text) return null
  // Strip code fences if present
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1] : text
  // Find first `{` and matching `}` span
  const firstBrace = candidate.indexOf('{')
  const lastBrace = candidate.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) return null
  const jsonSlice = candidate.slice(firstBrace, lastBrace + 1)
  try { return JSON.parse(jsonSlice) as T } catch { return null }
}

// ── Public API ─────────────────────────────────────────────────────────────

export async function complete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
  if (req.provider === 'openai') return openaiComplete(req)
  if (req.provider === 'anthropic') return anthropicComplete(req)
  if (req.provider === 'ollama') return ollamaComplete(req)
  throw new LlmError(`Unsupported provider: ${String(req.provider)}`, 'bad-provider', 'openai')
}

export async function completeStructured<T>(req: LlmStructuredRequest): Promise<LlmStructuredResponse<T>> {
  if (req.provider === 'openai') return openaiStructured<T>(req)
  if (req.provider === 'anthropic') return anthropicStructured<T>(req)
  if (req.provider === 'ollama') return ollamaStructured<T>(req)
  throw new LlmError(`Unsupported provider: ${String(req.provider)}`, 'bad-provider', 'openai')
}

/**
 * Which providers are configured / reachable (for UI gating).
 *   - openai / anthropic → true if an API key is in the secrets vault
 *   - ollama → true if the local daemon answers at /api/tags (short probe)
 */
export async function providerAvailability(baseUrl?: string): Promise<{
  openai: boolean
  anthropic: boolean
  ollama: boolean
}> {
  return {
    openai: !!getSecret('OPENAI_API_KEY'),
    anthropic: !!getSecret('ANTHROPIC_API_KEY'),
    ollama: await ollamaAvailable(baseUrl),
  }
}
