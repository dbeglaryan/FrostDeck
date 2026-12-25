// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Execution Engine
// ---------------------------------------------------------------------------

import { BrowserWindow, shell, Notification, clipboard } from 'electron'
import { getSecret } from './secrets-vault'
import { resultVariable, toStepSettings } from './step-settings'
import { spawn } from 'child_process'
import * as path from 'path'
import * as os from 'os'
import { randomUUID } from 'crypto'
import { rm, writeFile } from 'fs/promises'
import * as workflowsRepo from '../db/repositories/workflows.repo'
import * as macrosRepo from '../db/repositories/macros.repo'
import * as inputSimulator from './input-simulator'
import type {
  Workflow,
  WorkflowNode,
  WorkflowEdge,
  WorkflowNodeStatus,
} from '@shared/workflow.types'
import {
  validateWorkflowForExecution,
  validateWorkflowNodeConfigForExecution,
} from '@shared/workflow-runtime-schemas'
import {
  assertSafeWorkflowPath,
  assertSafeWorkflowUrl,
} from './workflow-execution-guards'
import {
  executeCopyFile,
  executeDeleteFile,
  executeDownloadFile,
  executeListFiles,
  executeMoveFile,
  executeReadFile,
  executeUploadFile,
  executeWriteFile,
  executeZipFiles,
} from './workflow-executors/file-executor'
import {
  executeHttpRequest,
  executeWebhookSend,
} from './workflow-executors/network-executor'
// Heavy executor modules are lazily imported on first use so that AWS SDK,
// ssh2, FTP, and large API client code never loads at main-process startup.
// Module caches live at file scope — first call pays the dynamic import cost,
// every subsequent call uses the cached module reference.
type MessagingCloudModule = typeof import('./workflow-executors/messaging-cloud-executor')
type RemoteCommandModule = typeof import('./workflow-executors/remote-command-executor')
type ApiIntegrationModule = typeof import('./workflow-executors/api-integration-executor')
type DataSourceModule = typeof import('./workflow-executors/data-source-executor')
type BrowserNodesModule = typeof import('./workflow-executors/browser-nodes-executor')
type DevToolsModule = typeof import('./workflow-executors/dev-tools-executor')
type UtilityModule = typeof import('./workflow-executors/utility-executor')
type PublicApiModule = typeof import('./workflow-executors/public-api-executor')

let _messagingCloud: MessagingCloudModule | null = null
let _remoteCommand: RemoteCommandModule | null = null
let _apiIntegration: ApiIntegrationModule | null = null
let _dataSource: DataSourceModule | null = null
let _browserNodes: BrowserNodesModule | null = null
let _devTools: DevToolsModule | null = null
let _utility: UtilityModule | null = null
let _publicApi: PublicApiModule | null = null

const getMessagingCloud = (): Promise<MessagingCloudModule> =>
  (_messagingCloud
    ? Promise.resolve(_messagingCloud)
    : import('./workflow-executors/messaging-cloud-executor').then((m) => { _messagingCloud = m; return m }))

const getRemoteCommand = (): Promise<RemoteCommandModule> =>
  (_remoteCommand
    ? Promise.resolve(_remoteCommand)
    : import('./workflow-executors/remote-command-executor').then((m) => { _remoteCommand = m; return m }))

const getApiIntegration = (): Promise<ApiIntegrationModule> =>
  (_apiIntegration
    ? Promise.resolve(_apiIntegration)
    : import('./workflow-executors/api-integration-executor').then((m) => { _apiIntegration = m; return m }))

const getDataSource = (): Promise<DataSourceModule> =>
  (_dataSource
    ? Promise.resolve(_dataSource)
    : import('./workflow-executors/data-source-executor').then((m) => { _dataSource = m; return m }))

const getBrowserNodes = (): Promise<BrowserNodesModule> =>
  (_browserNodes
    ? Promise.resolve(_browserNodes)
    : import('./workflow-executors/browser-nodes-executor').then((m) => { _browserNodes = m; return m }))

const getDevTools = (): Promise<DevToolsModule> =>
  (_devTools
    ? Promise.resolve(_devTools)
    : import('./workflow-executors/dev-tools-executor').then((m) => { _devTools = m; return m }))

const getUtility = (): Promise<UtilityModule> =>
  (_utility
    ? Promise.resolve(_utility)
    : import('./workflow-executors/utility-executor').then((m) => { _utility = m; return m }))

const getPublicApi = (): Promise<PublicApiModule> =>
  (_publicApi
    ? Promise.resolve(_publicApi)
    : import('./workflow-executors/public-api-executor').then((m) => { _publicApi = m; return m }))
import {
  executeKillProcess,
  executeListProcesses,
  executeStartService,
  executeSystemInfo,
} from './workflow-executors/process-system-executor'
import {
  executeClickHold,
  executeDragDrop,
  executeHotkey,
  executeKeyboardAction,
  executeMouseAction,
  executeRunMacro,
  executeScroll,
} from './workflow-executors/input-automation-executor'
import {
  executeArrayOperations,
  executeCsvWrite,
  executeDataValidator,
  executeDateTime,
  executeHashGenerate,
  executeJsonMerge,
  executeMathExpression,
  executeObjectOperations,
  executeRegexExtract,
  executeTextCaseConvert,
  executeTextReplace,
  executeTextSplit,
  executeTypeConverter,
  executeUrlEncodeDecode,
} from './workflow-executors/data-text-executor'
import {
  executeCreateFolder,
  executeFileExists,
  executeFileInfo,
  executeRenameFile,
  executeRevealInFolder,
  executeOpenFolder,
  executeOpenWith,
  executeTrashFile,
  executeFindFiles,
  executeFileHash,
  executePathExpand,
} from './workflow-executors/filesystem-nodes-executor'
import {
  executeSystemPaths,
  executeShowDesktop,
  executeLockScreen,
  executeSetWallpaper,
  executeOpenSettings,
  executeVolumeControl,
  executeBrightnessControl,
  executeCpuMemorySnapshot,
} from './workflow-executors/system-shortcuts-executor'
import { redactSecrets } from './log-redactor'
import { shellMeta, windowMeta } from '../utils/executor-meta'
import { splitArguments, startProgram } from '../utils/start-program'
import { safeJsonParse } from '../utils/safe-json'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface LoopStats {
  startTime: number
  failedIterations: number
  failReasons: string[]
  failureCaught: boolean
}

interface ExecutionContext {
  variables: Record<string, unknown>
  nodeOutputs: Record<string, unknown>
  startTime: number
  aborted: boolean
  paused: boolean
  stepping: boolean
  loopCounters: Record<string, number>
  loopStats?: Record<string, LoopStats>
}

interface NodeStatusEvent {
  workflowId?: string
  nodeId: string
  status: WorkflowNodeStatus
  duration: number
  output?: string
  error?: string
}

type OutputHandle = string | undefined

export interface StepResult {
  nodeId: string
  label: string
  status: 'success' | 'error'
  duration: number
  output?: string
  error?: string
}

/**
 * Terminal result of a workflow run. Returned by `execute()` so every caller
 * (IPC, scheduler, batch runner, webhook server, tile launcher) can record the
 * TRUTH about a run instead of assuming success. `status` mirrors the
 * `workflow:execution-complete` event that is still emitted for the renderer.
 */
