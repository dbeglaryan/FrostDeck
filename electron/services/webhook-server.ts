// ---------------------------------------------------------------------------
// FrostDeck  -  Built-in Webhook Receiver Server
// ---------------------------------------------------------------------------
//
// An HTTP server that listens for incoming requests and triggers the matching
// workflow. Routes are matched by looking for a `webhook-trigger` node in each
// workflow whose `config.path` equals the incoming request path.
//

import http from 'http'
import { BrowserWindow } from 'electron'
import * as os from 'os'
import * as workflowsRepo from '../db/repositories/workflows.repo'
import { WorkflowRunner } from './workflow-runner'
import { shouldFire } from './trigger-conditions'
import type { Workflow } from '@shared/workflow.types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface WebhookRequestData {
  body: unknown
  headers: Record<string, string>
  method: string
  path: string
  query: Record<string, string>
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MAX_BODY_SIZE = 1_048_576 // 1 MB
const MAX_REQUESTS_PER_MINUTE = 60
const MAX_CONCURRENT_RUNNERS = 10
const WORKFLOW_ROUTE_CACHE_TTL_MS = 5_000

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

const rateLimitMap = new Map<string, number[]>()

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const windowMs = 60_000
  const timestamps = rateLimitMap.get(ip) ?? []
  const recent = timestamps.filter(t => now - t < windowMs)
  recent.push(now)
  rateLimitMap.set(ip, recent)
  // Clean stale entries periodically
  if (rateLimitMap.size > 1000) {
    for (const [key, val] of rateLimitMap) {
      const filtered = val.filter(t => now - t < windowMs)
      if (filtered.length === 0) rateLimitMap.delete(key)
      else rateLimitMap.set(key, filtered)
    }
  }
  return recent.length > MAX_REQUESTS_PER_MINUTE
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Parse query string from a URL path like /foo?a=1&b=2 */
function parseQuery(search: string): Record<string, string> {
  const query: Record<string, string> = {}
  if (!search) return query
  const params = new URLSearchParams(search)
  params.forEach((value, key) => {
    query[key] = value
  })
  return query
}

