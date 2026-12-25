// ---------------------------------------------------------------------------
// FrostDeck — guarded outbound fetch
// ---------------------------------------------------------------------------
// The single SSRF-guarded, rate-limited, size-capped HTTP fetch used for any
// renderer-initiated outbound request (the API Builder's network:fetch and the
// webhook test button). Keeping it in one place means both callers share the
// exact same guard and the SAME rate-limit budget — a second copy would be
// free to drift (e.g. forget the dev-only localhost carve-out) or spin its own
// limiter and double the effective request budget.
// ---------------------------------------------------------------------------

import { is } from '@electron-toolkit/utils'
import { isPrivateUrl } from './path-validation'
import { RateLimiter } from './rate-limiter'
import type { NetworkFetchResult } from '@shared/preload-api'

/** Shared 60-request / 60-second budget for ALL guarded outbound fetches. */
export const networkFetchLimiter = new RateLimiter()

const MAX_RESPONSE_SIZE = 10 * 1024 * 1024 // 10 MB

export interface GuardedFetchOptions {
  url: string
  method: string
  headers?: Record<string, string>
  body?: string
}

/**
 * Perform an outbound HTTP(S) request with SSRF protection, protocol
 * allow-listing, a shared rate limit and a response-size cap. Never throws —
 * every failure mode returns a NetworkFetchResult with status 0 and an
 * explanatory statusText, matching the original network:fetch contract.
 */
export async function guardedFetch(options: GuardedFetchOptions): Promise<NetworkFetchResult> {
  // Rate limit: 60 requests per 60 seconds (shared across all callers).
  if (!networkFetchLimiter.check(60, 60_000)) {
    return { status: 0, statusText: 'Rate limit exceeded, try again shortly', headers: {}, body: '', time: 0, size: 0 }
  }

  const startTime = Date.now()
  try {
    // Security: validate URL and block SSRF to private/internal networks
    let parsedUrl: URL
    try {
      parsedUrl = new URL(options.url)
    } catch {
      return { status: 0, statusText: 'Invalid URL', headers: {}, body: '', time: 0, size: 0 }
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return { status: 0, statusText: 'Only HTTP/HTTPS protocols allowed', headers: {}, body: '', time: 0, size: 0 }
    }

    // SSRF check via shared utility (allow localhost in dev only)
    const { hostname } = parsedUrl
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      if (!is.dev) {
        return { status: 0, statusText: 'Blocked: localhost access restricted in production', headers: {}, body: '', time: 0, size: 0 }
      }
    } else if (isPrivateUrl(options.url)) {
      console.warn(`[FrostDeck] guardedFetch BLOCKED private URL: ${options.url}`)
      return { status: 0, statusText: 'Blocked: private/internal network', headers: {}, body: '', time: 0, size: 0 }
    }

    const fetchOptions: RequestInit = {
      method: options.method,
      headers: options.headers,
    }
    if (options.body && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(options.method)) {
      fetchOptions.body = options.body
    }
    const response = await fetch(options.url, fetchOptions)
    const body = await response.text()
    const time = Date.now() - startTime
    const size = new TextEncoder().encode(body).length

    // Cap response size
    if (size > MAX_RESPONSE_SIZE) {
      return { status: 0, statusText: `Response too large (${(size / 1024 / 1024).toFixed(1)} MB, limit 10 MB)`, headers: {}, body: '', time, size }
    }

    const headersObj: Record<string, string> = {}
    response.headers.forEach((value, key) => {
      headersObj[key] = value
    })
    return {
      status: response.status,
      statusText: response.statusText,
      headers: headersObj,
      body,
      time,
      size,
    }
  } catch (err) {
    const time = Date.now() - startTime
    return {
      status: 0,
      statusText: err instanceof Error ? err.message : String(err),
      headers: {},
      body: '',
      time,
      size: 0,
    }
  }
}
