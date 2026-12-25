// ---------------------------------------------------------------------------
// FrostDeck  -  Clipboard-change Trigger Dispatcher
// ---------------------------------------------------------------------------
// Wires the clipboard watcher to any workflow whose first (trigger) node is
// `clipboard-change`. When the clipboard changes, each subscribed workflow
// evaluates its filter (minLength / contains / matchType), and matching
// workflows get executed with the clipboard text injected as workflow
// variables (`clipboard_text`, `clipboard_length`, `clipboard_timestamp`).
//
// Call `initClipboardTriggerDispatcher(win)` once at app startup after
// workflows are loadable, and `refreshClipboardSubscriptions()` whenever a
// workflow is created/updated/deleted.
// ---------------------------------------------------------------------------

import type { BrowserWindow } from 'electron'
import * as workflowsRepo from '../db/repositories/workflows.repo'
import { startClipboardWatcher, stopClipboardWatcher } from './clipboard-watcher'
import { WorkflowRunner } from './workflow-runner'
import type { Workflow } from '@shared/workflow.types'

type ClipboardMimeFilter = 'text' | 'image' | 'html' | 'rtf' | 'any'

interface Subscription {
  workflowId: string
  minLength: number
  contains: string
  matchType: 'any' | 'contains' | 'regex'
  mimeType: ClipboardMimeFilter
}

let subscriptions: Subscription[] = []
let unsubscribe: (() => void) | null = null
let mainWindow: BrowserWindow | null = null
let lastClipboardValue = ''

/** Read the current clipboard MIME type from electron.clipboard.availableFormats.
 *  Returns a coarse bucket: 'image' | 'html' | 'rtf' | 'text'. */
function detectClipboardMimeType(): 'text' | 'image' | 'html' | 'rtf' {
  try {
    // Lazy-require so this file stays importable in unit tests that stub
    // electron.

    const { clipboard } = require('electron') as typeof import('electron')
    const formats = (clipboard.availableFormats?.() ?? []) as string[]
    const first = formats[0] ?? ''
    if (first.startsWith('image/')) return 'image'
    if (first.includes('html')) return 'html'
    if (first.includes('rtf')) return 'rtf'
    return 'text'
  } catch {
    return 'text'
  }
}

function loadSubscriptions(): Subscription[] {
  const workflows = workflowsRepo.getAllWorkflows()
  const subs: Subscription[] = []
  for (const wf of workflows) {
    // The trigger node is typically the one with no incoming edges.
    const triggerNode = findTriggerNode(wf)
    if (!triggerNode || triggerNode.type !== 'clipboard-change') continue
    const cfg = (triggerNode.config ?? {}) as Record<string, unknown>
    subs.push({
      workflowId: wf.id,
      minLength: Math.max(0, Number(cfg.minLength ?? 0)),
      contains: String(cfg.contains ?? ''),
      matchType: (['any', 'contains', 'regex'] as const).includes(cfg.matchType as never)
        ? (cfg.matchType as Subscription['matchType'])
        : 'any',
      mimeType: (['text', 'image', 'html', 'rtf', 'any'] as const).includes(cfg.mimeType as never)
        ? (cfg.mimeType as ClipboardMimeFilter)
        : 'any',
    })
  }
  return subs
}

function findTriggerNode(wf: Workflow): { type: string; config?: Record<string, unknown> } | null {
  const inDegree = new Map<string, number>()
  for (const n of wf.nodes) inDegree.set(n.id, 0)
  for (const e of wf.edges) inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1)
  for (const n of wf.nodes) {
    if ((inDegree.get(n.id) ?? 0) === 0) return { type: n.type, config: n.config }
  }
  return null
}

function matches(sub: Subscription, text: string, mime: 'text' | 'image' | 'html' | 'rtf'): boolean {
  if (sub.mimeType !== 'any' && sub.mimeType !== mime) return false
  if (text.length < sub.minLength) return false
  if (sub.matchType === 'any') return true
  if (sub.matchType === 'contains') {
    return sub.contains.length === 0 || text.includes(sub.contains)
  }
  if (sub.matchType === 'regex') {
    if (!sub.contains) return true
    try { return new RegExp(sub.contains).test(text) } catch { return false }
  }
  return false
}

function handleChange(text: string): void {
  // Capture previous value BEFORE overwriting so we can include it in the
  // trigger output (and compute lengthDelta).
  const previousValue = lastClipboardValue
  const lengthDelta = text.length - previousValue.length
  const mimeType = detectClipboardMimeType()
  lastClipboardValue = text

  if (subscriptions.length === 0 || !mainWindow) return
  for (const sub of subscriptions) {
    if (!matches(sub, text, mimeType)) continue
    const wf = workflowsRepo.getWorkflowById(sub.workflowId)
    if (!wf) continue
    const runner = new WorkflowRunner(mainWindow)
    // Inject clipboard context as workflow variables so downstream nodes
    // can reference {{clipboard_text}} / {{clipboard_length}} / {{clipboard_timestamp}}
    // as well as {{mimeType}}, {{previousValue}}, {{lengthDelta}}.
    const enriched: Workflow = {
      ...wf,
      variables: [
        ...(wf.variables ?? []),
        { name: 'clipboard_text', type: 'string', defaultValue: text },
        { name: 'clipboard_length', type: 'number', defaultValue: text.length },
        { name: 'clipboard_timestamp', type: 'number', defaultValue: Date.now() },
        { name: 'mimeType', type: 'string', defaultValue: mimeType },
        { name: 'previousValue', type: 'string', defaultValue: previousValue },
        { name: 'lengthDelta', type: 'number', defaultValue: lengthDelta },
      ],
    }
    void runner.execute(enriched).catch((err) => {
      console.error(`[ClipboardTrigger] Workflow ${wf.name} failed:`, err)
    })
  }
}

export function refreshClipboardSubscriptions(): void {
  subscriptions = loadSubscriptions()
  if (subscriptions.length === 0) {
    if (unsubscribe) { unsubscribe(); unsubscribe = null }
    stopClipboardWatcher()
  } else if (!unsubscribe) {
    unsubscribe = startClipboardWatcher(handleChange)
  }
}

export function initClipboardTriggerDispatcher(win: BrowserWindow): void {
  mainWindow = win
  refreshClipboardSubscriptions()
}

export function shutdownClipboardTriggerDispatcher(): void {
  if (unsubscribe) { unsubscribe(); unsubscribe = null }
  stopClipboardWatcher()
  subscriptions = []
  mainWindow = null
  lastClipboardValue = ''
}
