// ---------------------------------------------------------------------------
// FrostDeck  -  Scheduler Daemon next-fire scheduling tests
// ---------------------------------------------------------------------------
//
// These tests exercise the next-fire timer pattern that replaced the
// per-minute setInterval poll:
//
//   1. computeNextFire() — pure function over a list of tasks.
//   2. rescheduleTimer() / tick() — single-setTimeout reschedule loop with
//      a 250ms slack window for clusters and a 24h delay cap for DST /
//      suspend resilience.
//   3. notifySchedulesChanged() — public reschedule hook used by the IPC
//      layer when a schedule is created / updated / deleted.
//
// The repo, electron, and workflow-runner modules are mocked so the daemon
// can be exercised in isolation without a database, BrowserWindow, or
// running renderer.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScheduledTask } from '@shared/index'

// --- Hoisted mock state --------------------------------------------------
//
// vi.hoisted runs before vi.mock factories, so we can share a mutable
// `tasks` reference between the test body and the mocked repo.
const mockState = vi.hoisted(() => ({
  tasks: [] as ScheduledTask[],
  updateScheduledTaskCalls: [] as Array<{ id: string; updates: Partial<ScheduledTask> }>,
}))

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
  BrowserWindow: { getAllWindows: vi.fn().mockReturnValue([]) },
  shell: {
    openExternal: vi.fn().mockResolvedValue(undefined),
    openPath: vi.fn().mockResolvedValue(''),
  },
}))

vi.mock('../db/database', () => ({
  getDatabase: vi.fn(() => ({
    prepare: vi.fn(() => ({ run: vi.fn(), all: vi.fn().mockReturnValue([]), get: vi.fn() })),
  })),
}))

vi.mock('../db/repositories/schedules.repo', () => ({
  getAllScheduledTasks: vi.fn(() => mockState.tasks),
  updateScheduledTask: vi.fn((id: string, updates: Partial<ScheduledTask>) => {
    mockState.updateScheduledTaskCalls.push({ id, updates })
  }),
  createScheduledTask: vi.fn(),
  deleteScheduledTask: vi.fn(),
}))

vi.mock('../db/repositories/history.repo', () => ({
  addHistoryEntry: vi.fn(),
}))

vi.mock('../db/repositories/tiles.repo', () => ({
  getAllTiles: vi.fn().mockReturnValue({}),
}))

vi.mock('../db/repositories/workflows.repo', () => ({
  getWorkflowById: vi.fn().mockReturnValue(null),
}))

vi.mock('../db/repositories/workflow-executions.repo', () => ({
  addExecution: vi.fn(),
}))

vi.mock('../ipc/launcher.ipc', () => ({
  executeTile: vi.fn().mockResolvedValue({ success: false, error: 'Process exited with code 1' }),
}))

vi.mock('./workflow-runner', () => ({
  WorkflowRunner: vi.fn(),
}))

vi.mock('./trigger-conditions', () => ({
  shouldFire: vi.fn().mockReturnValue(true),
}))

vi.mock('./workflow-execution-guards', () => ({
  assertSafeWorkflowUrl: vi.fn((url: string) => url),
}))

// Top-level imports of the modules under test go AFTER vi.mock factories
// so the mocks are in place when the modules first evaluate.
import { computeNextFire } from './scheduler-cron'
import { SchedulerDaemon } from './scheduler-daemon'
import { executeTile } from '../ipc/launcher.ipc'
import { getAllTiles } from '../db/repositories/tiles.repo'
import { addHistoryEntry } from '../db/repositories/history.repo'

// --- Helpers --------------------------------------------------------------

function makeTask(overrides: Partial<ScheduledTask> = {}): ScheduledTask {
  const now = new Date('2026-05-09T10:00:00.000Z').toISOString()
  return {
    id: overrides.id ?? 'task-1',
    name: overrides.name ?? 'Test task',
    cronExpression: overrides.cronExpression ?? '*/5 * * * *',
    tileId: overrides.tileId,
    workflowId: overrides.workflowId,
    enabled: overrides.enabled ?? true,
    lastRunAt: overrides.lastRunAt,
    nextRunAt: overrides.nextRunAt,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  }
}

afterEach(() => {
  mockState.tasks = []
  mockState.updateScheduledTaskCalls = []
  vi.clearAllMocks()
  vi.useRealTimers()
})

// ---------------------------------------------------------------------------
// computeNextFire — pure unit tests
// ---------------------------------------------------------------------------

