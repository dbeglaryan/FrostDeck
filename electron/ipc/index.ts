// ---------------------------------------------------------------------------
// FrostDeck  -  Central IPC Router
// ---------------------------------------------------------------------------
//
// Registers all IPC handlers for database-backed CRUD operations.
// Repositories still call saveDatabase() for compatibility, but
// better-sqlite3 writes synchronously as part of each statement.
//

import { cpus, freemem, totalmem } from 'os'
import { defineTrustedHandler } from './_handler'
import { guardedFetch } from '../utils/guarded-fetch'

import * as pagesRepo from '../db/repositories/pages.repo'
import * as tilesRepo from '../db/repositories/tiles.repo'
import * as settingsRepo from '../db/repositories/settings.repo'
import * as workflowsRepo from '../db/repositories/workflows.repo'
import * as workflowVersionsRepo from '../db/repositories/workflow-versions.repo'
import * as historyRepo from '../db/repositories/history.repo'
import * as snippetsRepo from '../db/repositories/snippets.repo'
import * as variablesRepo from '../db/repositories/variables.repo'
import * as webhooksRepo from '../db/repositories/webhooks.repo'
import * as schedulesRepo from '../db/repositories/schedules.repo'
import * as workflowExecutionsRepo from '../db/repositories/workflow-executions.repo'
import * as analyticsRepo from '../db/repositories/analytics.repo'
import * as macrosRepo from '../db/repositories/macros.repo'
import { registerWorkflowIPC } from './workflow.ipc'
import { registerLauncherIPC } from './launcher.ipc'
import { registerBootstrapIPC } from './bootstrap.ipc'
import { registerSystemInfoIPC } from './system-info.ipc'
import { registerProviderPickerIPC } from './provider-pickers.ipc'
import { refreshClipboardSubscriptions } from '../services/clipboard-trigger-dispatcher'
import { notifySchedulesChanged } from '../services/scheduler-daemon'

/** Notify trigger dispatchers (clipboard, future others) that workflows changed. */
function notifyTriggerChange(): void {
  try { refreshClipboardSubscriptions() } catch { /* ignore */ }
}

/**
 * Notify the scheduler daemon that the set of scheduled tasks has changed.
 * Triggers an immediate DB reload + next-fire timer recompute so the
 * change takes effect without waiting for the next tick.
 */
function notifyScheduleChange(): void {
  try { notifySchedulesChanged() } catch { /* ignore */ }
}

import type {
  Page,
  ScheduledTask,
  Snippet,
  Tile,
  Variable,
  Webhook,
  WorkflowExecution,
} from '@shared/index'
import type { Workflow } from '@shared/workflow.types'

/**
 * Register every data-related IPC handler.
 * Call this once during app startup, AFTER `initDatabase()`.
 */
