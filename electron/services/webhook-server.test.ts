import { afterEach, describe, expect, it, vi } from 'vitest'
import * as http from 'http'
import type { Workflow } from '@shared/workflow.types'

vi.mock('electron', () => ({
  BrowserWindow: {
    getFocusedWindow: vi.fn(),
    getAllWindows: vi.fn().mockReturnValue([]),
  },
}))

vi.mock('../db/repositories/workflows.repo', () => ({
  getAllWorkflows: vi.fn().mockReturnValue([]),
}))

vi.mock('./workflow-runner', () => ({
  WorkflowRunner: vi.fn(),
}))

vi.mock('./trigger-conditions', () => ({
  shouldFire: vi.fn().mockReturnValue(true),
}))

import { getAllWorkflows } from '../db/repositories/workflows.repo'
import { buildWebhookRouteIndex, WebhookServer } from './webhook-server'

function makeWorkflow(id: string, path?: string): Workflow {
  return {
    id,
    name: `Workflow ${id}`,
    description: '',
    icon: { type: 'lucide', value: 'Workflow' },
    tags: [],
    nodes: path
      ? [
          {
            id: `${id}-trigger`,
            type: 'webhook-trigger',
            category: 'trigger',
            label: 'Webhook Trigger',
            description: '',
            config: { path },
            position: { x: 0, y: 0 },
            collapsed: false,
            disabled: false,
            breakpoint: false,
          },
        ]
      : [],
    edges: [],
    variables: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    defaultView: 'canvas',
    errorHandling: 'stop',
    maxRetries: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    runCount: 0,
  }
}

describe('buildWebhookRouteIndex', () => {
  it('indexes webhook-trigger paths for O(1) lookup', () => {
    const routes = buildWebhookRouteIndex([
      makeWorkflow('wf-a', '/alpha'),
      makeWorkflow('wf-b', '/beta'),
      makeWorkflow('wf-c'),
    ])

    expect(routes.get('/alpha')?.id).toBe('wf-a')
    expect(routes.get('/beta')?.id).toBe('wf-b')
    expect(routes.has('/missing')).toBe(false)
  })

  it('keeps the first workflow when duplicate paths exist', () => {
    const routes = buildWebhookRouteIndex([
      makeWorkflow('wf-a', '/shared'),
      makeWorkflow('wf-b', '/shared'),
    ])

    expect(routes.get('/shared')?.id).toBe('wf-a')
  })
})