describe('computeNextFire', () => {
  it('returns the soonest fire-instant across multiple enabled tasks', () => {
    // From a Tuesday 09:07 local-time anchor (Tuesdays run "every 5 minutes"
    // so 09:10 wins; the every-hour task fires next at 10:00).
    const from = new Date(2026, 4, 5, 9, 7, 30, 0) // Tue, May 5 2026
    const result = computeNextFire(
      [
        { id: 'every-hour', cronExpression: '0 * * * *', enabled: true },
        { id: 'every-five', cronExpression: '*/5 * * * *', enabled: true },
      ],
      from
    )

    expect(result).not.toBeNull()
    expect(result!.task.id).toBe('every-five')
    const fired = new Date(result!.fireAt)
    expect(fired.getMinutes()).toBe(10)
    expect(fired.getSeconds()).toBe(0)
  })

  it('skips disabled tasks and tasks with malformed cron expressions', () => {
    const from = new Date(2026, 4, 5, 9, 7, 30, 0)
    const result = computeNextFire(
      [
        { id: 'disabled', cronExpression: '* * * * *', enabled: false },
        { id: 'malformed', cronExpression: 'totally invalid', enabled: true },
        { id: 'good', cronExpression: '0 10 * * *', enabled: true },
      ],
      from
    )

    expect(result).not.toBeNull()
    expect(result!.task.id).toBe('good')
  })

  it('returns null when no tasks are eligible', () => {
    const from = new Date(2026, 4, 5, 9, 7, 30, 0)
    expect(
      computeNextFire(
        [{ id: 'd', cronExpression: '* * * * *', enabled: false }],
        from
      )
    ).toBeNull()
    expect(computeNextFire([], from)).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// SchedulerDaemon timer behaviour
// ---------------------------------------------------------------------------

describe('SchedulerDaemon.rescheduleTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Anchor at Tuesday 09:00:00 local — predictable cron offsets follow.
    vi.setSystemTime(new Date(2026, 4, 5, 9, 0, 0, 0))
  })

  it('arms a single setTimeout for the soonest task instead of polling each minute', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval')

    const daemon = new SchedulerDaemon()
    daemon.addTask(
      makeTask({ id: 't-five', cronExpression: '*/5 * * * *' })
    )

    expect(setIntervalSpy).not.toHaveBeenCalled()
    // setTimeout was called at least once (addTask reschedules); the most
    // recent armed delay should land us at 09:05 — i.e. ~5 minutes out.
    expect(setTimeoutSpy).toHaveBeenCalled()
    const lastCall = setTimeoutSpy.mock.calls.at(-1)!
    const armedDelayMs = lastCall[1] as number
    expect(armedDelayMs).toBeGreaterThan(4 * 60_000)
    expect(armedDelayMs).toBeLessThanOrEqual(5 * 60_000 + 250)

    daemon.stop()
  })

  it('caps the armed delay at 24h so DST / suspend cannot strand the timer', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')

    const daemon = new SchedulerDaemon()
    // Yearly-on-Jan-1 cron; from May 5 the next fire is ~240 days away.
    daemon.addTask(makeTask({ id: 'yearly', cronExpression: '0 0 1 1 *' }))

    const armedDelayMs = setTimeoutSpy.mock.calls.at(-1)![1] as number
    expect(armedDelayMs).toBeLessThanOrEqual(24 * 60 * 60 * 1000)
    expect(armedDelayMs).toBeGreaterThan(0)

    daemon.stop()
  })

  it('arms the daily fallback timer when no enabled tasks exist', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const daemon = new SchedulerDaemon()
    daemon.rescheduleTimer()

    const armedDelayMs = setTimeoutSpy.mock.calls.at(-1)![1] as number
    expect(armedDelayMs).toBe(24 * 60 * 60 * 1000)

    daemon.stop()
  })

  it('clears the pending timer when stop() is called (no leaked handles)', () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout')
    const daemon = new SchedulerDaemon()
    daemon.addTask(makeTask({ id: 't', cronExpression: '*/5 * * * *' }))

    daemon.stop()
    expect(clearTimeoutSpy).toHaveBeenCalled()
  })

  it('reschedules eagerly on add / update / remove instead of waiting for the next tick', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout')

    const daemon = new SchedulerDaemon()
    const before = setTimeoutSpy.mock.calls.length

    daemon.addTask(makeTask({ id: 'a', cronExpression: '*/5 * * * *' }))
    expect(setTimeoutSpy.mock.calls.length).toBeGreaterThan(before)

    const afterAdd = setTimeoutSpy.mock.calls.length
    daemon.updateTask('a', { cronExpression: '*/15 * * * *' })
    expect(setTimeoutSpy.mock.calls.length).toBeGreaterThan(afterAdd)
    // The previous timer must be cleared before the new one is armed.
    expect(clearTimeoutSpy).toHaveBeenCalled()

    const afterUpdate = setTimeoutSpy.mock.calls.length
    daemon.removeTask('a')
    expect(setTimeoutSpy.mock.calls.length).toBeGreaterThan(afterUpdate)

    daemon.stop()
  })
})

// ---------------------------------------------------------------------------
// SchedulerDaemon tick behaviour
// ---------------------------------------------------------------------------

