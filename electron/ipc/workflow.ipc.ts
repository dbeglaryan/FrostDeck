// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Execution IPC Handlers
// ---------------------------------------------------------------------------

import { BrowserWindow, dialog } from 'electron'
import { defineTrustedHandler } from './_handler'
import { nanoid } from 'nanoid'
import * as fs from 'fs'
import { getDatabase } from '../db/database'
import { WorkflowRunner } from '../services/workflow-runner'
import { BatchRunner } from '../services/batch-runner'
import * as executionsRepo from '../db/repositories/workflow-executions.repo'
import * as workflowsRepo from '../db/repositories/workflows.repo'
import {
  validateWorkflowExecuteRequest,
  validateWorkflowForExecution,
  validateWorkflowTestNodeRequest,
} from '@shared/workflow-runtime-schemas'

// ---------------------------------------------------------------------------
// Active runner references
// ---------------------------------------------------------------------------

let activeRunner: WorkflowRunner | null = null

// Store active batch runners keyed by workflowId
const activeBatchRunners = new Map<string, BatchRunner>()

// ---------------------------------------------------------------------------
// DB row → Workflow model
// ---------------------------------------------------------------------------

function updateWorkflowRunStatus(
  id: string,
  status: 'success' | 'error' | 'cancelled',
): void {
  const db = getDatabase()
  const now = new Date().toISOString()
  db.prepare(
    'UPDATE workflows SET last_run_at = ?, last_run_status = ?, run_count = run_count + 1, updated_at = ? WHERE id = ?'
  ).run(now, status, now, id)
}

// ---------------------------------------------------------------------------
// Register IPC handlers
// ---------------------------------------------------------------------------

