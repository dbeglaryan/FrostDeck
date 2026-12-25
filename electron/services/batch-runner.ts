// ---------------------------------------------------------------------------
// FrostDeck  -  BatchRunner
// Runs a workflow N times, once per input item, with concurrency control.
// ---------------------------------------------------------------------------

import { BrowserWindow } from 'electron'
import { WorkflowRunner } from './workflow-runner'
import type { Workflow } from '@shared/workflow.types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface BatchItemResult {
  index: number
  item: unknown
  success: boolean
  error?: string
  duration: number
}

interface BatchRunResult {
  total: number
  successes: number
  failures: number
  results: BatchItemResult[]
}

// ---------------------------------------------------------------------------
// BatchRunner class
// ---------------------------------------------------------------------------

export class BatchRunner {
  private results: BatchItemResult[] = []
  private aborted = false
  private paused = false
  private pauseResolve: (() => void) | null = null

  constructor(
    private win: BrowserWindow,
    private workflow: Workflow,
    private items: unknown[],
    private concurrency: number = 3,
  ) {}

  // ---------------------------------------------------------------------------
  // Public controls
  // ---------------------------------------------------------------------------

  pause(): void {
    this.paused = true
  }

  resume(): void {
    this.paused = false
    this.pauseResolve?.()
  }

  abort(): void {
    this.aborted = true
    this.resume()
  }

  // ---------------------------------------------------------------------------
  // Core run loop
  // ---------------------------------------------------------------------------

  async run(): Promise<BatchRunResult> {
    const total = this.items.length
    let successes = 0
    let failures = 0

    // Process items in batches of `concurrency`
    for (let batchStart = 0; batchStart < total; batchStart += this.concurrency) {
      // Check abort before starting a new batch
      if (this.aborted) break

      // Check / wait for pause
      if (this.paused) {
        await new Promise<void>((resolve) => {
          this.pauseResolve = resolve
        })
        this.pauseResolve = null
      }

      if (this.aborted) break

      const batchEnd = Math.min(batchStart + this.concurrency, total)
      const batchIndices: number[] = []
      for (let i = batchStart; i < batchEnd; i++) {
        batchIndices.push(i)
      }

      // Run current batch concurrently
      const batchPromises = batchIndices.map((index) => this.runItem(index))
      const batchResults = await Promise.all(batchPromises)

      for (const result of batchResults) {
        this.results.push(result)
        if (result.success) {
          successes++
        } else {
          failures++
        }
      }

      // Emit progress (fire-and-forget)
      const currentItems = batchIndices.map((i) => this.items[i])
      this.win.webContents.send('batch:progress', {
        completed: this.results.length,
        total,
        successes,
        failures,
        currentItems,
      })
    }

    return {
      total,
      successes,
      failures,
      results: this.results,
    }
  }

  // ---------------------------------------------------------------------------
  // Run a single item
  // ---------------------------------------------------------------------------

  private async runItem(index: number): Promise<BatchItemResult> {
    const item = this.items[index]
    const start = Date.now()

    try {
      // Shallow-clone the workflow; only variables differ per item
      const cloned: Workflow = {
        ...this.workflow,
        nodes: this.workflow.nodes.map((n) => ({ ...n, config: { ...n.config } })),
        edges: [...this.workflow.edges],
        variables: this.workflow.variables.map((v) => ({ ...v })),
      }

      // Inject batch context as workflow variables
      const batchItemVar = cloned.variables.find((v) => v.name === '_batchItem')
      if (batchItemVar) {
        batchItemVar.defaultValue = item
      } else {
        cloned.variables.push({
          name: '_batchItem',
          type: 'object',
          defaultValue: item,
          description: 'Current batch item',
        })
      }

      const batchIndexVar = cloned.variables.find((v) => v.name === '_batchIndex')
      if (batchIndexVar) {
        batchIndexVar.defaultValue = index
      } else {
        cloned.variables.push({
          name: '_batchIndex',
          type: 'number',
          defaultValue: index,
          description: 'Current batch item index',
        })
      }

      const runner = new WorkflowRunner(this.win)
      // execute() returns the truthful terminal status; a batch item whose
      // workflow failed must be reported as failed, not as success.
      const result = await runner.execute(cloned)

      return {
        index,
        item,
        success: result.status === 'success',
        error: result.status === 'success' ? undefined : (result.error ?? 'Workflow run failed'),
        duration: result.durationMs,
      }
    } catch (err: unknown) {
      return {
        index,
        item,
        success: false,
        error: err instanceof Error ? err.message : String(err),
        duration: Date.now() - start,
      }
    }
  }
}