describe('SchedulerDaemon.tick', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Anchor 1ms before the 09:05 fire-instant for the */5 cron.
    vi.setSystemTime(new Date(2026, 4, 5, 9, 4, 59, 999))
  })

  it('fires a task when its next-fire elapses, then re-arms for the next instant', async () => {
    const daemon = new SchedulerDaemon()

    // Use a tile-less, workflow-less task — executeTask short-circuits and
    // only updates lastRunAt. That gives us a clean signal that "fire happened"
    // without needing to mock launcher / workflow-runner internals.
    daemon.addTask(makeTask({ id: 't-five', cronExpression: '*/5 * * * *' }))

    // Advance past the soonest-armed timer (clamped to MIN_TIMER_DELAY_MS=50)
    // and past the 250ms slack window so tick() certainly runs.
    await vi.advanceTimersByTimeAsync(500)
    // Allow the fire-and-forget executeTask Promise to flush.
    await Promise.resolve()

    expect(mockState.updateScheduledTaskCalls.length).toBe(1)
    expect(mockState.updateScheduledTaskCalls[0].id).toBe('t-five')
    expect(mockState.updateScheduledTaskCalls[0].updates.lastRunAt).toBeDefined()
    daemon.stop()
  })

  it('does not double-fire the same minute-instant when tick() runs twice in quick succession', async () => {
    const daemon = new SchedulerDaemon()
    daemon.addTask(makeTask({ id: 't-five', cronExpression: '*/5 * * * *' }))

    // First fire: cross the 09:05:00 boundary.
    await vi.advanceTimersByTimeAsync(500)
    await Promise.resolve()
    const callsAfterFirstFire = mockState.updateScheduledTaskCalls.length
    expect(callsAfterFirstFire).toBe(1)

    // Force a second reschedule + fire-window check WITHOUT advancing
    // beyond the next minute. The lookback in tick() can re-detect the
    // 09:05 instant; the per-task lastFiredInstantMs guard must skip it.
    daemon.rescheduleTimer()
    // Drain the reschedule (clamped to MIN_TIMER_DELAY_MS=50).
    await vi.advanceTimersByTimeAsync(60)
    await Promise.resolve()

    // Still exactly one fire — no double execution.
    expect(mockState.updateScheduledTaskCalls.length).toBe(callsAfterFirstFire)
    daemon.stop()
  })

  it('fires multiple tasks that share the same fire-instant in one tick (250ms slack window)', async () => {
    const daemon = new SchedulerDaemon()
    daemon.addTask(makeTask({ id: 't-a', cronExpression: '*/5 * * * *' }))
    daemon.addTask(makeTask({ id: 't-b', cronExpression: '*/5 * * * *' }))
    daemon.addTask(makeTask({ id: 't-c', cronExpression: '0 * * * *' }))

    await vi.advanceTimersByTimeAsync(500)
    await Promise.resolve()

    const firedIds = mockState.updateScheduledTaskCalls.map((c) => c.id)
    expect(firedIds).toContain('t-a')
    expect(firedIds).toContain('t-b')
    // t-c (top-of-hour) doesn't fire at 09:05 — verifies we honour cron
    // matching, not "fire everything in the window unconditionally".
    expect(firedIds).not.toContain('t-c')

    daemon.stop()
  })
})

// ---------------------------------------------------------------------------
// notifySchedulesChanged — IPC reschedule hook
// ---------------------------------------------------------------------------

describe('SchedulerDaemon.notifySchedulesChanged', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 4, 5, 9, 0, 0, 0))
  })

  it('reloads from the repo and rearms the timer when called', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const daemon = new SchedulerDaemon()

    // Initial state: no tasks. rescheduleTimer arms the 24h fallback.
    daemon.rescheduleTimer()
    const before = setTimeoutSpy.mock.calls.length

    // Simulate the IPC layer creating a new schedule + notifying us.
    mockState.tasks = [
      makeTask({ id: 'new', cronExpression: '*/5 * * * *' }),
    ]
    daemon.notifySchedulesChanged()

    // A new timer must have been armed for the freshly loaded task.
    expect(setTimeoutSpy.mock.calls.length).toBeGreaterThan(before)
    const newDelay = setTimeoutSpy.mock.calls.at(-1)![1] as number
    expect(newDelay).toBeLessThan(6 * 60_000) // soonest fire is within ~5 min
    daemon.stop()
  })
})

describe('SchedulerDaemon.runNow', () => {
  it('runs the tile the way the dashboard does, and writes down what really happened', async () => {
    const tile = { id: 'tile-1', name: 'Backup', type: 'script', config: { target: 'exit 1' } }
    vi.mocked(getAllTiles).mockReturnValue({ page: [tile] } as never)
    mockState.tasks = [makeTask({ tileId: 'tile-1' })]

    await new SchedulerDaemon().runNow('task-1')

    expect(executeTile).toHaveBeenCalledWith({ type: 'script', config: tile.config })
    expect(addHistoryEntry).toHaveBeenCalledTimes(1)
    expect(vi.mocked(addHistoryEntry).mock.calls[0][0]).toMatchObject({ tileId: 'tile-1', status: 'error', error: 'Process exited with code 1' })
  })
})
