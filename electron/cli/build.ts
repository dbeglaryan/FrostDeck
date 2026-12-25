// ---------------------------------------------------------------------------
// FrostDeck CLI/MCP — build a persistable Workflow from an agent's document
// ---------------------------------------------------------------------------

import { randomBytes } from 'crypto'
import { normalizeForValidation } from './validate'
import type { Workflow } from '@shared/workflow.types'

/**
 * Turn a validated workflow document (name + nodes + edges) into a complete
 * Workflow object the repository/engine accepts — filling id, timestamps,
 * category, viewport, and edge handle defaults. Shared by `create`/`run` in the
 * CLI and the MCP tools so they can never diverge.
 */
export function buildWorkflow(doc: Record<string, unknown>, opts: { id?: string } = {}): Workflow {
  const now = new Date().toISOString()
  const id = opts.id || (typeof doc.id === 'string' && doc.id) || `wf_${randomBytes(5).toString('hex')}`
  const nodes = (doc.nodes as Array<Record<string, unknown>>) ?? []
  return { ...normalizeForValidation(doc, nodes), id, createdAt: now, updatedAt: now } as unknown as Workflow
}
