// ---------------------------------------------------------------------------
// FrostDeck  -  Utility Executor
// ---------------------------------------------------------------------------
// Node types handled here:
//   base64        — encode / decode base64 strings
//   json-path     — extract a value using dot-path / JSONPath notation
//   generate-uuid — generate one or more RFC-4122 v4 UUIDs
//   web-scrape    — fetch a URL and return plain-text + meta
// ---------------------------------------------------------------------------

import { randomUUID } from 'crypto'
import type { WorkflowExecutorResult } from './types'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createResult(output: unknown): WorkflowExecutorResult {
  return { output, activeHandle: undefined }
}

/** Traverse an object using dot/bracket notation: "users[0].name" or "$.users[0].name" */
function extractByPath(obj: unknown, rawPath: string): unknown {
  // Strip leading "$." or "$" (JSONPath style)
  const normalized = rawPath.replace(/^\$\.?/, '').replace(/\[(\d+)\]/g, '.$1')
  const keys = normalized.split('.').filter(Boolean)
  let current = obj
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
// Base64 encode / decode
// ---------------------------------------------------------------------------

export async function executeBase64(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = String(config.input ?? '')
  const operation = String(config.operation ?? 'encode')

  if (!input) throw new Error('Base64: no input provided')

  if (operation === 'encode') {
    const result = Buffer.from(input, 'utf-8').toString('base64')
    return createResult({ result, operation: 'encode', length: result.length })
  }

  // decode
  try {
    const result = Buffer.from(input, 'base64').toString('utf-8')
    return createResult({ result, operation: 'decode', length: result.length })
  } catch (err) {
    throw new Error(
      `Base64 decode failed: ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}

// ---------------------------------------------------------------------------
// JSON path extraction
// ---------------------------------------------------------------------------

export async function executeJsonPath(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const pathExpr = String(config.path ?? '')
  const raw = config.data ?? config.input

  if (!pathExpr) throw new Error('JSON Path: no path expression provided')

  // Parse the data if it's a string
  let data: unknown
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw)
    } catch {
      throw new Error('JSON Path: "data" is not valid JSON')
    }
  } else {
    data = raw
  }

  const value = extractByPath(data, pathExpr)
  const found = value !== undefined

  if (!found && config.required === true) {
    throw new Error(`JSON Path: path "${pathExpr}" not found in data`)
  }

  return createResult({
    value,
    found,
    path: pathExpr,
    type: value === null ? 'null' : typeof value,
  })
}

// ---------------------------------------------------------------------------
// UUID generation
// ---------------------------------------------------------------------------

export async function executeGenerateUuid(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const count = Math.max(1, Math.min(100, Number(config.count ?? 1)))
  const uuids = Array.from({ length: count }, () => randomUUID())

  return createResult({
    uuid: uuids[0],
    uuids,
    count,
  })
}

// ---------------------------------------------------------------------------
// Web scrape — fetch URL, return text + metadata
// ---------------------------------------------------------------------------

export async function executeWebScrape(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = String(config.url ?? '').trim()
  const selector = String(config.selector ?? '').trim()
  const timeoutMs = Math.max(5_000, Math.min(60_000, Number(config.timeoutMs ?? 15_000)))
  const returnFormat = String(config.returnFormat ?? 'text') as 'text' | 'html' | 'json'

  if (!url) throw new Error('Web Scrape: no URL provided')
  if (!/^https?:\/\//i.test(url)) throw new Error('Web Scrape: URL must start with http:// or https://')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'FrostDeck/1.0 (+https://github.com/dbeglaryan/FrostDeck)',
        Accept: returnFormat === 'json' ? 'application/json' : 'text/html,text/plain,*/*',
      },
    })

    clearTimeout(timer)

    if (!res.ok) {
      throw new Error(`Web Scrape: server returned ${res.status} ${res.statusText}`)
    }

    const contentType = res.headers.get('content-type') ?? ''
    const rawBody = await res.text()

    // Strip HTML tags to get plain text if caller wants text
    let text = rawBody
    if (returnFormat === 'text' && contentType.includes('html')) {
      text = rawBody
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&nbsp;/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
    }

    // Extract title from HTML
    const titleMatch = rawBody.match(/<title[^>]*>([^<]*)<\/title>/i)
    const title = titleMatch ? titleMatch[1].trim() : null

    // Apply selector (naive — extract first matching tag content)
    let selected: string | null = null
    if (selector) {
      const tagMatch = selector.match(/^([a-z][a-z0-9]*)/i)
      const tagName = tagMatch ? tagMatch[1] : null
      if (tagName) {
        const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\/${tagName}>`, 'i')
        const m = rawBody.match(re)
        if (m) {
          selected = m[1].replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, ' ').trim()
        }
      }
    }

    if (returnFormat === 'json') {
      try {
        return createResult({
          data: JSON.parse(rawBody),
          statusCode: res.status,
          url,
        })
      } catch {
        throw new Error('Web Scrape: response is not valid JSON (use returnFormat: "text" instead)')
      }
    }

    return createResult({
      text: selected ?? text,
      html: returnFormat === 'html' ? rawBody : null,
      title,
      url,
      statusCode: res.status,
      contentType,
      length: text.length,
      selected: selected !== null,
    })
  } catch (err) {
    clearTimeout(timer)
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Web Scrape: request timed out after ${timeoutMs}ms`)
    }
    throw err
  }
}