export function registerWorkflowIPC(): void {
  // -- Execute workflow -----------------------------------------------------
  defineTrustedHandler('workflow:execute', async (_event, workflowId: string) => {
    workflowId = validateWorkflowExecuteRequest(workflowId)
    const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    if (!window) {
      throw new Error('No browser window available')
    }

    // Stop any currently running workflow
    if (activeRunner?.isRunning()) {
      activeRunner.stop()
      activeRunner = null
    }

    // Load the workflow from the database
    console.log('[FrostDeck] workflow:execute called with ID:', workflowId)
    const workflow = workflowsRepo.getWorkflowById(workflowId)
    if (!workflow) {
      console.error('[FrostDeck] Workflow not found in DB:', workflowId)
      throw new Error(`Workflow not found: ${workflowId}`)
    }
    const validatedWorkflow = validateWorkflowForExecution(workflow)
    console.log('[FrostDeck] Loaded workflow:', validatedWorkflow.name, '| Nodes:', validatedWorkflow.nodes.length)

    // Create and start the runner
    activeRunner = new WorkflowRunner(window)
    const startTime = Date.now()

    // Execute in the background (don't await in the IPC handler).
    // execute() now returns the TRUTHFUL terminal result and no longer rejects
    // on node failure — so we record `result.status`, not an assumed success.
    // The runner already emitted `workflow:execution-complete` via
    // sendCompletion(); we must NOT emit a duplicate here (that was the
    // second-success-event bug).
    activeRunner
      .execute(validatedWorkflow)
      .then((result) => {
        updateWorkflowRunStatus(workflowId, result.status)

        try {
          executionsRepo.addExecution({
            id: nanoid(10),
            workflowId,
            workflowName: validatedWorkflow.name,
            status: result.status,
            startedAt: new Date(startTime).toISOString(),
            duration: result.durationMs,
            error: result.error ?? null,
            nodeResults: JSON.stringify(result.steps),
          })
        } catch (e) {
          console.error('[FrostDeck] Failed to save execution record:', e)
        }
      })
      .catch((err) => {
        // execute() resolves for node failures; this path is for truly
        // unexpected errors (validation, engine crash). The runner may not
        // have emitted a completion event in that case, so send one.
        console.error('Workflow execution error:', err)
        updateWorkflowRunStatus(workflowId, 'error')

        const errorMsg = err instanceof Error ? err.message : String(err)

        try {
          executionsRepo.addExecution({
            id: nanoid(10),
            workflowId,
            workflowName: validatedWorkflow.name,
            status: 'error',
            startedAt: new Date(startTime).toISOString(),
            duration: Date.now() - startTime,
            error: errorMsg,
            nodeResults: null,
          })
        } catch (e) {
          console.error('[FrostDeck] Failed to save execution record:', e)
        }

        window.webContents.send('workflow:execution-complete', {
          workflowId,
          status: 'error',
          duration: Date.now() - startTime,
          error: errorMsg,
        })
      })
      .finally(() => {
        if (activeRunner && !activeRunner.isRunning()) {
          activeRunner = null
        }
      })

    return { success: true }
  })

  // -- Pause ----------------------------------------------------------------
  defineTrustedHandler('workflow:pause', async () => {
    if (!activeRunner?.isRunning()) {
      return { success: false, error: 'No workflow is running' }
    }
    activeRunner.pause()
    return { success: true }
  })

  // -- Resume ---------------------------------------------------------------
  defineTrustedHandler('workflow:resume', async () => {
    if (!activeRunner) {
      return { success: false, error: 'No workflow is paused' }
    }
    activeRunner.resume()
    return { success: true }
  })

  // -- Stop -----------------------------------------------------------------
  defineTrustedHandler('workflow:stop', async () => {
    if (!activeRunner) {
      return { success: false, error: 'No workflow is running' }
    }
    activeRunner.stop()
    activeRunner = null
    return { success: true }
  })

  // -- Step over ------------------------------------------------------------
  defineTrustedHandler('workflow:step-over', async () => {
    if (!activeRunner) {
      return { success: false, error: 'No workflow is running' }
    }
    activeRunner.stepOver()
    return { success: true }
  })

  // -- Set speed ------------------------------------------------------------
  defineTrustedHandler('workflow:set-speed', (_event, speed: number) => {
    if (activeRunner) {
      activeRunner.setSpeed(speed)
    }
  })

  // -- Test single node -----------------------------------------------------
  defineTrustedHandler(
    'workflow:test-node',
    async (_event, workflowId: string, nodeId: string, pinnedData?: Record<string, unknown>) => {
      try {
        ({ workflowId, nodeId, pinnedData } = validateWorkflowTestNodeRequest({
          workflowId,
          nodeId,
          pinnedData,
        }))

        const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
        if (!window) {
          return { output: null, duration: 0, error: 'No browser window available' }
        }

        // Load workflow using the local helper (same as workflow:execute)
        const workflow = workflowsRepo.getWorkflowById(workflowId)
        if (!workflow) return { output: null, duration: 0, error: 'Workflow not found' }
        const validatedWorkflow = validateWorkflowForExecution(workflow)

        // workflow.nodes is already parsed as WorkflowNode[]
        const node = validatedWorkflow.nodes.find((n) => n.id === nodeId)
        if (!node) return { output: null, duration: 0, error: 'Node not found' }

        // WorkflowRunner requires a BrowserWindow
        const runner = new WorkflowRunner(window)
        const startTime = Date.now()

        // Build context from pinned upstream data (if available)
        const context: Record<string, unknown> = {}
        if (pinnedData) {
          // Collect pinned outputs from upstream nodes as mock input data
          for (const edge of validatedWorkflow.edges) {
            if (edge.target === nodeId && pinnedData[edge.source] !== undefined) {
              context[`upstream_${edge.source}`] = pinnedData[edge.source]
            }
          }
          // Also expose all pinned data under a flat key for general access
          Object.assign(context, pinnedData)
        }

        // Execute just this one node with the context (includes pinned upstream data)
        const result = await runner.executeNodeAlone(node, context)
        const duration = Date.now() - startTime

        return { output: result, duration, error: null }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        return { output: null, duration: 0, error: message }
      }
    }
  )

  // -- Export workflow to file -----------------------------------------------
  defineTrustedHandler('workflows:export-file', async (_event, { workflowId }: { workflowId: string }) => {
    try {
      const workflow = workflowsRepo.getWorkflowById(workflowId)
      if (!workflow) {
        return { success: false, error: `Workflow not found: ${workflowId}` }
      }

      // Deep-clone and replace {{secrets.XXX}} with {{SECRET:XXX}} portable placeholders
      const sanitized = JSON.parse(JSON.stringify(workflow)) as Record<string, unknown>

      function sanitizeValue(val: unknown): unknown {
        if (typeof val === 'string') {
          return val.replace(/\{\{secrets\.([^}]+)\}\}/g, '{{SECRET:$1}}')
        }
        if (Array.isArray(val)) {
          return val.map(sanitizeValue)
        }
        if (val && typeof val === 'object') {
          const out: Record<string, unknown> = {}
          for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
            out[k] = sanitizeValue(v)
          }
          return out
        }
        return val
      }

      const sanitizedWorkflow = sanitizeValue(sanitized)

      const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
      const result = await dialog.showSaveDialog(win ?? undefined!, {
        title: 'Export Workflow',
        defaultPath: `${workflow.name.replace(/[^a-z0-9_-]/gi, '-').toLowerCase()}.ldwf.json`,
        filters: [{ name: 'FrostDeck Workflow', extensions: ['ldwf.json'] }],
      })

      if (result.canceled || !result.filePath) {
        return { success: false, cancelled: true }
      }

      const json = JSON.stringify({ version: '1.0.0', exportedAt: new Date().toISOString(), workflow: sanitizedWorkflow }, null, 2)
      await fs.promises.writeFile(result.filePath, json, 'utf8')

      return { success: true, path: result.filePath }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  // -- Import workflow from file ---------------------------------------------
  defineTrustedHandler('workflows:import-file', async () => {
    try {
      const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
      const result = await dialog.showOpenDialog(win ?? undefined!, {
        title: 'Import Workflow',
        filters: [
          { name: 'FrostDeck Workflow', extensions: ['ldwf.json', 'json'] },
          { name: 'All Files', extensions: ['*'] },
        ],
        properties: ['openFile'],
      })

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, cancelled: true }
      }

      const content = await fs.promises.readFile(result.filePaths[0], 'utf8')
      const parsed: unknown = JSON.parse(content)

      // Support both wrapped format { workflow: ... } and bare workflow format
      const imported = (parsed as { workflow?: unknown } | null)?.workflow ?? parsed
      if (typeof imported !== 'object' || imported === null || !Array.isArray((imported as { nodes?: unknown }).nodes)) {
        return { success: false, error: 'This is not a FrostDeck workflow file.' }
      }

      // {{SECRET:XXX}} is how an exported file names a secret
      const placeholderSet = new Set<string>()

      function restoreSecrets(val: unknown): unknown {
        if (typeof val === 'string') {
          return val.replace(/\{\{SECRET:([^}]+)\}\}/g, (_all, name: string) => {
            placeholderSet.add(name)
            return `{{secrets.${name}}}`
          })
        }
        if (Array.isArray(val)) return val.map(restoreSecrets)
        if (val && typeof val === 'object') {
          return Object.fromEntries(Object.entries(val).map(([key, value]) => [key, restoreSecrets(value)]))
        }
        return val
      }

      const workflowData = restoreSecrets(imported) as Record<string, unknown>

      // Assign a new ID and timestamps, then persist to the DB
      const newId = nanoid(10)
      workflowData.id = newId
      workflowData.runCount = 0
      delete workflowData.lastRunAt
      delete workflowData.lastRunStatus
      workflowData.createdAt = new Date().toISOString()
      workflowData.updatedAt = new Date().toISOString()

      workflowsRepo.createWorkflow(workflowData as unknown as Parameters<typeof workflowsRepo.createWorkflow>[0])

      return { success: true, workflowId: newId, placeholders: Array.from(placeholderSet) }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  // -- Batch: start ----------------------------------------------------------
  defineTrustedHandler('batch:start', async (event, { workflowId, items, concurrency }: { workflowId: string; items: unknown[]; concurrency: number }) => {
    const wf = workflowsRepo.getWorkflowById(workflowId)
    if (!wf) return { success: false, error: 'Workflow not found' }
    const win = BrowserWindow.fromWebContents(event.sender)!
    const runner = new BatchRunner(win, wf, items, concurrency)
    activeBatchRunners.set(workflowId, runner)
    runner.run().then((result) => {
      win.webContents.send('batch:complete', result)
      activeBatchRunners.delete(workflowId)
    }).catch((err) => {
      win.webContents.send('batch:complete', { error: String(err) })
      activeBatchRunners.delete(workflowId)
    })
    return { success: true }
  })

  // -- Batch: pause ----------------------------------------------------------
  defineTrustedHandler('batch:pause', (_, workflowId: string) => {
    activeBatchRunners.get(workflowId)?.pause()
    return { success: true }
  })

  // -- Batch: resume ---------------------------------------------------------
  defineTrustedHandler('batch:resume', (_, workflowId: string) => {
    activeBatchRunners.get(workflowId)?.resume()
    return { success: true }
  })

  // -- Batch: abort ----------------------------------------------------------
  defineTrustedHandler('batch:abort', (_, workflowId: string) => {
    activeBatchRunners.get(workflowId)?.abort()
    return { success: true }
  })
}
