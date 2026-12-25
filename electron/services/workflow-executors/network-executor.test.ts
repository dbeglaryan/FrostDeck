import { afterEach, describe, expect, it, vi } from 'vitest'
import { executeHttpRequest, executeWebhookSend } from './network-executor'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('network executor', () => {
  it('blocks metadata HTTP requests before fetch', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      executeHttpRequest({ url: 'http://169.254.169.254/latest/meta-data' }),
    ).rejects.toThrow(/metadata host/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends webhook payloads through the guarded URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeWebhookSend({
      url: 'https://example.com/webhook',
      payload: { hello: 'world' },
    })

    expect(result.output).toMatchObject({ status: 200, body: { ok: true } })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.com/webhook',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ hello: 'world' }),
      }),
    )
  })
})
