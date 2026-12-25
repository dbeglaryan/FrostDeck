import {
  assertSafeWorkflowUrl,
} from '../workflow-execution-guards'
import type { WorkflowExecutorResult } from './types'

function parseResponseBody(text: string, contentType: string): unknown {
  if (!/[/+]json/.test(contentType) || !text) return text
  return JSON.parse(text)
}

/** `expected` is a list like "200, 201, 300-399". Without one, any 2xx is fine. */
function statusIsExpected(status: number, expected: string): boolean {
  const ranges = expected.match(/\d+(\s*-\s*\d+)?/g) ?? ['200-299']
  return ranges.some((range) => {
    const [from, to = from] = range.split('-').map(Number)
    return status >= from && status <= to
  })
}

export async function executeHttpRequest(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = String(config.url ?? '')
  const method = String(config.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = { ...((config.headers as Record<string, string>) ?? {}) }
  const body = config.graphqlMode
    ? JSON.stringify({ query: String(config.graphqlQuery ?? ''), variables: JSON.parse(String(config.graphqlVariables || '{}')) })
    : config.body !== undefined ? String(config.body) : undefined

  if (!url) throw new Error('HTTP request failed: no URL configured')

  const authType = String(config.authType ?? 'none')
  let resolvedUrl = assertSafeWorkflowUrl(url, 'HTTP request URL')
  if (authType === 'bearer') {
    const token = String(config.authToken ?? config.bearerToken ?? config.token ?? '')
    if (!token) throw new Error('HTTP request failed: bearer auth configured but no token provided')
    headers['Authorization'] = `Bearer ${token}`
  } else if (authType === 'basic') {
    const user = String(config.authUser ?? config.basicUser ?? config.username ?? '')
    const pass = String(config.authPass ?? config.basicPass ?? config.password ?? '')
    if (!user) throw new Error('HTTP request failed: basic auth configured but no username provided')
    const encoded = Buffer.from(`${user}:${pass}`).toString('base64')
    headers['Authorization'] = `Basic ${encoded}`
  } else if (authType === 'api-key' || authType === 'apikey') {
    const headerName = String(config.authHeaderName ?? config.authKeyName ?? config.apiKeyName ?? 'X-API-Key')
    const apiKey = String(config.authKey ?? config.authKeyValue ?? config.apiKeyValue ?? '')
    if (!apiKey) throw new Error('HTTP request failed: API key auth configured but no key value provided')
    const location = String(config.apiKeyLocation ?? config.authKeyLocation ?? 'header')
    if (location === 'query') {
      const separator = resolvedUrl.includes('?') ? '&' : '?'
      resolvedUrl = `${resolvedUrl}${separator}${encodeURIComponent(headerName)}=${encodeURIComponent(apiKey)}`
    } else {
      headers[headerName] = apiKey
    }
  }

  const fetchOptions: RequestInit = {
    method,
    headers,
    redirect: config.followRedirects === false ? 'manual' : 'follow',
  }
  const startedAt = Date.now()

  if (body && method !== 'GET' && method !== 'HEAD') {
    fetchOptions.body = body
    if (config.contentType && !Object.keys(headers).some((name) => name.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = String(config.contentType)
    }
  }

  let abortController: AbortController | undefined
  let timeoutTimer: ReturnType<typeof setTimeout> | undefined
  const timeoutMs = config.timeout ? Number(config.timeout) : undefined

  if (timeoutMs && timeoutMs > 0) {
    abortController = new AbortController()
    fetchOptions.signal = abortController.signal
    timeoutTimer = setTimeout(() => abortController!.abort(), timeoutMs)
  }

  try {
    resolvedUrl = assertSafeWorkflowUrl(resolvedUrl, 'HTTP request URL')
    const response = await fetch(resolvedUrl, fetchOptions)
    const responseBody = parseResponseBody(await response.text(), response.headers.get('content-type') ?? '')

    const result = {
      status: response.status,
      ok: response.ok,
      statusText: response.statusText,
      headers: Object.fromEntries(response.headers.entries()),
      body: responseBody,
      json: typeof responseBody === 'string' ? null : responseBody,
      time: Date.now() - startedAt,
    }

    if (!statusIsExpected(response.status, String(config.validateStatus ?? ''))) {
      throw new Error(`HTTP request failed: ${response.status} ${response.statusText} at ${resolvedUrl}`)
    }

    return { output: result, activeHandle: undefined }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`HTTP request failed: timeout after ${timeoutMs}ms at ${resolvedUrl}`)
    }
    throw err
  } finally {
    if (timeoutTimer) clearTimeout(timeoutTimer)
  }
}

export async function executeWebhookSend(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = String(config.url ?? '')
  const method = String(config.method ?? 'POST').toUpperCase()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((config.headers as Record<string, string>) ?? {}),
  }

  if (!url) throw new Error('Webhook send failed: no URL configured')
  const safeUrl = assertSafeWorkflowUrl(url, 'Webhook URL')

  let body: string | undefined
  if (config.payload !== undefined) {
    body = typeof config.payload === 'object'
      ? JSON.stringify(config.payload)
      : String(config.payload)
  }

  try {
    const response = await fetch(safeUrl, { method, headers, body })
    const contentType = response.headers.get('content-type') ?? ''
    let responseBody: unknown

    if (contentType.includes('application/json')) {
      responseBody = await response.json()
    } else {
      responseBody = await response.text()
    }

    const result = {
      status: response.status,
      body: responseBody,
      headers: Object.fromEntries(response.headers.entries()),
    }

    if (!response.ok) {
      throw new Error(
        `Webhook send failed: ${response.status} ${response.statusText} at ${safeUrl}`,
      )
    }

    return { output: result, activeHandle: undefined }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Webhook send failed:')) {
      throw err
    }
    throw new Error(
      `Webhook send failed at ${safeUrl}: ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}
