// ---------------------------------------------------------------------------
// FrostDeck  -  Scheduler Daemon
// ---------------------------------------------------------------------------
//
// On app startup, loads all enabled scheduled tasks from DB and arms a single
// setTimeout that fires at the next-soonest scheduled moment. After firing,
// it executes every task whose next-fire falls within a small slack window
// (so clusters that should fire at the same minute fire together) and then
// recomputes the next-fire and re-arms the timer.
//
// This replaces the legacy 60-second setInterval scan, which woke the main
// process every minute even when the next fire was hours away. Idle CPU is
// now effectively zero between fires.
//

import { BrowserWindow } from 'electron'
import { defineTrustedHandler } from '../ipc/_handler'
import { safeJsonParse } from '../utils/safe-json'
import { nanoid } from 'nanoid'
import { getDatabase } from '../db/database'
import * as schedulesRepo from '../db/repositories/schedules.repo'
import * as historyRepo from '../db/repositories/history.repo'
import * as tilesRepo from '../db/repositories/tiles.repo'
import * as workflowsRepo from '../db/repositories/workflows.repo'
import * as executionsRepo from '../db/repositories/workflow-executions.repo'
import type { ScheduledTask } from '@shared/index'
import { computeNextFire, computeNextRun, shouldRunNow } from './scheduler-cron'
import { WorkflowRunner } from './workflow-runner'
import { shouldFire } from './trigger-conditions'
import { executeTile } from '../ipc/launcher.ipc'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Maximum delay we ever schedule. Re-arming at least once a day insulates
 * the daemon from DST shifts, system clock changes, and OS suspend/resume
 * events that can otherwise strand a long-pending timer.
 */
const MAX_TIMER_DELAY_MS = 24 * 60 * 60 * 1000

/**
 * Tasks whose next-fire falls within `now + FIRE_WINDOW_MS` are all fired
 * during the same tick. This lets clusters that should fire at the same
 * minute fire together even when timer drift puts us a few ms early or
 * late, without double-firing the next minute.
 */
const FIRE_WINDOW_MS = 250

/** Lower bound to avoid a 0ms reschedule loop after firing. */
const MIN_TIMER_DELAY_MS = 50

// ---------------------------------------------------------------------------
// Scheduler Daemon
// ---------------------------------------------------------------------------

interface SchedulerTask {
  id: string
  name: string
  cronExpression: string
  tileId?: string
  workflowId?: string
  enabled: boolean
  lastRunAt?: string
  runOnMissed?: boolean
  /**
   * Epoch-ms of the last fire-instant we executed for this task. Used to
   * dedupe within a single daemon lifetime: if a timer fires a few ms
   * early and our slack window catches the *previous* minute's match
   * (which we already executed), we skip it. Reset to 0 when a task is
   * (re)added so a new schedule fires immediately if due.
   */
  lastFiredInstantMs?: number
}

export class SchedulerDaemon {
  private tasks: Map<string, SchedulerTask> = new Map()
  /**
   * The single in-flight setTimeout id, or null when no timer is armed
   * (e.g. there are no enabled tasks). Replaced by `rescheduleTimer()`
   * after every reschedule trigger.
   */
  private timerId: ReturnType<typeof setTimeout> | null = null

  /**
   * Start the daemon: load tasks from DB, check for missed runs, then arm
   * the next-fire timer. There is no recurring poll — we wake only when
   * the next scheduled task is due.
   */
  start(): void {
    this.loadFromDB()
    this.checkMissedRuns()
    this.rescheduleTimer()

    console.log('[SchedulerDaemon] Started with', this.tasks.size, 'tasks')
  }

