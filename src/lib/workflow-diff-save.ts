// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Autosave Diff
// ---------------------------------------------------------------------------
//
// `debouncedSave()` in `workflowStore.ts` historically wrote every saveable
// field of the active workflow to disk on every fire — even if only one of
// them changed. For a large workflow (500+ nodes) that meant re-stringifying
// hundreds of kB of JSON every keystroke that landed past the debounce.
//
// This module tracks the last-saved snapshot per workflow ID and returns
// ONLY the fields that have changed since the previous save. Field equality
// is reference-based: Immer (the workflow store's middleware) creates a new
// top-level array / object reference whenever any element changes, so an
// `===` check is both fast and correct.
//
// Returns `null` when nothing has changed (skip the IPC entirely).
// ---------------------------------------------------------------------------

import type { Workflow } from '@/types/workflow.types'

type SaveableFields = Pick<
  Workflow,
  'name' | 'description' | 'nodes' | 'edges' | 'variables' | 'viewport'
>

const SAVEABLE_KEYS: readonly (keyof SaveableFields)[] = [
  'name',
  'description',
  'nodes',
  'edges',
  'variables',
  'viewport',
] as const

const lastSaved = new Map<string, SaveableFields>()

/** Record the current state of a workflow as the new "last saved" baseline. */
export function markWorkflowSaved(workflow: Workflow): void {
  lastSaved.set(workflow.id, snapshot(workflow))
}

/**
 * Compute the diff between the workflow's current state and the last saved
 * snapshot. Returns `null` if no fields have changed (caller should skip
 * the save entirely). Otherwise returns a partial that contains only the
 * changed fields.
 *
 * Side effect: on a non-null return, advances the "last saved" baseline to
 * the current state. Caller is responsible for actually persisting; if the
 * persist fails, call `forgetWorkflow(id)` so the next save retries.
 */
export function diffWorkflowFields(workflow: Workflow): Partial<SaveableFields> | null {
  const prev = lastSaved.get(workflow.id)
  const diff: Partial<SaveableFields> = {}

  for (const key of SAVEABLE_KEYS) {
    if (!prev || prev[key] !== workflow[key]) {
      // Reassigning to `unknown` is safe because key is a literal subset
      // of SaveableFields keys.
      ;(diff as Record<string, unknown>)[key] = workflow[key]
    }
  }

  if (Object.keys(diff).length === 0) return null

  lastSaved.set(workflow.id, snapshot(workflow))
  return diff
}

/**
 * Drop the cached "last saved" state for a workflow. Use this when:
 *   - A persist call fails (so the next attempt re-sends everything).
 *   - The workflow is deleted.
 */
export function forgetWorkflow(workflowId: string): void {
  lastSaved.delete(workflowId)
}

/** Drop all cached state. Used by tests; not used at runtime. */
export function _clearAllForTests(): void {
  lastSaved.clear()
}

function snapshot(workflow: Workflow): SaveableFields {
  return {
    name: workflow.name,
    description: workflow.description,
    nodes: workflow.nodes,
    edges: workflow.edges,
    variables: workflow.variables,
    viewport: workflow.viewport,
  }
}