export interface ExecutionResult {
  status: 'success' | 'error' | 'cancelled'
  error?: string
  /** The node whose failure stopped the run (errorHandling: 'stop'). */
  failedNodeId?: string
  failedNodeLabel?: string
  /** What each step did, in order. This goes into the history. */
  steps: StepResult[]
  /** Every node's output produced during the run (redaction happens at persist time). */
  outputs: Record<string, unknown>
  durationMs: number
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DEFAULT_NODE_TIMEOUT_MS = 30_000
const MAX_LOOP_ITERATIONS = 10_000
/** A workflow can run a workflow that runs a workflow. This stops one that runs itself. */
const MAX_WORKFLOW_DEPTH = 10

/**
 * Per-node-type timeout overrides (ms). `0` means "no timeout" — the node
 * manages its own duration (Wait), or a fixed 30 s ceiling would be wrong
 * (long-running SSH, AI completions, large downloads, sub-workflows).
 * A node's own `config.timeout` / `config.timeoutMs` (in seconds or ms) wins
 * over both this table and the workflow default. See `effectiveNodeTimeout`.
 */
const NODE_TIMEOUT_OVERRIDES_MS: Record<string, number> = {
  wait: 0,
  'wait-random': 0,
  'conditional-wait': 0,
  'wait-for-pixel': 0,
  'wait-for-image': 0,
  'wait-for-window': 0,
  'ai-chat-completion': 120_000,
  'jev-decision': 60_000,
  'ai-vision': 120_000,
  'ssh-exec': 120_000,
  'run-cli': 120_000,
  'run-script': 120_000,
  'docker-exec': 120_000,
  'run-workflow': 0,
  's3-download': 300_000,
  's3-upload': 300_000,
  'gdrive-upload': 300_000,
  'file-download': 300_000,
  'ftp-transfer': 300_000,
}

/**
 * Resolve the timeout for a node in ms. Precedence:
 *   1. node.config.timeout / timeoutMs (a user-set value; seconds if <1000, else ms)
 *   2. per-type override table
 *   3. workflow.timeoutMs
 *   4. DEFAULT_NODE_TIMEOUT_MS
 * Returns `Infinity` for "no timeout" (0 anywhere in the chain).
 */
function effectiveNodeTimeout(node: WorkflowNode, workflow: Workflow): number {
  const raw = node.config?.timeoutMs ?? node.config?.timeout
  if (raw !== undefined && raw !== null && raw !== '') {
    const n = Number(raw)
    if (Number.isFinite(n)) {
      if (n <= 0) return Infinity
      // Heuristic: a bare number under 1000 from a "timeout (seconds)" field.
      return n < 1000 && node.config?.timeoutMs === undefined ? n * 1000 : n
    }
  }
  if (node.type in NODE_TIMEOUT_OVERRIDES_MS) {
    const o = NODE_TIMEOUT_OVERRIDES_MS[node.type]
    return o <= 0 ? Infinity : o
  }
  const wf = workflow.timeoutMs
  if (wf !== undefined && wf !== null) {
    const n = Number(wf)
    if (Number.isFinite(n)) return n <= 0 ? Infinity : n
  }
  return DEFAULT_NODE_TIMEOUT_MS
}

// ---------------------------------------------------------------------------
// Variable substitution — now delegates to the unified expression-engine.
// The engine adds system-path built-ins ({{_home}}, {{_desktop}}, etc.),
// date/time format specifiers, env vars, math expressions, pipe filters,
// and more. Backward-compatible: the old `{{_timestamp}}`, `{{secrets.KEY}}`,
// `{{nodeId.output}}`, and `{{variable}}` forms continue to work unchanged.
// ---------------------------------------------------------------------------

import { expand as expandExpression, expandObject as expandExpressionObject, type ExpressionContext } from './expression-engine'

function toExpressionContext(ctx: ExecutionContext): ExpressionContext {
  return {
    variables: ctx.variables,
    nodeOutputs: ctx.nodeOutputs,
    resolveSecret: (key) => getSecret(key),
  }
}

function substituteVariables(value: unknown, ctx: ExecutionContext): unknown {
  if (typeof value !== 'string') return value
  return expandExpression(value, toExpressionContext(ctx))
}

function substituteConfig(
  config: Record<string, unknown>,
  ctx: ExecutionContext,
): Record<string, unknown> {
  return expandExpressionObject(config, toExpressionContext(ctx))
}

function parseJsonOrNull(value: unknown): object | null {
  if (typeof value === 'object') return value
  try {
    const parsed: unknown = JSON.parse(String(value))
    return typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

/** Reads paths like $.users[0].name and $.items[*].id. An empty path gives everything. */
function readJsonPath(value: unknown, path: string): unknown {
  return follow(value, path.replace(/^\$/, '').match(/[^.[\]]+/g) ?? [])
}

function follow(value: unknown, [step, ...rest]: string[]): unknown {
  if (step === undefined) return value
  if (typeof value !== 'object' || value === null) return undefined
  if (step === '*') return Object.values(value).map((item) => follow(item, rest))
  return follow((value as Record<string, unknown>)[step], rest)
}

/**
 * Run a promise with a timeout. Rejects with a TimeoutError if exceeded.
 */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  // ms === Infinity means "no timeout" — the node manages its own duration
  // (Wait) or a fixed ceiling would be wrong (long SSH / AI / downloads).
  if (!Number.isFinite(ms)) return promise
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout after ${ms}ms: ${label}`)), ms)
    promise.then(
      (val) => {
        clearTimeout(timer)
        resolve(val)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

/**
 * Test whether a switch-case value matches the expression per the given
 * matchType: 'exact' | 'regex' | 'contains' | 'numeric-range' | 'is-type'.
 */
export function switchCaseMatches(
  expression: string,
  caseValue: string,
  matchType: string,
): boolean {
  switch (matchType) {
    case 'regex': {
      try {
        const re = new RegExp(caseValue)
        return re.test(expression)
      } catch {
        return false
      }
    }
    case 'contains':
      return expression.includes(caseValue)
    case 'numeric-range': {
      const n = Number(expression)
      if (Number.isNaN(n)) return false
      const trimmed = caseValue.trim()
      // Support `>=50`, `>10`, `<=5`, `<100`, `==42`, `=42`, or `100-199`
      const compMatch = trimmed.match(/^(>=|<=|==|=|>|<)\s*(-?\d+(?:\.\d+)?)$/)
      if (compMatch) {
        const op = compMatch[1]
        const target = Number(compMatch[2])
        if (Number.isNaN(target)) return false
        if (op === '>=') return n >= target
        if (op === '<=') return n <= target
        if (op === '>') return n > target
        if (op === '<') return n < target
        return n === target // = or ==
      }
      const rangeMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$/)
      if (rangeMatch) {
        const lo = Number(rangeMatch[1])
        const hi = Number(rangeMatch[2])
        if (Number.isNaN(lo) || Number.isNaN(hi)) return false
        return n >= lo && n <= hi
      }
      // Fallback: single numeric equality
      const single = Number(trimmed)
      return !Number.isNaN(single) && n === single
    }
    case 'is-type': {
      const target = caseValue.trim().toLowerCase()
      const raw = expression
      if (target === 'null') {
        return raw === 'null' || raw === '' || raw === 'undefined'
      }
      if (target === 'boolean') {
        return raw === 'true' || raw === 'false'
      }
      if (target === 'number') {
        return raw !== '' && !Number.isNaN(Number(raw))
      }
      if (target === 'array') {
        const t = raw.trim()
        if (!t.startsWith('[') || !t.endsWith(']')) return false
        try {
          return Array.isArray(JSON.parse(t))
        } catch {
          return false
        }
      }
      if (target === 'object') {
        const t = raw.trim()
        if (!t.startsWith('{') || !t.endsWith('}')) return false
        try {
          const parsed = JSON.parse(t)
          return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        } catch {
          return false
        }
      }
      if (target === 'string') {
        // Everything coming in is technically string here; flag as "string"
        // if it isn't parseable as number/bool/array/object/null.
        if (raw === '' || raw === 'null' || raw === 'undefined') return false
        if (raw === 'true' || raw === 'false') return false
        if (!Number.isNaN(Number(raw)) && raw.trim() !== '') return false
        const t = raw.trim()
        if ((t.startsWith('[') && t.endsWith(']')) || (t.startsWith('{') && t.endsWith('}'))) {
          try {
            JSON.parse(t)
            return false
          } catch {
            return true
          }
        }
        return true
      }
      return false
    }
    case 'exact':
    default:
      return expression === caseValue
  }
}

// ---------------------------------------------------------------------------
// WorkflowRunner
// ---------------------------------------------------------------------------

export class WorkflowRunner {
  private context: ExecutionContext | null = null
  private workflow: Workflow | null = null
  private window: BrowserWindow | null = null
  private pauseResolve: (() => void) | null = null
  private speedMultiplier = 1
  private steps: StepResult[] = []
  /** Workflows that this one started. They stop and pause together with it. */
  private readonly children = new Set<WorkflowRunner>()

  // window is null for headless runs (the CLI): status/log/complete events are
  // sent via `this.window?.webContents.send`, so they simply no-op, and the
  // caller reads the returned ExecutionResult instead. The run-workflow
  // (sub-workflow) node still requires a window and will report a clear error.
  // `depth` is how many workflows are around this one. The window only hears from
  // the outer one, otherwise it would say "done" when an inner one ends.
  constructor(window: BrowserWindow | null = null, private readonly depth = 0) {
    this.window = window
  }

  setSpeed(speed: number): void {
    this.speedMultiplier = Math.max(0.1, Math.min(20, speed))
  }

  // -----------------------------------------------------------------------
  // Public API
  // -----------------------------------------------------------------------

  /**
   * Execute a single node in isolation (for "Test Run" feature).
   * Returns the raw output of the node.
   */
  async executeNodeAlone(
    node: { type: string; config: Record<string, unknown> },
    mockInputs: Record<string, unknown> = {},
  ): Promise<unknown> {
    // Set up minimal context
    this.context = {
      variables: { ...mockInputs },
      nodeOutputs: {},
      startTime: Date.now(),
      aborted: false,
      paused: false,
      stepping: false,
      loopCounters: {},
    }
    // Substitute variables in config
    const resolvedConfig: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node.config)) {
      resolvedConfig[k] = typeof v === 'string' ? substituteVariables(v, this.context!) : v
    }
    const result = await this.executeNode(
      node as unknown as WorkflowNode,
      resolvedConfig,
    )
    return result.output
  }

  /**
   * Run a workflow. `trigger` is what started it (the webhook request, for
   * example). Steps read it as {{trigger.body.name}}, whatever the id of the
   * trigger step is.
   */
  async execute(workflow: Workflow, trigger: Record<string, unknown> = {}): Promise<ExecutionResult> {
    workflow = validateWorkflowForExecution(workflow)
    this.workflow = workflow
    this.steps = []
    this.context = {
      variables: {},
      nodeOutputs: {},
      startTime: Date.now(),
      aborted: false,
      paused: false,
      stepping: false,
      loopCounters: {},
    }
    const startedAt = this.context.startTime

    // Initialize variables from workflow defaults
    const vars = Array.isArray(workflow.variables) ? workflow.variables : []
    for (const v of vars) {
      if (v && v.name) {
        this.context.variables[v.name] = v.defaultValue
      }
    }
    this.context.variables.trigger = { triggeredAt: new Date(startedAt).toISOString(), ...trigger }

    console.log('[FrostDeck] Executing workflow:', workflow.name, 'with', workflow.nodes.length, 'nodes and', workflow.edges.length, 'edges')

    // Build adjacency list and in-degree map
    const nodeLookup = this.buildNodeLookup(workflow.nodes)
    const adjacency = this.buildAdjacency(workflow.edges)
    const inDegree = this.buildInDegree(workflow.nodes, workflow.edges)

    // A run begins at the triggers. A step that nobody connected yet must not run by itself:
    // it could be the one that deletes files. A workflow without a trigger begins at its first steps.
    const isTrigger = (n: WorkflowNode) => n.type.endsWith('-trigger') || n.type === 'clipboard-change'
    const triggers = workflow.nodes.filter(isTrigger)
    const startNodes = triggers.length > 0
      ? triggers
      : workflow.nodes.filter((n) => n.category !== 'annotation' && inDegree.get(n.id) === 0)

    if (startNodes.length === 0) {
      this.sendCompletion('error', 'No start nodes found in workflow')
      return this.buildResult('error', startedAt, 'No start nodes found in workflow')
    }

    // BFS ready-queue with a JOIN BARRIER. A "join" is any node with more than
    // one incoming edge (Merge, or any fan-in). A join is deferred until every
    // one of its incoming edges has resolved — the source either produced
    // output (arrived) or was marked dead by a not-taken branch. Loop nodes are
    // exempt (they re-run their body via the clearVisited mechanism and can be
    // part of a cycle, which the barrier must not deadlock on).
    const readyQueue: string[] = startNodes.map((n) => n.id)
    const deferred: string[] = []
    const visited = new Set<string>()
    const deadNodes = new Set<string>()

    // Incoming edges per node, for the join-readiness check.
    const incoming = new Map<string, WorkflowEdge[]>()
    for (const e of workflow.edges) {
      if (!incoming.has(e.target)) incoming.set(e.target, [])
      incoming.get(e.target)!.push(e)
    }
    const isJoin = (id: string): boolean =>
      (incoming.get(id)?.length ?? 0) > 1 && nodeLookup.get(id)?.type !== 'loop'
    const joinReady = (id: string): boolean =>
      (incoming.get(id) ?? []).every(
        (e) => e.source in this.context!.nodeOutputs || deadNodes.has(e.source),
      )

    try {
      while ((readyQueue.length > 0 || deferred.length > 0) && !this.context.aborted) {
        // Promote deferred joins that have become ready.
        for (let i = deferred.length - 1; i >= 0; i--) {
          const id = deferred[i]
          if (visited.has(id) || joinReady(id)) {
            deferred.splice(i, 1)
            if (!visited.has(id)) readyQueue.push(id)
          }
        }

        const batch = [...readyQueue]
        readyQueue.length = 0

        // Dedup, filter visited, and defer not-yet-ready joins.
        const toRun: string[] = []
        for (const id of batch) {
          if (visited.has(id)) continue
          if (isJoin(id) && !joinReady(id)) {
            if (!deferred.includes(id)) deferred.push(id)
            continue
          }
          visited.add(id)
          toRun.push(id)
        }

        if (toRun.length === 0) {
          if (deferred.length > 0) {
            // Deadlock: a deferred join's predecessor can never arrive. Force
            // the deferred joins to run with whatever arrived so the run ends.
            for (const id of deferred) {
              if (!visited.has(id)) { visited.add(id); toRun.push(id) }
            }
            deferred.length = 0
          }
          if (toRun.length === 0) continue
        }

        const results = await Promise.all(
          toRun.map((nodeId) =>
            this.executeOneNode(nodeId, nodeLookup, workflow, adjacency),
          ),
        )

        for (let i = 0; i < results.length; i++) {
          const nodeId = toRun[i]
          const { successors, errorHandlingStop, failedNodeId, failedNodeLabel, clearVisited, markVisited } = results[i]
          if (errorHandlingStop) {
            this.sendCompletion('error', errorHandlingStop)
            return this.buildResult('error', startedAt, errorHandlingStop, failedNodeId, failedNodeLabel)
          }
          // Loop nodes signal which nodes to remove from visited so iterations
          // can re-run; also clear any dead marks so the body evaluates fresh.
          if (clearVisited) {
            for (const id of clearVisited) { visited.delete(id); deadNodes.delete(id) }
          }
          // Try/Catch signals nodes it already executed inline so the BFS
          // does not run them a second time (fixes double-execution).
          if (markVisited) {
            for (const id of markVisited) visited.add(id)
          }
          // Mark not-taken branches dead so downstream joins don't wait forever
          // for a branch that will never fire (e.g. the false side of an
          // if/else). Propagation stops at joins and loops.
          const takenTargets = new Set(successors)
          const notTaken = (adjacency.get(nodeId) ?? [])
            .filter((e) => !takenTargets.has(e.target))
            .map((e) => e.target)
          if (notTaken.length > 0) {
            this.propagateDead(notTaken, adjacency, incoming, nodeLookup, deadNodes)
          }
          for (const s of successors) {
            if (!visited.has(s)) readyQueue.push(s)
          }
        }
      }

      if (this.context.aborted) {
        this.sendCompletion('cancelled', 'Workflow execution was stopped')
        return this.buildResult('cancelled', startedAt, 'Workflow execution was stopped')
      }
      this.sendCompletion('success')
      return this.buildResult('success', startedAt)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err)
      this.sendCompletion('error', errorMsg)
      return this.buildResult('error', startedAt, errorMsg)
    } finally {
      this.cleanup()
    }
  }

  /**
   * Snapshot the run's terminal result. Called inside `execute()` BEFORE the
   * `finally { cleanup() }` runs — the return expression is evaluated first, so
   * `this.context` is still populated when we read node outputs here.
   */
  private buildResult(
    status: ExecutionResult['status'],
    startedAt: number,
    error?: string,
    failedNodeId?: string,
    failedNodeLabel?: string,
  ): ExecutionResult {
    return {
      status,
      error,
      failedNodeId,
      failedNodeLabel,
      steps: this.steps,
      outputs: this.context?.nodeOutputs ? { ...this.context.nodeOutputs } : {},
      durationMs: Date.now() - startedAt,
    }
  }

  pause(): void {
    for (const child of this.children) child.pause()
    if (this.context) {
      this.context.paused = true
    }
  }

  resume(): void {
    for (const child of this.children) child.resume()
    if (this.context) {
      this.context.paused = false
      this.context.stepping = false
      if (this.pauseResolve) {
        this.pauseResolve()
        this.pauseResolve = null
      }
    }
  }

  stop(): void {
    for (const child of this.children) child.stop()
    if (this.context) {
      this.context.aborted = true
      this.context.paused = false
      if (this.pauseResolve) {
        this.pauseResolve()
        this.pauseResolve = null
      }
    }
  }

  /**
   * Snapshot of every node's output produced during the most recent run.
   * Callers — e.g. the webhook server in await-result mode — use this to
   * return a specific node's payload back to the HTTP caller.
   */
  getNodeOutputs(): Record<string, unknown> {
    return this.context?.nodeOutputs ? { ...this.context.nodeOutputs } : {}
  }

  stepOver(): void {
    if (this.context) {
      this.context.stepping = true
      this.context.paused = false
      if (this.pauseResolve) {
        this.pauseResolve()
        this.pauseResolve = null
      }
    }
  }

  isRunning(): boolean {
    return this.context !== null && !this.context.aborted
  }

  // -----------------------------------------------------------------------
  // Single-node execution (used by parallel BFS)
  // -----------------------------------------------------------------------

  private async executeOneNode(
    nodeId: string,
    nodeLookup: Map<string, WorkflowNode>,
    workflow: Workflow,
    adjacency: Map<string, WorkflowEdge[]>,
  ): Promise<{
    successors: string[]
    errorHandlingStop?: string
    failedNodeId?: string
    failedNodeLabel?: string
    clearVisited?: string[]
    markVisited?: string[]
  }> {
    if (!this.context) return { successors: [] }

    const node = nodeLookup.get(nodeId)
    if (!node) return { successors: [] }

    // Handle disabled nodes
    if (node.disabled) {
      this.emitStatus(nodeId, 'skipped', 0)
      return { successors: this.getSuccessors(nodeId, adjacency) }
    }

    // Check pause state
    await this.checkPause(node)
    if (this.context.aborted) return { successors: [] }

    // Check breakpoint
    if (node.breakpoint && !this.context.stepping) {
      this.context.paused = true
      this.context.stepping = true
      this.emitStatus(nodeId, 'paused', 0)
      await this.checkPause(node)
      if (this.context.aborted) return { successors: [] }
    }

    // Execute the node
    console.log(`[FrostDeck] Executing node: "${node.label}" (${node.type})`)
    this.emitStatus(nodeId, 'running', 0)
    const nodeStart = Date.now()

    const maxRetries = Math.min(Number(node.config?.maxRetries ?? 0), 10)
    const retryDelay = Math.max(Number(node.config?.retryDelay ?? 1000), 100)
    const retryBackoff = String(node.config?.retryBackoff ?? 'none')

    try {
      const cfg = substituteConfig({ ...node.config }, this.context)
      const timeoutMs = effectiveNodeTimeout(node, workflow)

      let lastError: Error | null = null
      let output: unknown
      let activeHandle: string | undefined

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const result = await withTimeout(
            this.executeNode(node, cfg),
            timeoutMs,
            node.label,
          )
          output = result.output
          activeHandle = result.activeHandle
          lastError = null
          break // success — exit retry loop
        } catch (err) {
          lastError = err instanceof Error ? err : new Error(String(err))
          if (attempt < maxRetries) {
            // Don't retry if the workflow was aborted
            if (this.context?.aborted) break
            const delay = retryBackoff === 'exponential'
              ? retryDelay * Math.pow(2, attempt)
              : retryDelay
            this.emitStatus(nodeId, 'running', 0, `Retrying (${attempt + 1}/${maxRetries})...`)
            await new Promise<void>((r) => setTimeout(r, Math.min(delay, 30000)))
          }
        }
      }

      if (lastError) throw lastError

      const duration = Date.now() - nodeStart
      this.context.nodeOutputs[nodeId] = output

      this.emitStatus(nodeId, 'success', duration, this.previewOutput(output))
      this.emitLogEntry(node, 'success', duration, this.previewOutput(output))

      // If stepping mode, pause after each node
      if (this.context.stepping) {
        this.context.paused = true
      }

      // Try/Catch runs its 'success'-handle children INLINE (execTryCatch), so
      // the BFS must NOT run them again. On success we continue from those
      // children's successors and mark the children visited; on catch we route
      // to the catch-handle children normally.
      if (node.type === 'try-catch') {
        if (activeHandle === 'catch') {
          return { successors: this.getSuccessors(nodeId, adjacency, 'catch') }
        }
        const tryChildren = this.getSuccessors(nodeId, adjacency, 'success')
        const continueFrom = tryChildren.flatMap((c) => this.getSuccessors(c, adjacency))
        return { successors: continueFrom, markVisited: tryChildren }
      }

      // Determine successors based on active handle
      const successors = this.getSuccessors(nodeId, adjacency, activeHandle)

      // For loop nodes returning the body handle, clear the loop body from
      // visited so the loop node and its body can re-run on later iterations.
      const clearVisited =
        node.type === 'loop' && activeHandle === 'body'
          ? this.getLoopBodyNodes(nodeId, adjacency)
          : undefined

      return { successors, clearVisited }
    } catch (err) {
      const duration = Date.now() - nodeStart
      const errorMsg = err instanceof Error ? err.message : String(err)

      this.emitStatus(nodeId, 'error', duration, undefined, errorMsg)
      this.emitLogEntry(node, 'error', duration, undefined, errorMsg)

      // Stopped by the person, so the run was cancelled and did not fail.
      if (this.context.aborted) return { successors: [] }

      if (workflow.errorHandling === 'continue') {
        return { successors: this.getSuccessors(nodeId, adjacency) }
      }

      return {
        successors: [],
        errorHandlingStop: `Node "${node.label}" failed: ${errorMsg}`,
        failedNodeId: nodeId,
        failedNodeLabel: node.label,
      }
    }
  }

  // -----------------------------------------------------------------------
  // Graph helpers
  // -----------------------------------------------------------------------

  private buildNodeLookup(nodes: WorkflowNode[]): Map<string, WorkflowNode> {
    return new Map(nodes.map((node) => [node.id, node]))
  }

  private buildAdjacency(edges: WorkflowEdge[]): Map<string, WorkflowEdge[]> {
    const adj = new Map<string, WorkflowEdge[]>()
    for (const edge of edges) {
      if (!adj.has(edge.source)) adj.set(edge.source, [])
      adj.get(edge.source)!.push(edge)
    }
    return adj
  }

  private buildInDegree(nodes: WorkflowNode[], edges: WorkflowEdge[]): Map<string, number> {
    const deg = new Map<string, number>()
    for (const n of nodes) deg.set(n.id, 0)
    for (const e of edges) deg.set(e.target, (deg.get(e.target) ?? 0) + 1)
    return deg
  }

  /**
   * Get successor node IDs from a given node.
   * If `activeHandle` is provided, only follow edges from that source handle.
   * If `activeHandle` is undefined, follow all edges.
   */
  private getSuccessors(
    nodeId: string,
    adjacency: Map<string, WorkflowEdge[]>,
    activeHandle?: string,
  ): string[] {
    const edges = adjacency.get(nodeId) ?? []
    if (activeHandle !== undefined) {
      return edges.filter((e) => e.sourceHandle === activeHandle).map((e) => e.target)
    }
    return edges.map((e) => e.target)
  }

  /**
   * Returns all node IDs that form the body of a loop (including the loop node itself),
   * so they can be cleared from the visited set to allow re-iteration.
   */
  private getLoopBodyNodes(
    loopNodeId: string,
    adjacency: Map<string, WorkflowEdge[]>,
  ): string[] {
    const result = new Set<string>([loopNodeId])
    const queue = this.getSuccessors(loopNodeId, adjacency, 'body')
    const seen = new Set<string>([loopNodeId])
    while (queue.length > 0) {
      const id = queue.shift()!
      if (seen.has(id)) continue
      seen.add(id)
      result.add(id)
      // Follow successors but don't re-enter the loop node (back-edge)
      const successors = this.getSuccessors(id, adjacency).filter((s) => !result.has(s))
      queue.push(...successors)
    }
    return [...result]
  }

  /**
   * Mark a not-taken branch dead so a downstream join does not wait forever for
   * a branch that will never fire. BFS from the not-taken targets; a node is
   * marked dead only if it has NOT already run. Propagation STOPS at:
   *   - join nodes (in-degree > 1): they gate on all their inputs, and this
   *     dead edge is one of the inputs they'll count — killing them would be
   *     wrong if another incoming edge is live.
   *   - loop nodes: they re-run their body and must not be poisoned.
   *   - nodes that already produced output (a live path reached them first).
   */
  private propagateDead(
    targets: string[],
    adjacency: Map<string, WorkflowEdge[]>,
    incoming: Map<string, WorkflowEdge[]>,
    nodeLookup: Map<string, WorkflowNode>,
    deadNodes: Set<string>,
  ): void {
    const queue = [...targets]
    while (queue.length > 0) {
      const id = queue.shift()!
      if (deadNodes.has(id)) continue
      const node = nodeLookup.get(id)
      if (!node) continue
      if (id in (this.context?.nodeOutputs ?? {})) continue // a live path ran it
      if (node.type === 'loop') continue
      // A join (fan-in) node is never killed by a single dead edge — it decides
      // for itself once all its inputs resolve. Stop here; the dead source it
      // depends on is already recorded in deadNodes so joinReady() accounts for it.
      if ((incoming.get(id)?.length ?? 0) > 1) continue
      deadNodes.add(id)
      this.emitStatus(id, 'skipped', 0)
      for (const e of adjacency.get(id) ?? []) queue.push(e.target)
    }
  }

  // -----------------------------------------------------------------------
  // Pause / resume logic
  // -----------------------------------------------------------------------

  private async checkPause(node: WorkflowNode): Promise<void> {
    while (this.context?.paused && !this.context.aborted) {
      this.emitStatus(node.id, 'paused', 0)
      await new Promise<void>((resolve) => {
        this.pauseResolve = resolve
      })
    }
  }

  // -----------------------------------------------------------------------
  // Node execution dispatch
  // -----------------------------------------------------------------------

  private async executeNode(
    node: WorkflowNode,
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const settings = toStepSettings(node.type, config)
    const result = await this.runStep(node, validateWorkflowNodeConfigForExecution(node.type, settings))
    const name = resultVariable(settings)
    if (name && this.context) this.context.variables[name] = result.output
    return result
  }

  private async runStep(
    node: WorkflowNode,
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {

    switch (node.type) {
      // -- Triggers (no-op start points) --
      case 'manual-trigger':
      case 'schedule-trigger':
      case 'hotkey-trigger':
      case 'event-trigger':
      case 'webhook-trigger':
      case 'file-trigger':
      case 'clipboard-change':
        return { output: this.context?.variables.trigger ?? null, activeHandle: undefined }

      // -- System --
      case 'open-program':
        return this.execOpenProgram(config)
      case 'open-url':
        return this.execOpenUrl(config)
      case 'run-script':
        return this.execRunScript(config)
      case 'run-cli': {
        const m = await getRemoteCommand()
        return m.executeRunCli(config)
      }
      case 'docker-exec': {
        const m = await getRemoteCommand()
        return m.executeDockerExec(config)
      }
      case 'ssh-exec': {
        const m = await getRemoteCommand()
        return m.executeSshExec(config)
      }
      case 'ftp-transfer': {
        const m = await getRemoteCommand()
        return m.executeFtpTransfer(config)
      }

      // -- Macro Playback --
      case 'run-macro':
        if (config.csvSource === 'variable' && config.csvVariable) {
          config.csvRows ??= this.context?.variables[String(config.csvVariable)]
        }
        return executeRunMacro(config, {
          inputSimulator,
          getMacroById: macrosRepo.getMacroById,
          isAborted: () => Boolean(this.context?.aborted),
        })

      // -- Mouse (via input-simulator) --
      case 'click':
      case 'mouse-move':
      case 'double-click':
      case 'right-click':
        return executeMouseAction(node.type, config, { inputSimulator })
      case 'scroll':
        return executeScroll(config, { inputSimulator })
      case 'drag-drop':
        return executeDragDrop(config, { inputSimulator })
      case 'click-hold':
        return executeClickHold(config, { inputSimulator })

      // -- Keyboard (via input-simulator) --
      case 'type-text':
        // CSV-iterated mode: read file, loop over rows, type each substituted text.
        // node.config (raw) is used so {{placeholders}} in the template aren't
        // already blanked out by substituteConfig().
        if (node.config?.useCsv === true && typeof node.config?.csvPath === 'string' && (node.config.csvPath as string).trim() !== '') {
          return this.execTypeTextCsv(node)
        }
        return executeKeyboardAction(node.type, config, { inputSimulator })
      case 'send-keys':
        return executeKeyboardAction(node.type, config, { inputSimulator })
      case 'hotkey':
        return executeHotkey(config, { inputSimulator })

      // -- Timing --
      case 'wait':
        return this.execWait(config)
      case 'wait-random':
        return this.execWaitRandom(config)
      case 'conditional-wait':
        return this.execConditionalWait(node, config)

      // -- Flow control --
      case 'if-else':
        return this.execIfElse(config)
      case 'loop':
        return this.execLoop(node, config)
      case 'try-catch':
        return this.execTryCatch(node, config)
      case 'switch-case':
        return this.execSwitchCase(config)
      case 'parallel':
        return this.execParallel(node, config)
      case 'merge':
        return this.execMerge(node, config)
      case 'loop-end':
        return { output: null, activeHandle: undefined }

      // -- Data --
      case 'set-variable':
        return this.execSetVariable(config)
      case 'parse-json':
        return this.execParseJson(config)
      case 'transform-data':
        return this.execTransformData(config)
      case 'json-merge':
        return executeJsonMerge(config)
      case 'string-builder':
        return this.execStringBuilder(node, config)

      // -- Database / Data Sources --
      case 'sql-query': {
        const m = await getDataSource()
        return m.executeSqlQuery(config)
      }
      case 'csv-read': {
        const m = await getDataSource()
        return m.executeCsvRead(config)
      }

      // -- Email --
      case 'send-email':
        return this.execSendEmail(config)

      // -- Network --
      case 'http-request':
        return executeHttpRequest(config)
      case 'webhook-send':
        return executeWebhookSend(config)

      // -- Output --
      case 'notification':
        return this.execNotification(config)
      case 'log-output':
        return this.execLogOutput(config)
      case 'write-output':
        return this.execWriteOutput(config)

      // -- Clipboard --
      case 'clipboard-copy':
        return this.execClipboardCopy(config)
      case 'clipboard-paste':
        return this.execClipboardPaste()

      // -- File --
      case 'read-file':
        return executeReadFile(config)
      case 'write-file':
        return executeWriteFile(config)
      case 'copy-file':
        return executeCopyFile(config)
      case 'delete-file':
        return executeDeleteFile(config)
      case 'move-file':
        return executeMoveFile(config)
      case 'list-files':
        return executeListFiles(config)
      case 'zip-files':
        return executeZipFiles(config)
      case 'upload-file':
        return executeUploadFile(config)
      case 'download-file':
        return executeDownloadFile(config)

      // -- Screen & Image --
      case 'screenshot':
        return this.execScreenshot(config)
      case 'find-image':
        return this.execFindImage(config)
      case 'ocr-read':
        return this.execOcrRead(config)
      case 'pixel-color':
        return this.execPixelColor(config)
      case 'list-displays':
        return this.execListDisplays()

      // -- API Integrations (lazy-loaded) --
      case 'slack-send-message': {
        const m = await getApiIntegration()
        return m.executeSlackSendMessage(config)
      }
      case 'slack-upload-file': {
        const m = await getApiIntegration()
        return m.executeSlackUploadFile(config)
      }
      case 'slack-update-message': {
        const m = await getApiIntegration()
        return m.executeSlackUpdateMessage(config)
      }
      case 'slack-add-reaction': {
        const m = await getApiIntegration()
        return m.executeSlackAddReaction(config)
      }
      case 'slack-block-message': {
        const m = await getApiIntegration()
        return m.executeSlackBlockMessage(config)
      }
      case 'github-create-issue': {
        const m = await getApiIntegration()
        return m.executeGithubCreateIssue(config)
      }
      case 'github-create-pr': {
        const m = await getApiIntegration()
        return m.executeGithubCreatePr(config)
      }
      case 'github-list-issues': {
        const m = await getApiIntegration()
        return m.executeGithubListIssues(config)
      }
      case 'sheets-read-range': {
        const m = await getApiIntegration()
        return m.executeSheetsReadRange(config)
      }
      case 'sheets-append-row': {
        const m = await getApiIntegration()
        return m.executeSheetsAppendRow(config)
      }
      case 'ai-chat-completion': {
        const m = await getApiIntegration()
        return m.executeAiChatCompletion(config)
      }
      case 'jev-decision': {
        const m = await import('./workflow-executors/jev-executor')
        return m.executeJevDecision(config)
      }
      case 'notion-create-page': {
        const m = await getApiIntegration()
        return m.executeNotionCreatePage(config)
      }
      case 'notion-query-database': {
        const m = await getApiIntegration()
        return m.executeNotionQueryDatabase(config)
      }
      case 'git-command': {
        const m = await getApiIntegration()
        return m.executeGitCommand(config)
      }
      // -- GitHub + Notion extension nodes --
      case 'github-comment-issue': {
        const m = await getApiIntegration()
        return m.executeGithubCommentIssue(config)
      }
      case 'github-close-issue': {
        const m = await getApiIntegration()
        return m.executeGithubCloseIssue(config)
      }
      case 'github-merge-pr': {
        const m = await getApiIntegration()
        return m.executeGithubMergePr(config)
      }
      case 'notion-append-blocks': {
        const m = await getApiIntegration()
        return m.executeNotionAppendBlocks(config)
      }
      case 'notion-update-page': {
        const m = await getApiIntegration()
        return m.executeNotionUpdatePage(config)
      }

      // -- Messaging (lazy-loaded) --
      case 'discord-send-message': {
        const m = await getMessagingCloud()
        return m.executeDiscordSendMessage(config)
      }
      case 'telegram-send-message': {
        const m = await getMessagingCloud()
        return m.executeTelegramSendMessage(config)
      }
      case 'teams-send-message': {
        const m = await getMessagingCloud()
        return m.executeTeamsSendMessage(config)
      }
      case 'sms-send': {
        const m = await getMessagingCloud()
        return m.executeSmsSend(config)
      }
      case 'push-notification': {
        const m = await getMessagingCloud()
        return m.executePushNotification(config)
      }

      // -- Cloud Storage (lazy-loaded) --
      case 's3-upload': {
        const m = await getMessagingCloud()
        return m.executeS3Upload(config)
      }
      case 's3-download': {
        const m = await getMessagingCloud()
        return m.executeS3Download(config)
      }
      case 's3-list': {
        const m = await getMessagingCloud()
        return m.executeS3List(config)
      }
      case 'gdrive-upload': {
        const m = await getMessagingCloud()
        return m.executeGDriveUpload(config)
      }

      // -- Subworkflow --
      case 'run-workflow':
        return this.execRunWorkflow(config)

      // -- Advanced Data --
      case 'regex-extract':
        return executeRegexExtract(config)
      case 'date-time':
        return executeDateTime(config)
      case 'math-expression':
        return executeMathExpression(config)

      // -- Text / Data Processing --
      case 'text-case-convert':
        return executeTextCaseConvert(config)
      case 'text-split':
        return executeTextSplit(config)
      case 'text-replace':
        return executeTextReplace(config)
      case 'url-encode-decode':
        return executeUrlEncodeDecode(config)
      case 'hash-generate':
        return executeHashGenerate(config)
      case 'array-operations':
        return executeArrayOperations(config)
      case 'object-operations':
        return executeObjectOperations(config)
      case 'type-converter':
        return executeTypeConverter(config)
      case 'data-validator':
        return executeDataValidator(config)
      case 'csv-write':
        return executeCsvWrite(config)

      // -- Window Management --
      case 'find-window':
        return this.execFindWindow(config)
      case 'focus-window':
        return this.execFocusWindow(config)
      case 'move-window':
        return this.execMoveWindow(config)
      case 'close-window':
        return this.execCloseWindow(config)
      case 'wait-for-window':
        return this.execWaitForWindow(config)

      // -- Process / Service Management --
      case 'list-processes':
        return executeListProcesses(config)
      case 'kill-process':
        return executeKillProcess(config)
      case 'start-service':
        return executeStartService(config)
      case 'system-info':
        return executeSystemInfo(config)

      // -- Filesystem Pro Pack --
      case 'create-folder':
        return executeCreateFolder(config)
      case 'file-exists':
        return executeFileExists(config)
      case 'file-info':
        return executeFileInfo(config)
      case 'rename-file':
        return executeRenameFile(config)
      case 'reveal-in-folder':
        return executeRevealInFolder(config)
      case 'open-folder':
        return executeOpenFolder(config)
      case 'open-with':
        return executeOpenWith(config)
      case 'trash-file':
        return executeTrashFile(config)
      case 'find-files':
        return executeFindFiles(config)
      case 'file-hash':
        return executeFileHash(config)
      case 'path-expand':
        return executePathExpand(config)

      // -- System Shortcuts --
      case 'system-paths':
        return executeSystemPaths()
      case 'show-desktop':
        return executeShowDesktop()
      case 'lock-screen':
        return executeLockScreen()
      case 'set-wallpaper':
        return executeSetWallpaper(config)
      case 'open-settings':
        return executeOpenSettings(config)
      case 'volume-control':
        return executeVolumeControl(config)
      case 'brightness-control':
        return executeBrightnessControl(config)
      case 'cpu-memory-snapshot':
        return executeCpuMemorySnapshot()

      // -- Browser / URL (lazy-loaded) --
      case 'open-url-in': {
        const m = await getBrowserNodes()
        return m.executeOpenUrlIn(config)
      }
      case 'browser-bookmarks': {
        const m = await getBrowserNodes()
        return m.executeBrowserBookmarks(config)
      }
      case 'tab-control': {
        const m = await getBrowserNodes()
        return m.executeTabControl(config)
      }
      case 'url-title-lookup': {
        const m = await getBrowserNodes()
        return m.executeUrlTitleLookup(config)
      }
      case 'get-active-url': {
        const m = await getBrowserNodes()
        return m.executeGetActiveUrl()
      }

      // -- Developer Tools (lazy-loaded) --
      case 'run-npm': {
        const m = await getDevTools()
        return m.executeRunNpm(config)
      }
      case 'run-docker-compose': {
        const m = await getDevTools()
        return m.executeRunDockerCompose(config)
      }
      case 'git-status': {
        const m = await getDevTools()
        return m.executeGitStatus(config)
      }
      case 'env-get': {
        const m = await getDevTools()
        return m.executeEnvGet(config)
      }
      case 'env-set': {
        const m = await getDevTools()
        return m.executeEnvSet(config)
      }
      case 'kill-port': {
        const m = await getDevTools()
        return m.executeKillPort(config)
      }
      case 'wait-for-port': {
        const m = await getDevTools()
        return m.executeWaitForPort(config)
      }

      // -- Utility nodes (lazy-loaded) --
      case 'base64': {
        const m = await getUtility()
        return m.executeBase64(config)
      }
      case 'json-path': {
        const m = await getUtility()
        return m.executeJsonPath(config)
      }
      case 'generate-uuid': {
        const m = await getUtility()
        return m.executeGenerateUuid(config)
      }
      case 'web-scrape': {
        const m = await getUtility()
        return m.executeWebScrape(config)
      }

      // -- Public free-API nodes (lazy-loaded) --
      case 'weather-current': {
        const m = await getPublicApi()
        return m.executeWeatherCurrent(config)
      }
      case 'currency-exchange': {
        const m = await getPublicApi()
        return m.executeCurrencyExchange(config)
      }
      case 'wikipedia-search': {
        const m = await getPublicApi()
        return m.executeWikipediaSearch(config)
      }
      case 'geolocation-by-ip': {
        const m = await getPublicApi()
        return m.executeGeolocationByIp(config)
      }
      case 'public-holidays': {
        const m = await getPublicApi()
        return m.executePublicHolidays(config)
      }
      case 'timezone-lookup': {
        const m = await getPublicApi()
        return m.executeTimezoneLookup(config)
      }
      case 'dns-query': {
        const m = await getPublicApi()
        return m.executeDnsQuery(config)
      }
      case 'qr-code-generate': {
        const m = await getPublicApi()
        return m.executeQrCodeGenerate(config)
      }
      case 'rss-feed-parse': {
        const m = await getPublicApi()
        return m.executeRssFeedParse(config)
      }
      case 'dictionary-lookup': {
        const m = await getPublicApi()
        return m.executeDictionaryLookup(config)
      }
      case 'http-status-check': {
        const m = await getPublicApi()
        return m.executeHttpStatusCheck(config)
      }
      case 'weather-forecast': {
        const m = await getPublicApi()
        return m.executeWeatherForecast(config)
      }
      case 'weather-hourly': {
        const m = await getPublicApi()
        return m.executeWeatherHourly(config)
      }
      case 'thesaurus-lookup': {
        const m = await getPublicApi()
        return m.executeThesaurusLookup(config)
      }
      case 'translate': {
        const m = await getPublicApi()
        return m.executeTranslate(config)
      }
      case 'url-shorten': {
        const m = await getPublicApi()
        return m.executeUrlShorten(config)
      }
      case 'lorem-ipsum': {
        const m = await getPublicApi()
        return m.executeLoremIpsum(config)
      }
      case 'fake-data-generator': {
        const m = await getPublicApi()
        return m.executeFakeDataGenerator(config)
      }

      default:
        // A pro tool shouldn't silently no-op on typos. This throws all the way
        // up to the execution-log pane so the user sees exactly what went wrong.
        throw new Error(`Unknown node type: "${node.type}". If you just added a new node type, wire it into workflow-runner.ts.`)
    }
  }

  // -----------------------------------------------------------------------
  // Node implementations
  // -----------------------------------------------------------------------

  // -- System ---------------------------------------------------------------

  private async execOpenProgram(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    // Config form uses 'path', but some flows use 'target' — support both
    const target = String(config.path ?? config.target ?? '')
    if (!target) throw new Error('Open program failed: no program path configured')

    const safeTarget = path.isAbsolute(target) || target.includes('/') || target.includes('\\')
      ? assertSafeWorkflowPath(target, 'Open program path')
      : target
    const cwd = config.cwd ? assertSafeWorkflowPath(String(config.cwd), 'Open program working directory') : undefined

    console.log('[FrostDeck] Opening program:', safeTarget)
    const args = String(config.args ?? config.arguments ?? '')

    // ── Focus-transfer helpers ──────────────────────────────────────────
    // Windows won't let a newly spawned process steal focus from the
    // currently-foreground app (FrostDeck). Without intervention, a
    // downstream `type-text` node fires its keystrokes into FrostDeck's
    // own window. Two knobs the user can set:
    //   • `cedeFocus`      — briefly blur + minimize FrostDeck so the
    //                        new window can come to the foreground.
    //                        Defaults to true when followed by keyboard
    //                        automation (detected via waitAfterLaunch>0).
    //   • `waitAfterLaunch` — ms to sleep after launching so the program
    //                        has time to render its UI before the next
    //                        workflow node runs. Typical values: 0 (no
    //                        downstream typing), 1000 (light apps), 2500
    //                        (browsers, Electron apps).
    const waitAfterLaunch = Math.max(0, Math.min(30000, Number(config.waitAfterLaunch ?? 0)))
    const cedeFocus = config.cedeFocus === true || (config.cedeFocus === undefined && waitAfterLaunch > 0)

    const argParts = splitArguments(args)
    let pid: number | undefined
    if (args || (cwd && /\.exe$/i.test(safeTarget))) {
      pid = await startProgram(safeTarget, argParts, cwd)
    } else {
      const result = await shell.openPath(safeTarget)
      if (result) throw new Error(`Open program failed for "${safeTarget}": ${result}`)
    }

    // Cede focus so the newly-spawned program can come forward.
    if (cedeFocus) {
      try {
        const win = this.window
        if (win && !win.isDestroyed()) {
          win.blur()
          // A brief minimize+restore guarantees Windows drops our focus.
          if (process.platform === 'win32') {
            win.minimize()
          }
        }
      } catch { /* ignore — focus handoff is best-effort */ }
    }

    if (waitAfterLaunch > 0) {
      await this.interruptibleSleep(waitAfterLaunch)
    }

    return {
      output: { opened: safeTarget, args: argParts, pid, waitedMs: waitAfterLaunch },
      activeHandle: undefined,
    }
  }

  private async execOpenUrl(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    // Config form uses 'url', but some flows use 'target' — support both
    const target = String(config.url ?? config.target ?? '')
    if (!target) throw new Error('Open URL failed: no URL configured')

    const safeUrl = assertSafeWorkflowUrl(target, 'Open URL', ['http:', 'https:', 'mailto:'])
    console.log('[FrostDeck] Opening URL:', safeUrl)
    await shell.openExternal(safeUrl)
    return { output: { opened: safeUrl }, activeHandle: undefined }
  }

  private async execRunScript(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const script = String(config.script ?? '')
    const language = String(config.language ?? 'powershell')
    const cwd = config.cwd ? assertSafeWorkflowPath(String(config.cwd), 'Script working directory') : undefined
    const timeout = Number(config.timeout) || NODE_TIMEOUT_OVERRIDES_MS['run-script']

    if (!script) throw new Error('No script content configured')

    const run: Record<string, [command: string, args: string[]]> = {
      powershell: ['powershell', ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding = [Text.Encoding]::UTF8\n${script}`]],
      bash: ['bash', ['-c', script]],
      python: ['python', ['-c', script]],
      node: ['node', ['-e', script]],
    }
    let [cmd, args] = run[language] ?? []
    let batchFile: string | undefined
    if (!cmd || !args) {
      if (language !== 'cmd') throw new Error(`Script execution failed: unknown shell "${language}"`)
      // CMD runs only the first line of a script that it gets as an argument, so it gets a file.
      batchFile = path.join(os.tmpdir(), `frostdeck-${randomUUID()}.cmd`)
      await writeFile(batchFile, `@echo off\r\nchcp 65001 >nul\r\n${script.replace(/\r?\n/g, '\r\n')}\r\n`)
      cmd = 'cmd'
      args = ['/d', '/c', batchFile]
    }

    const startedAt = Date.now()
    try {
      const { code, stdout, stderr } = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
        const child = spawn(cmd, args, { cwd, shell: false, windowsHide: true })
        const out: Buffer[] = []
        const err: Buffer[] = []
        child.stdout?.on('data', (data: Buffer) => out.push(data))
        child.stderr?.on('data', (data: Buffer) => err.push(data))

        const timer = setTimeout(() => {
          // The programs that the script started must stop too, and kill() reaches only the first one.
          if (process.platform === 'win32' && child.pid) spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }).on('error', () => child.kill())
          else child.kill()
          reject(new Error(`Script execution failed (${language}): it took longer than ${timeout} ms`))
        }, timeout)
        child.on('error', (error) => {
          clearTimeout(timer)
          reject(new Error(`Script execution failed (${language}): ${error.message}`))
        })
        child.on('close', (code) => {
          clearTimeout(timer)
          resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') })
        })
      })
      if (code !== 0) throw new Error(`Script execution failed (${language}) with exit code ${code}: ${stderr || stdout}`)
      return {
        output: {
          ...shellMeta('run-script', code, stdout, stderr, `${language}: ${script}`, { startedAt }),
          // Legacy fields retained for back-compat.
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode: code,
        },
        activeHandle: undefined,
      }
    } finally {
      if (batchFile) await rm(batchFile, { force: true }).catch(() => { /* still in use, Windows clears it later */ })
    }
  }

  // -- Keyboard CSV iteration ------------------------------------------------

  /**
   * type-text with CSV data binding: reads the CSV file, resolves the target
   * column (by header name, by spreadsheet-letter A/B/C…, or by integer
   * index), then types the template once per row with every `{{…}}`
   * placeholder replaced by that row's column value.
   *
   * Workflow variables like `{{someWorkflowVar}}` still resolve normally
   * *after* the CSV value has been inserted for `{{variable}}` / `{{value}}` /
   * any placeholder whose name doesn't collide with an existing workflow var.
   */
  private async execTypeTextCsv(
    node: WorkflowNode,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {

    const fs = require('fs') as typeof import('fs')

    const rawConfig = node.config ?? {}
    const ctx = this.context
    if (!ctx) throw new Error('No execution context')

    // Resolve csvPath and csvColumn with workflow variable substitution
    const csvPath = String(substituteVariables(String(rawConfig.csvPath ?? ''), ctx)).trim()
    const csvColumnSpec = String(substituteVariables(String(rawConfig.csvColumn ?? 'A'), ctx)).trim()
    const delay = Math.max(0, Number(rawConfig.delay ?? rawConfig.intervalMs ?? 0))
    const template = String(rawConfig.text ?? '')

    if (!csvPath) throw new Error('type-text: CSV path is empty')
    if (!template) throw new Error('type-text: no text template configured')

    // Read the file
    let csvText: string
    try {
      csvText = fs.readFileSync(csvPath, 'utf-8')
    } catch (err) {
      throw new Error(`type-text: failed to read CSV "${csvPath}": ${err instanceof Error ? err.message : String(err)}`)
    }

    // Parse without header so spreadsheet-letter columns work regardless of
    // whether the file actually has a header row. Rows are string[].
    interface PapaArrayResult { data: string[][] }
    interface PapaArrayLike {
      parse(input: string, cfg: { header: false; skipEmptyLines: boolean | string }): PapaArrayResult
    }
    let Papa: PapaArrayLike
    try {

      Papa = require('papaparse') as PapaArrayLike
    } catch {
      Papa = {
        parse(input: string): PapaArrayResult {
          const lines = input.split(/\r?\n/).map((l) => l.replace(/\r$/, ''))
          const nonEmpty = lines.filter((l) => l.length > 0)
          return { data: nonEmpty.map((line) => line.split(',').map((c) => c.trim())) }
        },
      }
    }
    const parsed = Papa.parse(csvText, { header: false, skipEmptyLines: 'greedy' })
    const allRows = (parsed.data ?? []).filter((r) => r && r.some((c) => String(c).length > 0))

    if (allRows.length === 0) {
      return { output: { typed: 0, skipped: 0 }, activeHandle: undefined }
    }

    // Column resolution:
    //   - single letter A..Z (case-insensitive) → 0-based column index
    //   - integer                                → 0-based column index
    //   - anything else                          → match first row as header
    let colIndex = 0
    let skipHeaderRow = false
    if (/^[A-Za-z]$/.test(csvColumnSpec)) {
      colIndex = csvColumnSpec.toUpperCase().charCodeAt(0) - 65
    } else if (/^\d+$/.test(csvColumnSpec)) {
      colIndex = parseInt(csvColumnSpec, 10)
    } else {
      const headers = allRows[0].map((h) => h.trim().toLowerCase())
      const match = headers.indexOf(csvColumnSpec.toLowerCase())
      if (match >= 0) {
        colIndex = match
        skipHeaderRow = true
      } else {
        throw new Error(`type-text: CSV column "${csvColumnSpec}" not found; available headers: ${allRows[0].join(', ')}`)
      }
    }

    const headerNames: string[] = skipHeaderRow
      ? allRows[0].map((h) => h.trim())
      : []
    const dataRows = skipHeaderRow ? allRows.slice(1) : allRows
    let typed = 0
    let skipped = 0

    for (let i = 0; i < dataRows.length; i++) {
      if (ctx.aborted) throw new Error('Aborted')
      const row = dataRows[i]
      const defaultValue = String(row[colIndex] ?? '')

      if (defaultValue.length === 0) { skipped++; continue }

      // Build a row-variable map: every header name maps to this row's value
      // for that column (so `{{first}}`, `{{last}}`, etc. all work when the
      // CSV has headers).
      const rowVars: Record<string, string> = {}
      headerNames.forEach((h, idx) => { if (h) rowVars[h] = String(row[idx] ?? '') })
      rowVars['row.index'] = String(i + 1)

      // Replace every {{placeholder}} with the right CSV value. Built-ins,
      // secrets, node-outputs, and user-defined workflow variables are left
      // alone for the standard substitution engine to resolve below.
      // Each placeholder is filled in once, so a cell that holds {{...}} is typed as it is.
      const resolved = template.replace(/\{\{([^}]+)\}\}/g, (placeholder, key: string) => {
        const trimmed = key.trim()
        const match = String(substituteVariables(placeholder, ctx))
        if (trimmed === '_timestamp') return match
        if (trimmed.startsWith('secrets.')) return match
        if (trimmed.indexOf('.') !== -1 && !(trimmed in rowVars)) return match
        if (ctx.nodeOutputs[trimmed] !== undefined) return match
        if (trimmed in rowVars) return rowVars[trimmed]
        if (ctx.variables[trimmed] !== undefined) return match
        // Generic placeholder (e.g. {{variable}}) → the configured column's value
        return defaultValue
      })

      await inputSimulator.typeText(resolved, delay)
      typed++
    }

    return {
      output: { typed, skipped, totalRows: dataRows.length, column: csvColumnSpec },
      activeHandle: undefined,
    }
  }

  // -- Timing ---------------------------------------------------------------

  private async execWait(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const duration = Number(config.duration ?? 1000)
    await this.interruptibleSleep(duration)
    return { output: { waited: duration }, activeHandle: undefined }
  }

  private async execWaitRandom(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const min = Number(config.min ?? 500)
    const max = Number(config.max ?? 2000)
    const duration = Math.floor(Math.random() * (max - min + 1)) + min
    await this.interruptibleSleep(duration)
    return { output: { waited: duration, min, max }, activeHandle: undefined }
  }

  /**
   * Sleep that can be interrupted by stop/abort.
   * Checks every 100ms so we respond quickly to stop signals.
   */
  private async interruptibleSleep(ms: number): Promise<void> {
    // Apply speed multiplier: higher speed = shorter waits
    const adjustedMs = Math.round(ms / this.speedMultiplier)
    const interval = 100
    let elapsed = 0
    while (elapsed < adjustedMs) {
      if (this.context?.aborted) return
      const chunk = Math.min(interval, adjustedMs - elapsed)
      await new Promise((r) => setTimeout(r, chunk))
      elapsed += chunk
    }
  }

  // -- Flow control ---------------------------------------------------------

  private async execParallel(
    _node: WorkflowNode,
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const pathCount = Number(config.pathCount ?? 2)
    const completeWhen = String(config.completeWhen ?? 'all') as
      | 'all'
      | 'first'
      | 'count-N'
    const completeCount =
      completeWhen === 'count-N'
        ? Math.max(1, Math.min(pathCount, Number(config.completeCount ?? 1)))
        : completeWhen === 'first'
          ? 1
          : pathCount

    // Activate all output handles simultaneously by returning undefined
    // (undefined means "follow all edges"), which the BFS executor already
    // handles by adding all successors to the ready queue in parallel.
    // Per-path durations/first/last tracking are populated post-hoc via
    // the BFS's nodeOutputs; we record the intent & shape here so downstream
    // nodes can reason about the split.
    console.log(
      `[FrostDeck] Parallel split: activating ${pathCount} paths (completeWhen=${completeWhen}, need=${completeCount})`,
    )
    return {
      output: {
        type: 'parallel-split',
        pathCount,
        completeWhen,
        completeCount,
        pathDurations: [] as number[],
        firstCompletedPath: null as number | null,
        lastCompletedPath: null as number | null,
        completedCount: 0,
      },
      activeHandle: undefined, // all outputs
    }
  }

  private async execMerge(
    node: WorkflowNode,
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    if (!this.context || !this.workflow) {
      return {
        output: {
          type: 'merge',
          mergedAt: Date.now(),
          paths: {},
          allComplete: true,
          pathCount: 0,
        },
        activeHandle: undefined,
      }
    }

    // The merge node acts as a synchronisation barrier. In the BFS execution
    // model, a node only executes once all its predecessors have been visited.
    // We collect each incoming path's upstream output, keyed by path id.
    const incomingEdges = this.workflow.edges.filter((e) => e.target === node.id)
    const paths: Record<string, unknown> = {}
    let arrivedCount = 0

    for (const edge of incomingEdges) {
      const pathId = edge.targetHandle ?? edge.sourceHandle ?? edge.source
      if (pathId in this.context.nodeOutputs || edge.source in this.context.nodeOutputs) {
        paths[pathId] =
          this.context.nodeOutputs[edge.source] ?? null
        arrivedCount += 1
      } else {
        paths[pathId] = null
      }
    }

    const pathCount = incomingEdges.length
    let allComplete = arrivedCount === pathCount

    // Optional timeout: if configured and not all paths are in, we still
    // resolve but mark allComplete=false. In practice the BFS barrier already
    // ensures all paths arrive; the timeout is a belt-and-braces guard.
    const timeoutMs = Number(config.timeoutMs ?? 0)
    if (timeoutMs > 0 && !allComplete) {
      allComplete = false
    }

    console.log(
      `[FrostDeck] Merge node: ${arrivedCount}/${pathCount} paths converged (allComplete=${allComplete})`,
    )
    return {
      output: {
        type: 'merge',
        mergedAt: Date.now(),
        paths,
        allComplete,
        pathCount,
      },
      activeHandle: undefined,
    }
  }

  private async execIfElse(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    // The UI (FlowControlConfig.tsx) writes `condition` (left operand),
    // `operator`, and `value` (right operand) for a single condition, or a
    // `conditions[]` array of {field, operator, value, logic} for compound
    // mode. Legacy `left`/`right` keys are still accepted for back-compat.
    const compound = Array.isArray(config.conditions)
      ? (config.conditions as Array<Record<string, unknown>>)
      : null

    let result: boolean
    let details: Record<string, unknown>

    if (compound && compound.length > 0) {
      // Evaluate left-to-right; each entry's `logic` ('and' | 'or') joins it
      // to the running result. The first entry's logic is ignored.
      result = this.evalCondition(
        String(compound[0].field ?? ''),
        String(compound[0].operator ?? 'equals'),
        String(compound[0].value ?? ''),
      )
      for (let i = 1; i < compound.length; i++) {
        const c = compound[i]
        const r = this.evalCondition(
          String(c.field ?? ''),
          String(c.operator ?? 'equals'),
          String(c.value ?? ''),
        )
        result = String(c.logic ?? 'and') === 'or' ? result || r : result && r
      }
      details = { conditions: compound }
    } else {
      const left = config.condition !== undefined ? String(config.condition)
        : config.left !== undefined ? String(config.left) : ''
      const operator = String(config.operator ?? 'equals')
      const right = config.value !== undefined ? String(config.value)
        : config.right !== undefined ? String(config.right) : ''
      result = this.evalCondition(left, operator, right)
      details = { left, operator, right }
    }

    // Registry output handles are 'true' / 'false' (node-definitions.ts).
    return {
      output: { result, branch: result ? 'true' : 'false', ...details },
      activeHandle: result ? 'true' : 'false',
    }
  }

  /** Evaluate a single comparison. Shared by if-else (single + compound). */
  private evalCondition(left: string, operator: string, right: string): boolean {
    switch (operator) {
      case 'equals':
      case '==':
        return left === right
      case 'not-equals':
      case '!=':
        return left !== right
      case 'contains':
        return left.includes(right)
      case 'not-contains':
        return !left.includes(right)
      case 'starts-with':
        return left.startsWith(right)
      case 'ends-with':
        return left.endsWith(right)
      case 'greater-than':
      case '>':
        return Number(left) > Number(right)
      case 'less-than':
      case '<':
        return Number(left) < Number(right)
      case 'greater-equal':
      case 'greater-or-equal':
      case 'greater-than-or-equal':
      case '>=':
        return Number(left) >= Number(right)
      case 'less-equal':
      case 'less-or-equal':
      case 'less-than-or-equal':
      case '<=':
        return Number(left) <= Number(right)
      case 'is-empty':
        return left.trim() === ''
      case 'is-not-empty':
        return left.trim() !== ''
      case 'is-truthy':
        return Boolean(left) && left !== '0' && left !== 'false' && left !== 'null'
      case 'is-falsy':
        return !left || left === '0' || left === 'false' || left === 'null'
      case 'regex-match':
        return new RegExp(right).test(left)
      default:
        return left === right
    }
  }

  private async execLoop(
    node: WorkflowNode,
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    if (!this.context) throw new Error('No execution context')

    const loopType = String(config.loopType ?? config.mode ?? 'count')
    const counter = this.context.loopCounters[node.id] ?? 0
    if (counter > 0) await this.interruptibleSleep(Number(config.delayBetweenIterations) || 0)

    // Track loop-wide stats
    if (!this.context.loopStats) {
      this.context.loopStats = {}
    }
    if (!this.context.loopStats[node.id]) {
      this.context.loopStats[node.id] = {
        startTime: Date.now(),
        failedIterations: 0,
        failReasons: [],
        failureCaught: false,
      }
    }
    const stats = this.context.loopStats[node.id]

    // until-error mode: run body until it throws; on error exit cleanly.
    // The actual error catching is wired through the BFS; we expose a flag
    // so executeOneNode can suppress failure when appropriate. For now,
    // until-error behaves like an open-ended 'condition' loop: it keeps
    // iterating loop-body until the safety cap or a node throws.
    if (loopType === 'until-error') {
      let shouldContinue = counter < MAX_LOOP_ITERATIONS
      const maxIter = Number(config.maxIterations ?? MAX_LOOP_ITERATIONS)
      if (counter >= Math.min(maxIter, MAX_LOOP_ITERATIONS)) {
        shouldContinue = false
      }

      if (shouldContinue) {
        this.context.loopCounters[node.id] = counter + 1
        this.context.variables['_loopIndex'] = counter
        this.context.variables['_loopIteration'] = counter + 1
        return {
          output: { iteration: counter + 1, mode: 'until-error' },
          activeHandle: 'body',
        }
      }
      const totalDurationMs = Date.now() - stats.startTime
      this.context.loopCounters[node.id] = 0
      return {
        output: {
          completed: true,
          totalIterations: counter,
          iterationCount: counter,
          totalDurationMs,
          failedIterations: stats.failedIterations,
          failReasons: stats.failReasons,
          failureCaught: stats.failureCaught,
          mode: 'until-error',
        },
        activeHandle: 'done',
      }
    }

    let shouldContinue: boolean

    // The editor saves 'items', a workflow written by hand says 'for-each'.
    if (loopType === 'for-each' || loopType === 'items') {
      // Parse items: JSON array, comma-separated string, or variable reference
      let items: unknown[]
      const rawItems = config.items
      if (Array.isArray(rawItems)) {
        items = rawItems
      } else {
        const itemsStr = String(rawItems ?? '')
        if (!itemsStr) {
          throw new Error(
            'Loop (for-each) failed: the "items" field is empty. ' +
            'Reference an upstream array like {{previousNodeId.lines}}. ' +
            'If the upstream node failed or returned no array, the loop has nothing to iterate.',
          )
        }
        // Try JSON array first, then JSON object (iterate entries), fall back to comma-separated
        try {
          const parsed = JSON.parse(itemsStr)
          if (Array.isArray(parsed)) {
            items = parsed
          } else if (typeof parsed === 'object' && parsed !== null) {
            // Convert object to array of { key, value } entries
            items = Object.entries(parsed).map(([key, value]) => ({ key, value }))
          } else {
            items = [parsed]
          }
        } catch {
          items = itemsStr.split(',').map((s: string) => s.trim())
        }
      }

      // Apply maxIterations safety cap from config
      const maxIter = Number(config.maxIterations ?? MAX_LOOP_ITERATIONS)
      const effectiveCap = Math.min(maxIter, MAX_LOOP_ITERATIONS)

      shouldContinue = counter < items.length

      // Safety: cap iterations
      if (counter >= effectiveCap) {
        shouldContinue = false
      }

      if (shouldContinue) {
        const currentItem = items[counter]
        this.context.loopCounters[node.id] = counter + 1
        this.context.variables['_loopIndex'] = counter
        this.context.variables['_loopIteration'] = counter + 1
        this.context.variables['_loopItem'] = currentItem

        // For object items, also set _loopItem.key for each property
        if (typeof currentItem === 'object' && currentItem !== null && !Array.isArray(currentItem)) {
          for (const [key, value] of Object.entries(currentItem as Record<string, unknown>)) {
            this.context.variables[`_loopItem.${key}`] = value
          }
        }

        return {
          output: { iteration: counter + 1, total: items.length, item: currentItem },
          activeHandle: 'body',
        }
      } else {
        const totalDurationMs = Date.now() - stats.startTime
        this.context.loopCounters[node.id] = 0
        return {
          output: {
            completed: true,
            totalIterations: counter,
            iterationCount: counter,
            totalDurationMs,
            failedIterations: stats.failedIterations,
            failReasons: stats.failReasons,
            failureCaught: stats.failureCaught,
          },
          activeHandle: 'done',
        }
      }
    } else if (loopType === 'count') {
      const maxCount = Number(config.count ?? 5)
      shouldContinue = counter < maxCount

      // Safety: cap iterations
      if (counter >= MAX_LOOP_ITERATIONS) {
        shouldContinue = false
      }

      if (shouldContinue) {
        this.context.loopCounters[node.id] = counter + 1
        this.context.variables['_loopIndex'] = counter
        this.context.variables['_loopIteration'] = counter + 1
        return {
          output: { iteration: counter + 1, maxCount },
          activeHandle: 'body',
        }
      } else {
        const totalDurationMs = Date.now() - stats.startTime
        this.context.loopCounters[node.id] = 0
        return {
          output: {
            completed: true,
            totalIterations: counter,
            iterationCount: counter,
            totalDurationMs,
            failedIterations: stats.failedIterations,
            failReasons: stats.failReasons,
            failureCaught: stats.failureCaught,
          },
          activeHandle: 'done',
        }
      }
    } else {
      // Condition-based loop
      const condVal = String(config.condition ?? 'false')
      shouldContinue = config.operator
        ? this.evalCondition(condVal, String(config.operator), String(config.value ?? ''))
        : condVal === 'true' || condVal === '1'
      if (counter >= Number(config.maxIterations ?? MAX_LOOP_ITERATIONS)) shouldContinue = false

      // Safety: cap iterations
      if (counter >= MAX_LOOP_ITERATIONS) {
        shouldContinue = false
      }

      if (shouldContinue) {
        this.context.loopCounters[node.id] = counter + 1
        this.context.variables['_loopIndex'] = counter
        this.context.variables['_loopIteration'] = counter + 1
        return {
          output: { iteration: counter + 1 },
          activeHandle: 'body',
        }
      } else {
        const totalDurationMs = Date.now() - stats.startTime
        this.context.loopCounters[node.id] = 0
        return {
          output: {
            completed: true,
            totalIterations: counter,
            iterationCount: counter,
            totalDurationMs,
            failedIterations: stats.failedIterations,
            failReasons: stats.failReasons,
            failureCaught: stats.failureCaught,
          },
          activeHandle: 'done',
        }
      }
    }
  }

  private async execTryCatch(
    node: WorkflowNode,
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    if (!this.context || !this.workflow) throw new Error('No execution context')

    const maxRetries = Number(config.retries ?? 0)
    const retryDelay = Number(config.retryDelay ?? 1000)
    const backoffType = String(config.backoffType ?? 'constant') as
      | 'constant'
      | 'exponential'
      | 'exponential-jitter'

    // Find nodes connected to the 'success' output handle (the try branch)
    const adjacency = this.buildAdjacency(this.workflow.edges)
    const tryBranchTargets = (adjacency.get(node.id) ?? [])
      .filter((e) => e.sourceHandle === 'success')
      .map((e) => e.target)

    let lastError: Error | null = null
    let finalDelayMs = 0

    const computeDelay = (attemptIndex: number): number => {
      if (backoffType === 'exponential') {
        return retryDelay * Math.pow(2, attemptIndex)
      }
      if (backoffType === 'exponential-jitter') {
        const base = retryDelay * Math.pow(2, attemptIndex)
        // ±10% jitter
        const jitter = base * (Math.random() * 0.2 - 0.1)
        return Math.max(0, Math.round(base + jitter))
      }
      return retryDelay
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        // Execute the try branch nodes sequentially
        for (const targetId of tryBranchTargets) {
          const targetNode = this.workflow.nodes.find((n) => n.id === targetId)
          if (!targetNode || targetNode.disabled) continue

          await this.checkPause(node)
          if (this.context.aborted) break

          const cfg = substituteConfig({ ...targetNode.config }, this.context)
          const { output } = await this.executeNode(targetNode, cfg)
          this.context.nodeOutputs[targetId] = output
          this.emitStatus(targetId, 'success', 0, this.previewOutput(output))
        }

        // If we reach here, the try branch succeeded
        return {
          output: {
            success: true,
            attempts: attempt + 1,
            finalDelayMs,
          },
          activeHandle: 'success',
        }
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err))

        // If we have retries left, wait per backoffType and try again
        if (attempt < maxRetries) {
          const backoffDelay = computeDelay(attempt)
          finalDelayMs = backoffDelay
          console.log(
            `[FrostDeck] Try/Catch retry ${attempt + 1}/${maxRetries} (${backoffType}), waiting ${backoffDelay}ms`,
          )
          await this.interruptibleSleep(backoffDelay)
          if (this.context.aborted) break
        }
      }
    }

    // All attempts failed — follow the catch branch
    const errorMsg = lastError?.message ?? 'Unknown error'
    const errorType = lastError?.constructor.name ?? 'Error'
    const errorStack = lastError?.stack ?? ''
    this.context.variables['_error'] = errorMsg
    return {
      output: {
        success: false,
        error: errorMsg,
        errorType,
        errorStack,
        attempts: maxRetries + 1,
        finalDelayMs,
      },
      activeHandle: 'catch',
    }
  }

  private async execSwitchCase(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const expression = String(config.expression ?? '')

    if (expression === '' && config.expression === undefined) {
      throw new Error('Switch-case failed: no expression configured')
    }

    const cases = config.cases
    const defaultMatchType = String(config.caseType ?? config.matchType ?? 'exact')
    let caseList: { value: string; label?: string; matchType: string }[] = []

    if (Array.isArray(cases)) {
      caseList = cases.map((c, i) => {
        if (typeof c === 'object' && c !== null && 'value' in c) {
          const obj = c as Record<string, unknown>
          return {
            value: String(obj.value),
            label: (obj.label as string | undefined) ?? `Case ${i + 1}`,
            matchType: String(obj.matchType ?? defaultMatchType),
          }
        }
        return { value: String(c), label: `Case ${i + 1}`, matchType: defaultMatchType }
      })
    }

    // Find matching case using matchType
    for (let i = 0; i < caseList.length; i++) {
      const c = caseList[i]
      const matches =
        config.caseSensitive === false && c.matchType !== 'regex'
          ? switchCaseMatches(expression.toLowerCase(), c.value.toLowerCase(), c.matchType)
          : switchCaseMatches(expression, c.value, c.matchType)
      if (matches) {
        return {
          output: {
            expression,
            matchedCase: i,
            matchedValue: c.value,
            matchType: c.matchType,
          },
          activeHandle: `case-${i + 1}`,
        }
      }
    }

    // No match — go to default
    return {
      output: {
        expression,
        matchedCase: 'default',
        matchedValue: null,
        matchType: null,
      },
      activeHandle: 'default',
    }
  }

  // -- Data -----------------------------------------------------------------

  private async execSetVariable(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    if (!this.context) throw new Error('No execution context')

    const name = String(config.name ?? '')
    const value = config.value

    if (!name) throw new Error('No variable name configured')

    this.context.variables[name] = value
    return { output: { name, value }, activeHandle: undefined }
  }

  private async execParseJson(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const input = String(config.input ?? config.data ?? '')
    if (!input) throw new Error('Parse JSON failed: no input provided')

    try {
      const parsed = JSON.parse(input)
      return { output: readJsonPath(parsed, String(config.path ?? '')), activeHandle: undefined }
    } catch (err) {
      throw new Error(
        `Parse JSON failed: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  private async execTransformData(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const input = config.input
    const text = typeof input === 'string' ? input : JSON.stringify(input)
    // An object that came through {{...}} arrives as JSON text.
    const data = parseJsonOrNull(input)
    const operation = String(config.operation ?? 'uppercase')
    const delimiter = String(config.delimiter ?? '') || ','
    const pattern = String(config.pattern ?? '')
    const replacement = String(config.replacement ?? '')

    let result: unknown

    switch (operation) {
      case 'stringify':
        result = JSON.stringify(data ?? input, null, 2)
        break
      case 'uppercase':
      case 'to-upper':
        result = text.toUpperCase()
        break
      case 'lowercase':
      case 'to-lower':
        result = text.toLowerCase()
        break
      case 'trim':
        result = text.trim()
        break
      case 'split':
        result = text.split(delimiter.replaceAll('\\n', '\n').replaceAll('\\t', '\t'))
        break
      case 'join':
        result = Array.isArray(data) ? data.join(delimiter) : text
        break
      case 'length':
        result = Array.isArray(data) ? data.length : text.length
        break
      case 'keys':
        result = data ? Object.keys(data) : []
        break
      case 'values':
        result = data ? Object.values(data) : []
        break
      case 'replace':
        if (!pattern) throw new Error('Transform Data failed: nothing to search for')
        result = text.split(pattern).join(replacement)
        break
      case 'regex-match':
        result = text.match(new RegExp(pattern, String(config.flags ?? 'g'))) ?? []
        break
      case 'regex-replace':
        result = text.replace(new RegExp(pattern, String(config.flags ?? 'g')), replacement)
        break
      default:
        throw new Error(`Transform Data failed: unknown operation "${operation}"`)
    }

    return { output: result, activeHandle: undefined }
  }

  // -- Output ---------------------------------------------------------------

  private async execNotification(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const title = String(config.title ?? 'FrostDeck')
    const body = String(config.body ?? config.message ?? '')

    const notification = new Notification({ title, body, silent: config.sound === false })
    notification.show()

    return { output: { title, body }, activeHandle: undefined }
  }

  private async execLogOutput(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const message = String(config.message ?? config.text ?? '')
    const level = String(config.level ?? 'info')

    console.log(`[Workflow ${level}] ${message}`)
    return { output: { message, level }, activeHandle: undefined }
  }

  // -- Clipboard ------------------------------------------------------------

  private async execClipboardCopy(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const text = String(config.text ?? config.value ?? '')
    clipboard.writeText(text)
    return { output: { copied: text }, activeHandle: undefined }
  }

  private async execClipboardPaste(): Promise<{
    output: unknown
    activeHandle: OutputHandle
  }> {
    const text = clipboard.readText()
    return { output: { pasted: text }, activeHandle: undefined }
  }

  // -- Output (write-output) -----------------------------------------------

  private async execWriteOutput(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    if (!this.context) throw new Error('No execution context')

    const key = String(config.key ?? 'result')
    const value = config.value

    this.context.variables[key] = value
    return { output: { key, value }, activeHandle: undefined }
  }

  // -- Window Management ----------------------------------------------------

  private async execFindWindow(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const wm = await import('./window-manager')
    const sc = await import('./screen-capture')
    const match = String(config.match ?? '')
    const matchType = String(config.matchType ?? 'contains') as 'contains' | 'exact' | 'regex'
    const startedAt = Date.now()
    if (!match) {
      return {
        output: {
          windows: [],
          count: 0,
          found: false,
          error: 'No window match pattern provided',
          _meta: windowMeta('find-window', { startedAt, warnings: ['No window match pattern provided'] }),
        },
        activeHandle: undefined,
      }
    }
    try {
      const windows = await wm.findWindow(match, matchType)
      // Enrich the first match with screen bounds from the native addon so
      // downstream nodes can chain {{findWindow.bounds.x}} / .width into
      // Click / OCR / Move-Window / Screenshot regions.
      const firstBounds = windows.length > 0 ? sc.findWindowBounds(match) : null
      const boundsObj = firstBounds
        ? { x: firstBounds.x, y: firstBounds.y, width: firstBounds.width, height: firstBounds.height }
        : undefined
      const processName = firstBounds?.processName ?? windows[0]?.processName ?? undefined
      const pid = windows[0]?.pid
      return {
        output: {
          found: windows.length > 0,
          windows,
          count: windows.length,
          handle: windows[0]?.handle ?? null,
          title: windows[0]?.mainWindowTitle ?? null,
          bounds: boundsObj ?? null,
          processName: processName ?? null,
          pid: pid ?? null,
          _meta: windowMeta('find-window', {
            startedAt,
            bounds: boundsObj,
            pid,
            processName,
            isMaximized: false,
            isMinimized: false,
          }),
        },
        activeHandle: undefined,
      }
    } catch (err) {
      return {
        output: {
          found: false,
          windows: [],
          count: 0,
          error: err instanceof Error ? err.message : String(err),
          _meta: windowMeta('find-window', {
            startedAt,
            warnings: [err instanceof Error ? err.message : String(err)],
          }),
        },
        activeHandle: undefined,
      }
    }
  }

  private async execListDisplays(): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const sc = await import('./screen-capture')
    const displays = sc.listDisplays()
    const primary = displays.find((d) => d.primary) ?? displays[0]
    return {
      output: {
        displays,
        count: displays.length,
        primary,
      },
      activeHandle: undefined,
    }
  }

  private async execFocusWindow(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const wm = await import('./window-manager')
    const sc = await import('./screen-capture')
    const match = String(config.match ?? '')
    const startedAt = Date.now()
    if (!match) {
      return {
        output: {
          success: false,
          error: 'No window match pattern provided',
          _meta: windowMeta('focus-window', { startedAt, warnings: ['No window match pattern provided'] }),
        },
        activeHandle: undefined,
      }
    }
    try {
      const result = await wm.focusWindow(match)
      const firstBounds = sc.findWindowBounds(match)
      const boundsObj = firstBounds
        ? { x: firstBounds.x, y: firstBounds.y, width: firstBounds.width, height: firstBounds.height }
        : undefined
      return {
        output: {
          success: true,
          handle: result.handle,
          title: result.mainWindowTitle,
          pid: result.pid,
          processName: result.processName,
          _meta: windowMeta('focus-window', {
            startedAt,
            bounds: boundsObj,
            pid: result.pid,
            processName: result.processName,
            isMaximized: false,
            isMinimized: false,
          }),
        },
        activeHandle: undefined,
      }
    } catch (err) {
      return {
        output: {
          success: false,
          error: err instanceof Error ? err.message : String(err),
          _meta: windowMeta('focus-window', {
            startedAt,
            warnings: [err instanceof Error ? err.message : String(err)],
          }),
        },
        activeHandle: undefined,
      }
    }
  }

  private async execMoveWindow(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const wm = await import('./window-manager')
    const match = String(config.match ?? '')
    const x = Number(config.x ?? 0)
    const y = Number(config.y ?? 0)
    const width = Number(config.width ?? 800)
    const height = Number(config.height ?? 600)
    const startedAt = Date.now()
    const result = await wm.moveWindow(match, x, y, width, height)
    return {
      output: {
        moved: result,
        x,
        y,
        width,
        height,
        _meta: windowMeta('move-window', {
          startedAt,
          bounds: { x, y, width, height },
          pid: result.pid,
          processName: result.processName,
          isMaximized: false,
          isMinimized: false,
        }),
      },
      activeHandle: undefined,
    }
  }

  private async execCloseWindow(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const wm = await import('./window-manager')
    const match = String(config.match ?? '')
    const force = config.force === true
    const startedAt = Date.now()
    const warnings: string[] = []
    let result: Awaited<ReturnType<typeof wm.closeWindow>>
    let killFallback = false
    try {
      // First attempt: graceful close. PowerShell may silently return even
      // if the window is still open, but Stop-Process (force) is only run
      // when `force` is set.
      result = await wm.closeWindow(match, force)
    } catch (err) {
      if (force) {
        // Graceful path failed and the user asked for force — locate the
        // window and kill its process by PID as a last resort.
        const windows = await wm.findWindow(match)
        if (windows.length === 0) {
          throw err
        }
        const target = windows[0]
        try {
          await wm.closeWindow(match, true)
        } catch {
          // Fallback to the process-system executor's kill path via PowerShell.
          const { spawn: psSpawn } = await import('child_process')
          await new Promise<void>((resolve, reject) => {
            const child = psSpawn(
              'powershell',
              ['-NoProfile', '-NonInteractive', '-Command', `Stop-Process -Id ${target.pid} -Force -ErrorAction Stop`],
              { shell: false, windowsHide: true },
            )
            child.on('error', reject)
            child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`Stop-Process exited ${code}`)))
          })
        }
        killFallback = true
        warnings.push(`Graceful close failed; killed PID ${target.pid} as fallback`)
        result = target
      } else {
        throw err
      }
    }
    return {
      output: {
        closed: result,
        force,
        killFallback,
        _meta: windowMeta('close-window', {
          startedAt,
          warnings,
          pid: result.pid,
          processName: result.processName,
          isMaximized: false,
          isMinimized: false,
        }),
      },
      activeHandle: undefined,
    }
  }

  private async execWaitForWindow(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const wm = await import('./window-manager')
    const match = String(config.match ?? '')
    const timeout = Number(config.timeout ?? 10000)
    const pollInterval = Math.max(50, Number(config.pollInterval ?? 500))
    const matchType = String(config.matchType ?? 'contains') as 'contains' | 'exact' | 'regex'
    const waitForClose = config.waitForClose === true
    const startedAt = Date.now()

    if (waitForClose) {
      // Poll until the window is NOT found, or until timeout.
      let elapsed = 0
      while (elapsed < timeout) {
        const windows = await wm.findWindow(match, matchType)
        if (windows.length === 0) {
          return {
            output: {
              found: false,
              closed: true,
              elapsed,
              _meta: windowMeta('wait-for-window', { startedAt }),
            },
            activeHandle: undefined,
          }
        }
        await new Promise((r) => setTimeout(r, pollInterval))
        elapsed += pollInterval
      }
      throw new Error(
        `Wait for window timed out after ${timeout}ms: window matching "${match}" did not close`,
      )
    }

    const result = await wm.waitForWindow(match, timeout, matchType)
    return {
      output: {
        found: result,
        elapsed: Date.now() - startedAt,
        _meta: windowMeta('wait-for-window', {
          startedAt,
          pid: result.pid,
          processName: result.processName,
          isMaximized: false,
          isMinimized: false,
        }),
      },
      activeHandle: undefined,
    }
  }

  // -----------------------------------------------------------------------
  // IPC communication
  // -----------------------------------------------------------------------

  private emitStatus(
    nodeId: string,
    status: WorkflowNodeStatus,
    duration: number,
    output?: string,
    error?: string,
  ): void {
    if (status === 'success' || status === 'error') {
      const label = this.workflow?.nodes.find((node) => node.id === nodeId)?.label || nodeId
      this.steps.push({ nodeId, label, status, duration, output: output && redactSecrets(output), error: error && redactSecrets(error) })
    }
    if (this.depth > 0) return
    const event: NodeStatusEvent = { workflowId: this.workflow?.id, nodeId, status, duration, output, error }
    this.window?.webContents.send('workflow:node-status', event)
  }

  private emitLogEntry(
    node: WorkflowNode,
    status: WorkflowNodeStatus,
    duration: number,
    output?: string,
    error?: string,
  ): void {
    this.window?.webContents.send('workflow:log-entry', {
      nodeId: node.id,
      nodeLabel: node.label,
      nodeType: node.type,
      status,
      startedAt: new Date().toISOString(),
      duration,
      output: output !== undefined ? redactSecrets(output) : undefined,
      error: error !== undefined ? redactSecrets(error) : undefined,
    })
  }

  private sendCompletion(
    status: 'success' | 'error' | 'cancelled',
    error?: string,
  ): void {
    if (this.depth > 0) return
    const duration = this.context ? Date.now() - this.context.startTime : 0
    this.window?.webContents.send('workflow:execution-complete', {
      workflowId: this.workflow?.id,
      status,
      duration,
      error,
    })
  }

  // -----------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------

  private previewOutput(output: unknown): string | undefined {
    if (output === null || output === undefined) return undefined
    const str = typeof output === 'object' ? JSON.stringify(output) : String(output)
    return str.length > 200 ? str.slice(0, 200) + '...' : str
  }

  // -- Screen & Image --------------------------------------------------------

  private async execScreenshot(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    try {
      const screenCapture = await import('../services/screen-capture')
      const result = await screenCapture.takeScreenshot({
        region: (config.region as 'full' | 'window' | 'custom') ?? 'full',
        x: Number(config.x ?? 0),
        y: Number(config.y ?? 0),
        width: Number(config.width ?? 1920),
        height: Number(config.height ?? 1080),
        savePath: config.savePath ? String(config.savePath) : undefined,
      })
      return { output: result, activeHandle: undefined }
    } catch (err) {
      throw new Error(
        `Screenshot failed: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  private async execFindImage(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const imagePath = String(config.imagePath ?? '')
    const confidence = Number(config.confidence ?? 0.8)

    if (!imagePath) throw new Error('Find Image failed: no image path configured')

    try {
      const screenCapture = await import('../services/screen-capture')
      const result = await screenCapture.findImageOnScreen(imagePath, confidence)
      return { output: result, activeHandle: undefined }
    } catch (err) {
      throw new Error(
        `Find Image failed: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  private async execOcrRead(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    // Scope selects the targeting mode. Default is 'region' for back-compat
    // with existing workflows that only set x/y/w/h.
    const rawScope = String(config.scope ?? '').toLowerCase()
    const scope = (['region', 'window', 'display'] as const).includes(rawScope as never)
      ? (rawScope as 'region' | 'window' | 'display')
      : 'region'

    try {
      const screenCapture = await import('../services/screen-capture')
      const result = await screenCapture.ocrReadRegion({
        scope,
        x: Number(config.x ?? 0),
        y: Number(config.y ?? 0),
        width: Number(config.width ?? 500),
        height: Number(config.height ?? 100),
        windowMatch: config.windowMatch ? String(config.windowMatch) : undefined,
        displayIndex: config.displayIndex !== undefined && config.displayIndex !== ''
          ? Number(config.displayIndex)
          : undefined,
      })
      // Soft failures (window not found, empty region, etc.) must propagate
      // as real errors so downstream nodes don't silently run on bad data.
      // Callers who want to recover can wrap the OCR node in a try-catch.
      if (!result.success) {
        throw new Error(result.message)
      }
      return { output: result, activeHandle: undefined }
    } catch (err) {
      throw new Error(
        `OCR Read failed: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  private async execPixelColor(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const x = Number(config.x ?? 0)
    const y = Number(config.y ?? 0)

    try {
      const screenCapture = await import('../services/screen-capture')
      const result = await screenCapture.getPixelColor(x, y)
      const expected = String(config.expectedColor ?? '').trim().toLowerCase()
      return { output: expected ? { ...result, matches: result.hex === expected } : result, activeHandle: undefined }
    } catch (err) {
      throw new Error(
        `Pixel Color failed at (${x}, ${y}): ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  // -- Subworkflow -----------------------------------------------------------

  private async execRunWorkflow(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    const workflowId = String(config.workflowId ?? '')
    const waitForCompletion = config.waitForCompletion !== false

    if (!workflowId) throw new Error('Run Workflow failed: no workflow ID configured')

    const targetWorkflow = workflowsRepo.getWorkflowById(workflowId)
    if (!targetWorkflow) throw new Error(`Run Workflow failed: workflow "${workflowId}" not found`)

    const given = Object.entries((config.inputVariables as Record<string, unknown>) ?? {})
    const startWith: Workflow = {
      ...targetWorkflow,
      variables: [
        ...(targetWorkflow.variables ?? []).filter((variable) => !given.some(([name]) => name === variable.name)),
        ...given.map(([name, value]) => ({
          id: `__in_${name}`,
          name,
          type: 'string' as const,
          defaultValue: String(value ?? ''),
          description: 'Given by the workflow that runs this one',
        })),
      ],
    }

    console.log(`[FrostDeck] Running sub-workflow: "${targetWorkflow.name}" (${workflowId})`)

    if (this.depth >= MAX_WORKFLOW_DEPTH) {
      throw new Error(`Run Workflow failed: "${targetWorkflow.name}" is too deep. More than ${MAX_WORKFLOW_DEPTH} workflows run inside each other. Does one of them run itself?`)
    }
    const subRunner = new WorkflowRunner(this.window, this.depth + 1)
    this.children.add(subRunner)
    const running = subRunner.execute(startWith).finally(() => this.children.delete(subRunner))

    if (waitForCompletion) {
      const result = await running
      if (result.status !== 'success') {
        throw new Error(`Run Workflow failed: "${targetWorkflow.name}" ended with ${result.status}: ${result.error ?? 'no reason given'}`)
      }
      return {
        output: { workflowId, name: targetWorkflow.name, completed: true },
        activeHandle: undefined,
      }
    } else {
      // Fire and forget
      running.catch((err) => {
        console.error(`[FrostDeck] Sub-workflow "${targetWorkflow.name}" failed:`, err)
      })
      return {
        output: { workflowId, name: targetWorkflow.name, started: true },
        activeHandle: undefined,
      }
    }
  }

  // -- Email ------------------------------------------------------------------

  private async execSendEmail(
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    let nodemailer: typeof import('nodemailer')
    try {
      nodemailer = require('nodemailer')
    } catch {
      throw new Error('send-email requires nodemailer. Run: npm install nodemailer')
    }

    const smtpHost = String(config.smtpHost ?? '')
    const smtpPort = Number(config.smtpPort) || 587
    const smtpUser = String(config.smtpUser ?? '')
    const smtpPass = String(config.smtpPass ?? '')
    const to = String(config.to ?? '')
    const subject = String(config.subject ?? '')
    const body = String(config.body ?? '')
    const isHtml = Boolean(config.isHtml)

    if (!smtpHost) throw new Error('Send Email failed: no SMTP host configured')
    if (!to) throw new Error('Send Email failed: no recipient configured')

    const transport = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    })

    const info = await transport.sendMail({
      from: smtpUser,
      to,
      cc: String(config.cc ?? '') || undefined,
      bcc: String(config.bcc ?? '') || undefined,
      subject,
      [isHtml ? 'html' : 'text']: body,
    })

    return { output: { messageId: info.messageId, accepted: info.accepted }, activeHandle: undefined }
  }

  // -- Conditional Wait -------------------------------------------------------

  private async execConditionalWait(
    node: WorkflowNode,
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    if (!this.context) throw new Error('No execution context')

    // From the step itself, not from `config`: there the value is already filled in and never changes.
    const conditionKey = String(node.config?.condition ?? '')
    const operator = String(config.operator ?? 'equals')
    const value = config.value !== undefined ? String(config.value) : ''
    const pollInterval = Number(config.pollInterval ?? 1000)
    const timeout = Number(config.timeout ?? 30000)

    if (!conditionKey) throw new Error('Conditional wait failed: no condition configured')

    const startTime = Date.now()
    let iterations = 0

    while (!this.context.aborted) {
      iterations++
      const elapsed = Date.now() - startTime

      if (elapsed >= timeout) {
        throw new Error(`Conditional wait timed out after ${timeout}ms (${iterations} iterations)`)
      }

      // Resolve the condition value from context
      const resolvedCondition = substituteVariables(conditionKey, this.context)
      const left = String(resolvedCondition)

      // Use the same condition evaluation logic as if-else
      const result = this.evalCondition(left, operator, value)

      if (result) {
        return {
          output: {
            elapsed: Date.now() - startTime,
            iterations,
            finalValue: left,
          },
          activeHandle: undefined,
        }
      }

      // Wait for the poll interval before checking again
      await this.interruptibleSleep(pollInterval)
    }

    throw new Error('Conditional wait aborted')
  }

  // -- String Builder ---------------------------------------------------------

  private async execStringBuilder(
    node: WorkflowNode,
    config: Record<string, unknown>,
  ): Promise<{ output: unknown; activeHandle?: OutputHandle }> {
    if (!this.context) throw new Error('No execution context')

    // The template comes from the step itself and is filled in once. A value from
    // outside may hold {{secrets.NAME}}, and that must stay plain text.
    const template = String(node.config?.template ?? '')
    if (!template) throw new Error('String Builder failed: no template configured')

    // The editor saves its own variables as JSON text.
    const own = typeof config.variables === 'string' ? safeJsonParse(node.config?.variables as string, {}) : config.variables
    const variables = { ...this.context.variables, ...substituteConfig((own ?? {}) as Record<string, unknown>, this.context) }
    const result = String(substituteVariables(template, { ...this.context, variables }))

    return {
      output: { result, length: result.length },
      activeHandle: undefined,
    }
  }

  private cleanup(): void {
    this.context = null
    this.workflow = null
    this.pauseResolve = null
  }
}
