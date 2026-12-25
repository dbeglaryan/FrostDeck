// ---------------------------------------------------------------------------
// guardedFetch — SSRF guard / protocol allowlist / dev-localhost / size cap
// ---------------------------------------------------------------------------
// This is the single shared outbound-fetch guard reused by both network:fetch
// and webhooks:test. If it regresses, both the API Builder and the webhook
// test button lose their SSRF protection at once.
// ---------------------------------------------------------------------------

import { afterEach, describe, expect, it, vi } from 'vitest'

// Mutable dev flag — guardedFetch reads is.dev at call time, so toggling works.
// vi.hoisted lets the hoisted vi.mock factory reference it safely.
const isMock = vi.hoisted(() => ({ dev: false }))
vi.mock('@electron-toolkit/utils', () => ({ is: isMock }))

import { guardedFetch } from './guarded-fetch'

afterEach(() => {
  isMock.dev = false
  vi.unstubAllGlobals()
})

describe('guardedFetch security guard', () => {
  it('blocks non-http(s) protocols without fetching', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const r = await guardedFetch({ url: 'file:///etc/passwd', method: 'GET' })
    expect(r.status).toBe(0)
    expect(r.statusText).toMatch(/HTTP\/HTTPS/i)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('blocks private / internal network URLs (SSRF)', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    for (const url of ['http://192.168.1.10/x', 'http://10.0.0.5/x', 'http://169.254.169.254/latest/meta-data']) {
      const r = await guardedFetch({ url, method: 'GET' })
      expect(r.status).toBe(0)
      expect(r.statusText).toMatch(/private|internal/i)
    }
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('blocks localhost in production but allows it in dev', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response('ok', { status: 200, headers: { 'content-type': 'text/plain' } }),
    )
    vi.stubGlobal('fetch', fetchSpy)

    isMock.dev = false
    const prod = await guardedFetch({ url: 'http://localhost:3000/x', method: 'GET' })
    expect(prod.status).toBe(0)
    expect(prod.statusText).toMatch(/localhost/i)
    expect(fetchSpy).not.toHaveBeenCalled()

    isMock.dev = true
    const dev = await guardedFetch({ url: 'http://localhost:3000/x', method: 'GET' })
    expect(dev.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledOnce()
  })

  it('returns status/body for an allowed public URL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response('{"ok":true}', { status: 201, headers: { 'content-type': 'application/json' } }),
    ))
    const r = await guardedFetch({ url: 'https://api.example.com/x', method: 'POST', body: '{}' })
    expect(r.status).toBe(201)
    expect(r.body).toBe('{"ok":true}')
    expect(r.size).toBeGreaterThan(0)
  })

  it('caps oversized responses', async () => {
    const huge = 'a'.repeat(11 * 1024 * 1024) // 11 MB > 10 MB cap
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(huge, { status: 200 })))
    const r = await guardedFetch({ url: 'https://api.example.com/big', method: 'GET' })
    expect(r.status).toBe(0)
    expect(r.statusText).toMatch(/too large/i)
  })
})