export function setupAllIPC(): void {
  // -------------------------------------------------------------------------
  // Bootstrap (single round-trip startup payload)
  // -------------------------------------------------------------------------

  registerBootstrapIPC()

  // -------------------------------------------------------------------------
  // Pages
  // -------------------------------------------------------------------------

  defineTrustedHandler('pages:get-all', () => {
    return pagesRepo.getAllPages()
  })

  defineTrustedHandler('pages:create', (_event, page: Page) => {
    pagesRepo.createPage(page)
  })

  defineTrustedHandler('pages:update', (_event, id: string, updates: Partial<Page>) => {
    pagesRepo.updatePage(id, updates)
  })

  defineTrustedHandler('pages:delete', (_event, id: string) => {
    pagesRepo.deletePage(id)
  })

  defineTrustedHandler('pages:reorder', (_event, orderedIds: string[]) => {
    pagesRepo.reorderPages(orderedIds)
  })

  // -------------------------------------------------------------------------
  // Tiles
  // -------------------------------------------------------------------------

  defineTrustedHandler('tiles:get-all', (_event, pageId?: string) => {
    if (pageId) {
      return tilesRepo.getTilesByPage(pageId)
    }
    return tilesRepo.getAllTiles()
  })

  defineTrustedHandler('tiles:create', (_event, tile: Tile) => {
    tilesRepo.createTile(tile)
  })

  defineTrustedHandler('tiles:update', (_event, id: string, updates: Partial<Tile>) => {
    tilesRepo.updateTile(id, updates)
  })

  defineTrustedHandler('tiles:delete', (_event, id: string) => {
    tilesRepo.deleteTile(id)
  })

  defineTrustedHandler('tiles:reorder', (_event, pageId: string, orderedIds: string[]) => {
    tilesRepo.reorderTiles(pageId, orderedIds)
  })

  // -------------------------------------------------------------------------
  // Settings
  // -------------------------------------------------------------------------

  defineTrustedHandler('settings:get', (_event, key: string) => {
    return settingsRepo.getSetting(key)
  })

  defineTrustedHandler('settings:set', (_event, key: string, value: unknown) => {
    settingsRepo.setSetting(key, value)
  })

  defineTrustedHandler('settings:get-all', () => {
    return settingsRepo.getAllSettings()
  })

  // -------------------------------------------------------------------------
  // Workflows
  // -------------------------------------------------------------------------

  defineTrustedHandler('workflows:get-all', () => {
    return workflowsRepo.getAllWorkflows()
  })

  defineTrustedHandler('workflows:get-by-id', (_event, id: string) => {
    return workflowsRepo.getWorkflowById(id)
  })

  defineTrustedHandler('workflows:create', (_event, workflow: Workflow) => {
    workflowsRepo.createWorkflow(workflow)
    notifyTriggerChange()
  })

  defineTrustedHandler('workflows:update', (_event, id: string, updates: Partial<Workflow>) => {
    workflowsRepo.updateWorkflow(id, updates)
    notifyTriggerChange()
  })

  defineTrustedHandler('workflows:delete', (_event, id: string) => {
    workflowsRepo.deleteWorkflow(id)
    notifyTriggerChange()
  })

  defineTrustedHandler('workflows:get-versions', (_event, workflowId: string, limit?: number) => {
    return workflowVersionsRepo.getVersionSummaries(workflowId, limit)
  })

  defineTrustedHandler('workflows:get-version', (_event, versionId: string) => {
    const v = workflowVersionsRepo.getVersion(versionId)
    if (!v) return null
    let nodes: unknown[] = []
    let edges: unknown[] = []
    let variables: unknown[] = []
    try { nodes = JSON.parse(v.nodes) } catch { /* ignore */ }
    try { edges = JSON.parse(v.edges) } catch { /* ignore */ }
    try { variables = JSON.parse(v.variables) } catch { /* ignore */ }
    return { id: v.id, workflowId: v.workflowId, versionNumber: v.versionNumber, savedAt: v.savedAt, description: v.description, nodes, edges, variables }
  })

  defineTrustedHandler('workflows:restore-version', (_event, workflowId: string, versionId: string) => {
    const restored = workflowVersionsRepo.restoreVersion(workflowId, versionId)
    if (!restored) return null
    return workflowsRepo.getWorkflowById(workflowId)
  })

  // -------------------------------------------------------------------------
  // History
  // -------------------------------------------------------------------------

  defineTrustedHandler('history:get-all', (_event, filters?: { limit?: number }) => {
    return historyRepo.getHistory(filters)
  })

  defineTrustedHandler('history:clear', () => {
    historyRepo.clearHistory()
  })

  // -------------------------------------------------------------------------
  // Snippets
  // -------------------------------------------------------------------------

  defineTrustedHandler('snippets:get-all', () => {
    return snippetsRepo.getAllSnippets()
  })

  defineTrustedHandler('snippets:create', (_event, snippet: Snippet) => {
    snippetsRepo.createSnippet(snippet)
  })

  defineTrustedHandler('snippets:update', (_event, id: string, updates: Partial<Snippet>) => {
    snippetsRepo.updateSnippet(id, updates)
  })

  defineTrustedHandler('snippets:delete', (_event, id: string) => {
    snippetsRepo.deleteSnippet(id)
  })

  // -------------------------------------------------------------------------
  // Variables
  // -------------------------------------------------------------------------

  defineTrustedHandler('variables:get-all', () => {
    return variablesRepo.getAllVariables()
  })

  defineTrustedHandler('variables:create', (_event, variable: Variable) => {
    variablesRepo.createVariable(variable)
  })

  defineTrustedHandler('variables:update', (_event, id: string, updates: Partial<Variable>) => {
    variablesRepo.updateVariable(id, updates)
  })

  defineTrustedHandler('variables:delete', (_event, id: string) => {
    variablesRepo.deleteVariable(id)
  })

  // -------------------------------------------------------------------------
  // Webhooks
  // -------------------------------------------------------------------------

  defineTrustedHandler('webhooks:get-all', () => {
    return webhooksRepo.getAllWebhooks()
  })

  defineTrustedHandler('webhooks:create', (_event, webhook: Webhook) => {
    webhooksRepo.createWebhook(webhook)
  })

  defineTrustedHandler('webhooks:update', (_event, id: string, updates: Partial<Webhook>) => {
    webhooksRepo.updateWebhook(id, updates)
  })

  defineTrustedHandler('webhooks:delete', (_event, id: string) => {
    webhooksRepo.deleteWebhook(id)
  })

  // Fire a saved webhook's test request FROM THE MAIN PROCESS. The credential
  // is resolved from the vault here (never shipped to the renderer), the auth
  // header is built here, and the request goes through the shared SSRF-guarded
  // fetch. Only the response status/body returns to the renderer.
  defineTrustedHandler('webhooks:test', async (_event, id: string) => {
    const wh = webhooksRepo.resolveWebhookForTest(id)
    if (!wh) {
      return { status: 0, statusText: 'Webhook not found', headers: {}, body: '', time: 0, size: 0 }
    }
    const headers = webhooksRepo.buildWebhookAuthHeaders(wh)
    const result = await guardedFetch({ url: wh.url, method: wh.method, headers, body: wh.body })
    webhooksRepo.updateWebhook(id, { lastTestedAt: new Date().toISOString(), lastStatus: result.status })
    return result
  })

  // -------------------------------------------------------------------------
  // Scheduled Tasks
  // -------------------------------------------------------------------------

  defineTrustedHandler('schedules:get-all', () => {
    return schedulesRepo.getAllScheduledTasks()
  })

  defineTrustedHandler('schedules:create', (_event, task: ScheduledTask) => {
    schedulesRepo.createScheduledTask(task)
    notifyScheduleChange()
  })

  defineTrustedHandler('schedules:update', (_event, id: string, updates: Partial<ScheduledTask>) => {
    schedulesRepo.updateScheduledTask(id, updates)
    notifyScheduleChange()
  })

  defineTrustedHandler('schedules:delete', (_event, id: string) => {
    schedulesRepo.deleteScheduledTask(id)
    notifyScheduleChange()
  })

  // -------------------------------------------------------------------------
  // Workflow Executions (history)
  // -------------------------------------------------------------------------

  defineTrustedHandler('workflow-executions:get-by-workflow', (_event, workflowId: string, limit?: number) => {
    return workflowExecutionsRepo.getExecutionsByWorkflow(workflowId, limit)
  })

  defineTrustedHandler('workflow-executions:add', (_event, execution: WorkflowExecution) => {
    workflowExecutionsRepo.addExecution(execution)
  })

  defineTrustedHandler('workflow-executions:get-all', (_event, limit?: number) => {
    return workflowExecutionsRepo.getAllExecutions(limit)
  })

  defineTrustedHandler('workflow-executions:clear', (_event, workflowId: string) => {
    workflowExecutionsRepo.clearExecutionsForWorkflow(workflowId)
  })

  // -------------------------------------------------------------------------
  // Workflow Execution (run, pause, resume, stop, step-over)
  // -------------------------------------------------------------------------

  registerWorkflowIPC()

  // -------------------------------------------------------------------------
  // Tile Execution (open URLs, launch programs, run scripts, etc.)
  // -------------------------------------------------------------------------

  registerLauncherIPC()

  // -------------------------------------------------------------------------
  // System Info (windows:list / processes:list / screen:sample-pixel)
  // Used by the workflow pickers.
  // -------------------------------------------------------------------------

  registerSystemInfoIPC()

  // -------------------------------------------------------------------------
  // Provider pickers (Slack / GitHub / Notion API-backed dropdowns)
  // -------------------------------------------------------------------------
  registerProviderPickerIPC()

  // -------------------------------------------------------------------------
  // System Info (for widget-system tile)
  // -------------------------------------------------------------------------

  defineTrustedHandler('system:get-info', () => {
    const cpuList = cpus()
    const totalMem = totalmem()
    const freeMem = freemem()
    const cpuUsage = cpuList.reduce((acc: number, cpu: { times: Record<string, number> }) => {
      const total = Object.values(cpu.times).reduce((a, b) => a + b, 0)
      return acc + (1 - cpu.times.idle / total)
    }, 0) / cpuList.length * 100
    return { cpuUsage: Math.round(cpuUsage), totalMem, freeMem, usedMem: totalMem - freeMem }
  })

  // -------------------------------------------------------------------------
  // Analytics
  // -------------------------------------------------------------------------

  defineTrustedHandler('analytics:get-summary', () => {
    return analyticsRepo.getSummary()
  })

  defineTrustedHandler('analytics:get-timeline', (_event, days?: number) => {
    return analyticsRepo.getTimeline(days)
  })

  defineTrustedHandler('analytics:get-top-tiles', (_event, limit?: number) => {
    return analyticsRepo.getTopTiles(limit)
  })

  defineTrustedHandler('analytics:get-top-workflows', (_event, limit?: number) => {
    return analyticsRepo.getTopWorkflows(limit)
  })

  defineTrustedHandler('analytics:get-recent-errors', (_event, limit?: number) => {
    return analyticsRepo.getRecentErrors(limit)
  })

  defineTrustedHandler('analytics:get-hourly-heatmap', () => {
    return analyticsRepo.getHourlyHeatmap()
  })

  // -------------------------------------------------------------------------
  // Macros
  // -------------------------------------------------------------------------

  defineTrustedHandler('macros:get-all', () => {
    return macrosRepo.getAllMacros()
  })

  defineTrustedHandler('macros:get-by-id', (_event, id: string) => {
    return macrosRepo.getMacroById(id)
  })

  defineTrustedHandler('macros:create', (_event, macro: macrosRepo.Macro) => {
    macrosRepo.createMacro(macro)
  })

  defineTrustedHandler('macros:update', (_event, id: string, updates: Partial<macrosRepo.Macro>) => {
    macrosRepo.updateMacro(id, updates)
  })

  defineTrustedHandler('macros:delete', (_event, id: string) => {
    macrosRepo.deleteMacro(id)
  })
}