  /** Stop the daemon and clear any pending timer. */
  stop(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId)
      this.timerId = null
    }
    console.log('[SchedulerDaemon] Stopped')
  }

  /**
   * Public hook called by the IPC handlers (and live-update methods) when
   * the set of schedules changes — created, updated, deleted, toggled.
   * Reloads from DB and re-arms the timer. Cheap; safe to call repeatedly.
   */
  notifySchedulesChanged(): void {
    this.loadFromDB()
    this.rescheduleTimer()
  }

  /** Reload all tasks from the database */
  private loadFromDB(): void {
    try {
      const tasks = schedulesRepo.getAllScheduledTasks()
      this.tasks.clear()
      for (const task of tasks) {
        if (task.enabled) {
          this.tasks.set(task.id, {
            id: task.id,
            name: task.name,
            cronExpression: task.cronExpression,
            tileId: task.tileId,
            workflowId: task.workflowId,
            enabled: task.enabled,
            lastRunAt: task.lastRunAt,
          })
        }
      }
    } catch (err) {
      console.error('[SchedulerDaemon] Failed to load tasks:', err)
    }
  }

  /** Check for tasks that should have run while the app was closed */
  private checkMissedRuns(): void {
    const now = new Date()
    for (const task of this.tasks.values()) {
      if (!task.lastRunAt) continue

      const lastRun = new Date(task.lastRunAt)
      const diffMs = now.getTime() - lastRun.getTime()

      // If a task was last run more than 2 minutes ago and should run now,
      // fire it (handles app-was-closed scenario)
      if (diffMs > 120_000 && shouldRunNow(task.cronExpression)) {
        console.log('[SchedulerDaemon] Firing missed task:', task.name)
        this.executeTask(task)
      }
    }
  }

  /**
   * Compute the soonest fire-time across enabled tasks and re-arm the
   * single setTimeout. Capped at MAX_TIMER_DELAY_MS so DST shifts, system
   * clock changes, and long OS suspensions can't strand a far-future timer.
   *
   * Visible for testing.
   */
  rescheduleTimer(now: number = Date.now()): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId)
      this.timerId = null
    }

    const next = computeNextFire(this.tasks.values(), new Date(now))

    let delayMs: number
    if (next === null) {
      // No enabled tasks — sleep up to one day, then re-check (cheap).
      delayMs = MAX_TIMER_DELAY_MS
    } else {
      const raw = next.fireAt - now
      delayMs = Math.min(MAX_TIMER_DELAY_MS, Math.max(MIN_TIMER_DELAY_MS, raw))
    }

    this.timerId = setTimeout(() => {
      this.timerId = null
      this.tick()
    }, delayMs)
  }

  /**
   * Fire all enabled tasks whose next-fire is at or before
   * `Date.now() + FIRE_WINDOW_MS`, then re-arm the timer.
   *
   * The slack window matters: setTimeout is allowed to fire a few ms early
   * or late, and we want clusters that nominally share a fire-minute to
   * fire together rather than each waiting for the next tick.
   *
   * Each task carries `lastFiredInstantMs` — the minute-boundary timestamp
   * we most recently executed. If the slack window snaps onto an already-
   * fired instant (because the timer fired slightly early or because we
   * looked back one minute to catch "due now" matches), we skip it instead
   * of double-firing.
   */
  private tick(): void {
    const now = Date.now()
    const fireBefore = now + FIRE_WINDOW_MS
    // Look back one minute so an "every minute" match exactly at the
    // current minute boundary still gets caught when the timer is on time
    // or slightly late.
    const lookFrom = new Date(now - 60_000)

    for (const task of this.tasks.values()) {
      if (!task.enabled) continue

      const nextIso = computeNextRun(task.cronExpression, lookFrom)
      if (!nextIso) continue
      const fireAt = new Date(nextIso).getTime()
      if (Number.isNaN(fireAt)) continue

      if (fireAt > fireBefore) continue
      if (task.lastFiredInstantMs !== undefined && fireAt <= task.lastFiredInstantMs) {
        // We've already fired this instant in the current daemon lifetime.
        continue
      }

      task.lastFiredInstantMs = fireAt
      // Fire-and-forget — each task awaits its own DB writes / history.
      // We don't block the tick loop on slow tile / workflow execution.
      void this.executeTask(task)
    }

    this.rescheduleTimer()
  }

  /** Execute a scheduled task */
  private async executeTask(task: SchedulerTask): Promise<void> {
    const now = new Date().toISOString()
    console.log(`[SchedulerDaemon] Executing task "${task.name}" at ${now}`)

    try {
      if (task.tileId) {
        await this.executeTile(task)
      } else if (task.workflowId) {
        await this.executeWorkflow(task)
      }

      // Update last_run_at in DB
      schedulesRepo.updateScheduledTask(task.id, {
        lastRunAt: now,
        nextRunAt: computeNextRun(task.cronExpression),
      })
      task.lastRunAt = now
    } catch (err) {
      console.error(`[SchedulerDaemon] Task "${task.name}" failed:`, err)

      // Record failure in history
      try {
        historyRepo.addHistoryEntry({
          id: nanoid(10),
          tileId: task.tileId || task.id,
          tileName: `[Scheduled] ${task.name}`,
          tileType: 'script' as any,
          status: 'error',
          startedAt: now,
          duration: 0,
          error: err instanceof Error ? err.message : String(err),
        })
      } catch {
        // Ignore history write failures
      }
    }
  }

  /** Run a tile the same way as the dashboard */
  private async executeTile(task: SchedulerTask): Promise<void> {
    // getAllTiles() returns Record<string, Tile[]> (grouped by pageId), not an array
    const groupedTiles = tilesRepo.getAllTiles()
    let tile: { id: string; name: string; type: string; config: Record<string, unknown> | string } | undefined
    for (const pageTiles of Object.values(groupedTiles)) {
      const found = (pageTiles as Array<{ id: string; name: string; type: string; config: Record<string, unknown> | string }>).find(
        (t) => t.id === task.tileId
      )
      if (found) {
        tile = found
        break
      }
    }

    if (!tile) {
      throw new Error(`Tile not found: ${task.tileId}`)
    }

    // Record in history
    const startedAt = new Date().toISOString()
    const startTime = Date.now()

    const config = typeof tile.config === 'string' ? safeJsonParse<Record<string, unknown>>(tile.config, {}) : tile.config
    const result = await executeTile({ type: tile.type, config })
    historyRepo.addHistoryEntry({
      id: nanoid(10),
      tileId: tile.id,
      tileName: `[Scheduled] ${tile.name}`,
      tileType: tile.type as any,
      status: result.success ? 'success' : 'error',
      startedAt,
      duration: Date.now() - startTime,
      output: result.output,
      error: result.error,
    })
  }

  /** Execute a workflow via the workflow runner */
  private async executeWorkflow(task: SchedulerTask): Promise<void> {
    const workflow = workflowsRepo.getWorkflowById(task.workflowId!)

    if (!workflow) {
      throw new Error(`Workflow not found: ${task.workflowId}`)
    }

    // Check trigger conditions before executing
    const triggerNode = workflow.nodes.find((n) => n.type.endsWith('-trigger'))
    const conditions = triggerNode?.config ?? {}
    if (!shouldFire(workflow.id, conditions)) {
      console.log(`[Scheduler] Skipping ${workflow.name}, trigger conditions not met`)
      return
    }

    // Time-window / date-range gating from the schedule-trigger config.
    if (!isWithinScheduleWindow(conditions)) {
      console.log(`[Scheduler] Skipping ${workflow.name}, outside allowed time window`)
      return
    }

    const window = BrowserWindow.getAllWindows()[0]
    if (!window) {
      throw new Error('No browser window available for workflow execution')
    }

    const runner = new WorkflowRunner(window)

    const startTime = Date.now()
    try {
      // execute() returns the truthful terminal status; a failed scheduled run
      // must be recorded as failed, not silently as success.
      const result = await runner.execute(workflow)
      const duration = result.durationMs

      const db = getDatabase()
      const now = new Date().toISOString()
      db.prepare(
        'UPDATE workflows SET last_run_at = ?, last_run_status = ?, run_count = run_count + 1, updated_at = ? WHERE id = ?'
      ).run(now, result.status, now, task.workflowId!)

      executionsRepo.addExecution({
        id: nanoid(10),
        workflowId: task.workflowId!,
        workflowName: `[Scheduled] ${workflow.name}`,
        status: result.status,
        startedAt: new Date(startTime).toISOString(),
        duration,
        error: result.error ?? null,
        nodeResults: JSON.stringify(result.steps),
      })
    } catch (err) {
      const duration = Date.now() - startTime

      executionsRepo.addExecution({
        id: nanoid(10),
        workflowId: task.workflowId!,
        workflowName: `[Scheduled] ${workflow.name}`,
        status: 'error',
        startedAt: new Date(startTime).toISOString(),
        duration,
        error: err instanceof Error ? err.message : String(err),
        nodeResults: null,
      })
      throw err
    }
  }

  // ---------------------------------------------------------------------------
  // Live update methods (called from IPC)
  // ---------------------------------------------------------------------------

  /** Add a task to the scheduler (called when a new schedule is created) */
  addTask(task: ScheduledTask): void {
    if (!task.enabled) return
    this.tasks.set(task.id, {
      id: task.id,
      name: task.name,
      cronExpression: task.cronExpression,
      tileId: task.tileId,
      workflowId: task.workflowId,
      enabled: task.enabled,
      lastRunAt: task.lastRunAt,
    })
    console.log('[SchedulerDaemon] Added task:', task.name)
    this.rescheduleTimer()
  }

  /** Remove a task from the scheduler */
  removeTask(taskId: string): void {
    if (this.tasks.delete(taskId)) {
      this.rescheduleTimer()
    }
    console.log('[SchedulerDaemon] Removed task:', taskId)
  }

  /** Update a task in the scheduler */
  updateTask(taskId: string, updates: Partial<ScheduledTask>): void {
    const existing = this.tasks.get(taskId)
    if (!existing) {
      // If the task wasn't tracked but is now enabled, add it
      if (updates.enabled) {
        const allTasks = schedulesRepo.getAllScheduledTasks()
        const full = allTasks.find((t) => t.id === taskId)
        if (full) this.addTask(full) // addTask reschedules
      }
      return
    }

    // If disabled, remove from active tracking
    if (updates.enabled === false) {
      this.tasks.delete(taskId)
      this.rescheduleTimer()
      return
    }

    // Apply updates
    if (updates.name !== undefined) existing.name = updates.name
    if (updates.cronExpression !== undefined) {
      existing.cronExpression = updates.cronExpression
      // Cron changed: previous fire-instant dedupe is meaningless.
      existing.lastFiredInstantMs = undefined
    }
    if (updates.tileId !== undefined) existing.tileId = updates.tileId
    if (updates.workflowId !== undefined) existing.workflowId = updates.workflowId
    if (updates.enabled !== undefined) existing.enabled = updates.enabled

    this.rescheduleTimer()
  }

  /** Manually trigger a task now */
  async runNow(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId)
    if (!task) {
      // Try loading from DB even if not in memory
      const allTasks = schedulesRepo.getAllScheduledTasks()
      const dbTask = allTasks.find((t) => t.id === taskId)
      if (!dbTask) throw new Error(`Task not found: ${taskId}`)
      await this.executeTask({
        id: dbTask.id,
        name: dbTask.name,
        cronExpression: dbTask.cronExpression,
        tileId: dbTask.tileId,
        workflowId: dbTask.workflowId,
        enabled: true,
      })
      return
    }
    await this.executeTask(task)
  }

  /** Get status of all active schedules with next run times */
  getStatus(): Array<{
    id: string
    name: string
    cronExpression: string
    nextRunAt?: string
    lastRunAt?: string
    enabled: boolean
  }> {
    const result: Array<{
      id: string
      name: string
      cronExpression: string
      nextRunAt?: string
      lastRunAt?: string
      enabled: boolean
    }> = []

    for (const task of this.tasks.values()) {
      result.push({
        id: task.id,
        name: task.name,
        cronExpression: task.cronExpression,
        nextRunAt: computeNextRun(task.cronExpression),
        lastRunAt: task.lastRunAt,
        enabled: task.enabled,
      })
    }

    return result
  }
}