describe('WebhookServer phone/LAN bindings', () => {
  let server: WebhookServer | null = null
  afterEach(async () => {
    if (server) {
      try { await server.stop() } catch { /* noop */ }
      server = null
    }
  })

  async function pickFreePort(): Promise<number> {
    // Pick a random port in the ephemeral range. 5% chance of collision
    // in parallel runs is acceptable for this test's tolerance.
    return 30_000 + Math.floor(Math.random() * 5000)
  }

  it('defaults to localhost binding and reports no LAN URLs', async () => {
    server = new WebhookServer()
    const port = await pickFreePort()
    await server.start(port)
    expect(server.isLanBound()).toBe(false)
    expect(server.getLanUrls()).toEqual([])
  })

  it('binds to 0.0.0.0 when options.bind === "lan" and surfaces LAN URLs', async () => {
    server = new WebhookServer()
    const port = await pickFreePort()
    // LAN binding now requires an auth token (see the LAN-guard tests below).
    await server.start(port, { bind: 'lan', authToken: 's3cret' })
    expect(server.isLanBound()).toBe(true)
    const urls = server.getLanUrls()
    // We can't predict the machine's IP but every URL returned must point
    // to the port we chose and look like `http://x.x.x.x:PORT`.
    for (const u of urls) {
      expect(u.url).toMatch(/^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/)
      expect(u.url.endsWith(`:${port}`)).toBe(true)
    }
  })

  it('rejects requests without the configured auth token', async () => {
    server = new WebhookServer()
    const port = await pickFreePort()
    await server.start(port, { bind: 'localhost', authToken: 's3cret' })

    const res = await fetch(`http://127.0.0.1:${port}/webhook`, { method: 'POST' })
    expect(res.status).toBe(401)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/auth token/i)
  })

  it('accepts the auth token via ?token= query', async () => {
    server = new WebhookServer()
    const port = await pickFreePort()
    await server.start(port, { bind: 'localhost', authToken: 's3cret' })
    // No workflow registered → expect 404 (not 401), proving the token was
    // accepted and the request flowed past the auth gate.
    const res = await fetch(`http://127.0.0.1:${port}/some-path?token=s3cret`)
    expect(res.status).toBe(404)
  })

  it('accepts the auth token via X-Auth-Token header', async () => {
    server = new WebhookServer()
    const port = await pickFreePort()
    await server.start(port, { bind: 'localhost', authToken: 's3cret' })
    const res = await fetch(`http://127.0.0.1:${port}/some-path`, {
      headers: { 'X-Auth-Token': 's3cret' },
    })
    expect(res.status).toBe(404) // past auth, no workflow for path
  })

  it('handles OPTIONS preflight for browser / shortcut clients', async () => {
    server = new WebhookServer()
    const port = await pickFreePort()
    await server.start(port, { authToken: 's3cret' })
    const res = await fetch(`http://127.0.0.1:${port}/webhook`, { method: 'OPTIONS', headers: { Origin: 'https://example.com' } })
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.headers.get('access-control-allow-headers') ?? '').toMatch(/X-Auth-Token/i)
  })

  it('refuses to bind to the LAN without an auth token', async () => {
    server = new WebhookServer()
    await expect(server.start(0, { bind: 'lan' })).rejects.toThrow(/without an auth token/i)
    expect(server.isRunning()).toBe(false)
    expect(server.isLanBound()).toBe(false)
  })

  it('refuses to bind to the LAN with a whitespace-only token', async () => {
    server = new WebhookServer()
    await expect(server.start(0, { bind: 'lan', authToken: '   ' })).rejects.toThrow(
      /without an auth token/i,
    )
    expect(server.isRunning()).toBe(false)
  })

  it('allows LAN binding when a real auth token is provided', async () => {
    server = new WebhookServer()
    const port = await pickFreePort()
    await server.start(port, { bind: 'lan', authToken: 's3cret' })
    expect(server.isRunning()).toBe(true)
    expect(server.isLanBound()).toBe(true)
  })

  it('without a token, refuses web pages, which can reach this computer through the browser', async () => {
    server = new WebhookServer()
    const port = await pickFreePort()
    await server.start(port)
    const url = `http://127.0.0.1:${port}/some-path`
    for (const headers of [{ Origin: 'https://example.com' }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
      const res = await fetch(url, { method: 'POST', headers: headers as Record<string, string> })
      expect(res.status).toBe(403)
      expect(res.headers.get('access-control-allow-origin')).toBeNull()
    }
    // A name of another site that points to this computer (DNS rebinding).
    const status = await new Promise((done) => {
      http.get({ host: '127.0.0.1', port, path: '/some-path', headers: { Host: 'evil.example:80' } }, (res) => { res.resume(); done(res.statusCode) })
    })
    expect(status).toBe(403)
    // Programs, and pages on this computer.
    expect((await fetch(url)).status).toBe(404)
    expect((await fetch(url, { headers: { Origin: `http://localhost:${port}` } })).status).toBe(404)
  })

  it('answers only the method that the workflow asks for', async () => {
    const workflow = makeWorkflow('wf-a', '/alpha')
    workflow.nodes[0].config = { path: '/alpha', method: 'POST' }
    vi.mocked(getAllWorkflows).mockReturnValue([workflow])
    server = new WebhookServer()
    const port = await pickFreePort()
    await server.start(port)
    expect((await fetch(`http://127.0.0.1:${port}/alpha`)).status).toBe(405)
    expect((await fetch(`http://127.0.0.1:${port}/alpha`, { method: 'POST' })).status).toBe(200)
    vi.mocked(getAllWorkflows).mockReturnValue([])
  })
})