/** Read request body as a string (with size limit) */
function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let totalSize = 0
    req.on('data', (chunk: Buffer) => {
      totalSize += chunk.length
      if (totalSize > MAX_BODY_SIZE) {
        req.destroy()
        reject(new Error('Request body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i

/**
 * A page in the browser can send requests to this computer, also when it comes
 * from the internet. True for those, and for a foreign name that points here.
 */
function comesFromAWebPage(headers: http.IncomingHttpHeaders): boolean {
  if (!LOCAL_HOST.test(headers.host ?? '')) return true
  const { origin } = headers
  if (origin) {
    try {
      if (!LOCAL_HOST.test(new URL(origin).host)) return true
    } catch {
      return true
    }
  }
  // A picture or a link on a page sends no origin, but the browser says where it comes from.
  return !origin && headers['sec-fetch-site'] === 'cross-site'
}

/** Compare two strings in constant time to avoid leaking token length. */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export function buildWebhookRouteIndex(workflows: Workflow[]): Map<string, Workflow> {
  const routes = new Map<string, Workflow>()

  for (const workflow of workflows) {
    if (!Array.isArray(workflow.nodes)) continue
    for (const node of workflow.nodes) {
      if (
        node.type !== 'webhook-trigger' ||
        !node.config ||
        typeof node.config !== 'object'
      ) {
        continue
      }

      const routePath = (node.config as Record<string, unknown>).path
      if (typeof routePath !== 'string' || routePath.trim().length === 0) continue
      if (!routes.has(routePath)) {
        routes.set(routePath, workflow)
      }
    }
  }

  return routes
}

// ---------------------------------------------------------------------------
// WebhookServer
// ---------------------------------------------------------------------------

export interface WebhookServerOptions {
  /**
   * Bind interface:
   *   - 'localhost' (default, safe) — only this machine can hit the server
   *   - 'lan'                       — bind 0.0.0.0 so phones and other
   *                                   devices on the same Wi-Fi can call it
   */
  bind?: 'localhost' | 'lan'
  /**
   * Optional shared secret. When set, incoming requests must include it as
   * `?token=...` in the query string OR `X-Auth-Token: <token>` header.
   * Required in practice when `bind === 'lan'`.
   */
  authToken?: string
}

export class WebhookServer {
  private server: http.Server | null = null
  private port: number = 8765
  private bindAddress: string = '127.0.0.1'
  private authToken: string = ''
  private runners = new Map<string, WorkflowRunner>()
  private workflowRoutes = new Map<string, Workflow>()
  private workflowRoutesUpdatedAt = 0

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  start(port: number, options: WebhookServerOptions = {}): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.server) {
        resolve()
        return
      }

      this.port = port
      this.bindAddress = options.bind === 'lan' ? '0.0.0.0' : '127.0.0.1'
      this.authToken = (options.authToken ?? '').trim()

      // Refuse to expose the server to the LAN without an auth token — an
      // empty token on 0.0.0.0 means any device on the network can trigger
      // every webhook. Localhost-only binding may run token-less.
      if (this.bindAddress === '0.0.0.0' && !this.authToken) {
        this.bindAddress = '127.0.0.1'
        this.port = 0
        reject(
          new Error(
            'Other devices can not use it without an auth token. ' +
              'Press Generate to make one, or turn off other devices.',
          ),
        )
        return
      }

      this.refreshWorkflowRoutes()

      const server = http.createServer((req, res) => {
        this.handleRequest(req, res).catch((err) => {
          console.error('[WebhookServer] Unhandled request error:', err)
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Internal server error' }))
          }
        })
      })

      server.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') {
          reject(new Error(`Port ${port} is already in use. Choose a different port.`))
        } else {
          reject(err)
        }
      })

      server.listen(port, this.bindAddress, () => {
        this.server = server
        const scope = this.bindAddress === '0.0.0.0' ? 'LAN-reachable' : 'localhost-only'
        console.log(`[WebhookServer] Listening on http://${this.bindAddress}:${port} (${scope})`)
        resolve()
      })
    })
  }

  /** Reachable URLs from other devices on the same LAN, keyed by interface. */
  getLanUrls(): Array<{ interface: string; url: string }> {
    if (!this.server || this.bindAddress !== '0.0.0.0') return []
    const ifaces = os.networkInterfaces()
    const results: Array<{ interface: string; url: string }> = []
    for (const [name, list] of Object.entries(ifaces)) {
      if (!list) continue
      for (const info of list) {
        // Only IPv4, non-internal, non-link-local
        if (info.family !== 'IPv4' || info.internal) continue
        if (info.address.startsWith('169.254.')) continue
        results.push({ interface: name, url: `http://${info.address}:${this.port}` })
      }
    }
    return results
  }

  /** Whether the server is currently bound in LAN mode. */
  isLanBound(): boolean {
    return this.bindAddress === '0.0.0.0'
  }

  stop(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.server) {
        resolve()
        return
      }

      this.server.close((err) => {
        if (err) {
          reject(err)
        } else {
          this.server = null
          this.workflowRoutes.clear()
          this.workflowRoutesUpdatedAt = 0
          console.log('[WebhookServer] Stopped')
          resolve()
        }
      })
    })
  }

  isRunning(): boolean {
    return this.server !== null && this.server.listening
  }

  getPort(): number {
    return this.port
  }

  refreshWorkflowRoutes(): void {
    try {
      this.workflowRoutes = buildWebhookRouteIndex(workflowsRepo.getAllWorkflows())
      this.workflowRoutesUpdatedAt = Date.now()
    } catch (err) {
      console.error('[WebhookServer] Error rebuilding workflow routes:', err)
      this.workflowRoutes.clear()
      this.workflowRoutesUpdatedAt = 0
    }
  }

  // -------------------------------------------------------------------------
  // Request Handler
  // -------------------------------------------------------------------------

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    // Without a token nothing else tells a web page from a program, so web pages stay out.
    if (!this.authToken && comesFromAWebPage(req.headers)) {
      res.writeHead(403, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Web pages can call this server only with a token' }))
      return
    }

    // Permissive CORS so iOS Shortcuts / Android HTTP clients don't hit
    // preflight failures when calling from a browser context.
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Auth-Token')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    // Rate limiting
    const clientIp = req.socket.remoteAddress ?? 'unknown'
    if (isRateLimited(clientIp)) {
      res.writeHead(429, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Too many requests' }))
      return
    }

    // Parse path and query string
    const rawUrl = req.url ?? '/'
    const urlObj = new URL(rawUrl, `http://127.0.0.1:${this.port}`)
    const requestPath = urlObj.pathname
    const query = parseQuery(urlObj.search)

    // Normalise headers
    const headers: Record<string, string> = {}
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === 'string') headers[k] = v
      else if (Array.isArray(v)) headers[k] = v.join(', ')
    }

    // Auth token enforcement — when a global token is set, every request
    // must supply it via `?token=...` or `X-Auth-Token`. Constant-time
    // compare to avoid timing leaks.
    if (this.authToken) {
      const supplied = (query.token ?? headers['x-auth-token'] ?? '').trim()
      if (!constantTimeEqual(supplied, this.authToken)) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Missing or invalid auth token' }))
        return
      }
    }
    // The token opened the door. It must not end up in run logs or replies.
    delete query.token
    delete headers['x-auth-token']

    // Read body (with size limit)
    let rawBody: string
    try {
      rawBody = await readBody(req)
    } catch {
      res.writeHead(413, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Request body too large' }))
      return
    }
    let body: unknown = rawBody
    const contentType = headers['content-type'] ?? ''
    if (contentType.includes('application/json') && rawBody.trim()) {
      try {
        body = JSON.parse(rawBody)
      } catch {
        // Keep as string if JSON parse fails
      }
    }

    const requestData: WebhookRequestData = {
      body,
      headers,
      method: req.method ?? 'GET',
      path: requestPath,
      query,
    }

    // Look up matching workflow
    const workflow = this.resolveWorkflowForPath(requestPath)
    if (!workflow) {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'No workflow registered for this path', path: requestPath }))
      return
    }

    // Pull trigger config up once — decides response mode + condition gating.
    const triggerNode = workflow.nodes.find((n) => n.type === 'webhook-trigger')
    const trigCfg = (triggerNode?.config ?? {}) as {
      method?: string
      responseMode?: 'immediate' | 'await-result'
      responseTimeoutMs?: number
      responseNodeId?: string
      responseContentType?: 'json' | 'text' | 'html'
    }
    if (trigCfg.method && trigCfg.method.toUpperCase() !== requestData.method) {
      res.writeHead(405, { 'Content-Type': 'application/json', Allow: trigCfg.method.toUpperCase() })
      res.end(JSON.stringify({ error: `This workflow answers ${trigCfg.method.toUpperCase()} only` }))
      return
    }
    const responseMode = trigCfg.responseMode === 'await-result' ? 'await-result' : 'immediate'
    const responseTimeoutMs = Math.min(
      Math.max(Number(trigCfg.responseTimeoutMs) || 30_000, 1_000),
      120_000,
    )
    const responseNodeId = trigCfg.responseNodeId
    const responseContentType =
      trigCfg.responseContentType === 'text' ? 'text/plain; charset=utf-8' :
      trigCfg.responseContentType === 'html' ? 'text/html; charset=utf-8' :
      'application/json'

    // Trigger-condition gating (cooldown, if-expression, etc.)
    if (!shouldFire(workflow.id, triggerNode?.config ?? {})) {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ received: true, skipped: true, reason: 'trigger conditions not met' }))
      return
    }

    if (responseMode === 'immediate') {
      // Classic behavior: ack immediately and run in the background.
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ received: true, workflowId: workflow.id }))
      this.triggerWorkflow(workflow, requestData)
      return
    }

    // Await-result mode: hold the connection until the workflow finishes
    // (or we hit the timeout) and return the chosen node's output.
    try {
      const result = await Promise.race([
        this.runAndCollect(workflow, requestData, responseNodeId),
        new Promise<{ timedOut: true }>((resolveTimeout) => {
          setTimeout(() => resolveTimeout({ timedOut: true }), responseTimeoutMs)
        }),
      ])

      if ('timedOut' in result) {
        res.writeHead(504, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          error: 'Workflow did not complete in time',
          timeoutMs: responseTimeoutMs,
        }))
        return
      }

      if (result.error) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: result.error, workflowId: workflow.id }))
        return
      }

      const payload = result.output
      res.writeHead(200, { 'Content-Type': responseContentType })
      if (responseContentType.startsWith('application/json')) {
        res.end(JSON.stringify(payload ?? { received: true, workflowId: workflow.id }))
      } else {
        // text/plain or text/html — return a string representation.
        const str = typeof payload === 'string'
          ? payload
          : (payload === null || payload === undefined ? '' : JSON.stringify(payload))
        res.end(str)
      }
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: String((err as Error)?.message ?? err) }))
      }
    }
  }

  /**
   * Run a workflow synchronously and return the output of the chosen node.
   * When `responseNodeId` is blank we return the full `nodeOutputs` map so
   * phone-side shortcuts can pick any field via JSON access.
   *
   * Steps read the request as `{{trigger.body.foo}}` / `{{trigger.query.bar}}`.
   */
  private async runAndCollect(
    workflow: Workflow,
    requestData: WebhookRequestData,
    responseNodeId: string | undefined,
  ): Promise<{ output: unknown; error?: string }> {
    const windows = BrowserWindow.getAllWindows()
    const mainWindow = windows[0] ?? null
    // The runner signature is `new WorkflowRunner(window)` — pass the active
    // BrowserWindow if we have one (for status events) or null for headless.
    const runner = new WorkflowRunner(mainWindow)

    // Seed the same `webhook_*` variables the async path uses — keeps the
    // workflow author's {{webhook_body}} / {{webhook_query}} expressions
    // portable between immediate and await-result modes.
    const seeded: Workflow = {
      ...workflow,
      variables: [
        ...(Array.isArray(workflow.variables) ? workflow.variables : []),
        ...Object.entries({
          webhook_body: requestData.body,
          webhook_headers: requestData.headers,
          webhook_method: requestData.method,
          webhook_path: requestData.path,
          webhook_query: requestData.query,
        }).map(([name, defaultValue]) => ({
          id: `__wh_${name}`,
          name,
          type: 'string' as const,
          defaultValue: typeof defaultValue === 'string' ? defaultValue : JSON.stringify(defaultValue),
          description: 'Injected by webhook receiver',
        })),
      ],
    }

    const runId = `wh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    this.runners.set(runId, runner)
    if (this.runners.size > MAX_CONCURRENT_RUNNERS) {
      const oldestKey = this.runners.keys().next().value
      if (oldestKey && oldestKey !== runId) {
        try { this.runners.get(oldestKey)?.stop() } catch { /* noop */ }
        this.runners.delete(oldestKey)
      }
    }

    try {
      // execute() returns the truthful terminal status; if the workflow failed,
      // the HTTP caller must get an error, not a 200 with partial outputs.
      const result = await runner.execute(seeded, { ...requestData })
      if (result.status !== 'success') {
        return { output: null, error: result.error ?? `Workflow ${result.status}` }
      }
      const outputs = result.outputs
      let payload: unknown
      if (responseNodeId && responseNodeId in outputs) {
        payload = outputs[responseNodeId]
      } else {
        // No explicit response node — return the whole outputs map so
        // callers can pick any field (`.lastNodeId.content` etc.).
        payload = outputs
      }
      return { output: payload }
    } catch (err) {
      return { output: null, error: (err as Error)?.message ?? String(err) }
    } finally {
      this.runners.delete(runId)
    }
  }

  private resolveWorkflowForPath(requestPath: string): Workflow | null {
    const cacheExpired =
      Date.now() - this.workflowRoutesUpdatedAt > WORKFLOW_ROUTE_CACHE_TTL_MS
    if (cacheExpired || this.workflowRoutes.size === 0) {
      this.refreshWorkflowRoutes()
    }

    return this.workflowRoutes.get(requestPath) ?? null
  }

  private triggerWorkflow(workflow: Workflow, requestData: WebhookRequestData): void {
    if (this.runners.size >= MAX_CONCURRENT_RUNNERS) {
      console.warn('[WebhookServer] Max concurrent runners reached, skipping workflow execution')
      return
    }

    const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    if (!window) {
      console.error('[WebhookServer] Cannot execute workflow: no browser window available')
      return
    }

    const runnerId = `${workflow.id}-${Date.now()}`
    const runner = new WorkflowRunner(window)
    this.runners.set(runnerId, runner)

    // Inject request data as initial workflow variables
    const initialContext = {
      webhook_body: requestData.body,
      webhook_headers: requestData.headers,
      webhook_method: requestData.method,
      webhook_path: requestData.path,
      webhook_query: requestData.query,
    }

    // Merge the incoming data into the workflow's variables by pre-populating
    // trigger node output — WorkflowRunner.execute reads workflow.variables for
    // defaults, so we patch a copy of the workflow with the injected values.
    const patchedWorkflow: Workflow = {
      ...workflow,
      variables: [
        ...(Array.isArray(workflow.variables) ? workflow.variables : []),
        ...Object.entries(initialContext).map(([name, defaultValue]) => ({
          id: `__wh_${name}`,
          name,
          type: 'string' as const,
          defaultValue: typeof defaultValue === 'string' ? defaultValue : JSON.stringify(defaultValue),
          description: 'Injected by webhook receiver',
        })),
      ],
    }

    runner
      .execute(patchedWorkflow, { ...requestData })
      .then((result) => {
        if (result.status === 'success') {
          console.log(`[WebhookServer] Workflow ${workflow.id} completed successfully`)
        } else {
          console.error(`[WebhookServer] Workflow ${workflow.id} ${result.status}: ${result.error ?? ''}`)
        }
      })
      .catch((err) => {
        console.error(`[WebhookServer] Workflow ${workflow.id} failed:`, err)
      })
      .finally(() => {
        this.runners.delete(runnerId)
      })
  }
}

// ---------------------------------------------------------------------------
// Singleton
// ---------------------------------------------------------------------------

export const webhookServer = new WebhookServer()