// ---------------------------------------------------------------------------
// Singleton & IPC Registration
// ---------------------------------------------------------------------------

let daemon: SchedulerDaemon | null = null

export function getSchedulerDaemon(): SchedulerDaemon {
  if (!daemon) {
    daemon = new SchedulerDaemon()
  }
  return daemon
}

export function registerSchedulerIPC(): void {
  const d = getSchedulerDaemon()

  defineTrustedHandler('scheduler:get-status', () => {
    return d.getStatus()
  })

  defineTrustedHandler('scheduler:run-now', async (_event, taskId: string) => {
    await d.runNow(taskId)
    return { success: true }
  })
}

export function startSchedulerDaemon(): void {
  const d = getSchedulerDaemon()
  d.start()
}

export function stopSchedulerDaemon(): void {
  if (daemon) {
    daemon.stop()
    daemon = null
  }
}

/**
 * Module-level shim called by the IPC handlers in `electron/ipc/index.ts`
 * after a schedule is created / updated / deleted. Reloads the daemon's
 * in-memory task set from the DB and re-arms the next-fire timer so the
 * change takes effect immediately rather than waiting for the next poll.
 *
 * Safe to call before `startSchedulerDaemon()`: it lazily instantiates the
 * singleton, but if `start()` hasn't run yet we skip the reload (start()
 * will load + reschedule).
 */
export function notifySchedulesChanged(): void {
  if (!daemon) return // not started yet — start() will load + arm
  daemon.notifySchedulesChanged()
}

// ---------------------------------------------------------------------------
// Time-window / date-range gating
// ---------------------------------------------------------------------------

/**
 * Check whether the current time falls inside the user's configured
 * schedule window. Returns true when no constraints are set, or when all
 * enabled constraints pass. Constraints:
 *   - enableTimeWindow: hours [startHour, endHour) + weekdays[]
 *   - enableDateRange: current date between startDate and endDate (inclusive)
 * Weekdays use ISO 1=Mon..7=Sun to match the rest of the schedule UI.
 */
function isWithinScheduleWindow(config: Record<string, unknown>): boolean {
  const now = new Date()

  if (config.enableTimeWindow === true) {
    const startHour = Math.max(0, Math.min(23, Number(config.startHour ?? 0)))
    const endHour = Math.max(0, Math.min(24, Number(config.endHour ?? 24)))
    const weekdays = Array.isArray(config.weekdays)
      ? (config.weekdays as unknown[]).map(Number).filter((n) => n >= 1 && n <= 7)
      : [1, 2, 3, 4, 5, 6, 7]

    const hour = now.getHours()
    // Normalize Sunday (JS=0) to ISO 7.
    const isoDow = now.getDay() === 0 ? 7 : now.getDay()

    // Window 9→17 means "from 9:00 inclusive to 17:00 exclusive".
    const hourOk = startHour <= endHour
      ? hour >= startHour && hour < endHour
      // Overnight window (e.g. 22→6): split check.
      : hour >= startHour || hour < endHour
    if (!hourOk) return false

    if (!weekdays.includes(isoDow)) return false
  }

  if (config.enableDateRange === true) {
    const startDate = String(config.startDate ?? '').trim()
    const endDate = String(config.endDate ?? '').trim()
    const today = now.toISOString().slice(0, 10) // YYYY-MM-DD
    if (startDate && today < startDate) return false
    if (endDate && today > endDate) return false
  }

  return true
}
