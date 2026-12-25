// ---------------------------------------------------------------------------
// FrostDeck CLI — workflow validation (pure, no Electron)
// ---------------------------------------------------------------------------
// Runs the SAME runtime validators the engine uses, so `frostdeck validate`
// tells an agent exactly what the app would accept before it runs anything.
// ---------------------------------------------------------------------------

import {
  validateWorkflowForExecution,
  validateWorkflowNodeConfigForExecution,
  workflowRuntimeConfigSchemas,
} from '../../src/types/workflow-runtime-schemas'
import { getNodeDefinition } from '../../src/constants/node-definitions'

export interface ValidationResult {
  ok: boolean
  errors: string[]
  warnings: string[]
  nodeCount: number
  edgeCount: number
}

const runtimeValidatedTypes = new Set(Object.keys(workflowRuntimeConfigSchemas))

/**
 * Validate a candidate workflow object. Never throws — collects every problem
 * so an agent can fix them in one pass.
 */
export function validateWorkflowDocument(input: unknown): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['Workflow must be a JSON object.'], warnings: [], nodeCount: 0, edgeCount: 0 }
  }

  const wf = input as Record<string, unknown>
  const nodes = Array.isArray(wf.nodes) ? (wf.nodes as Array<Record<string, unknown>>) : []
  const edges = Array.isArray(wf.edges) ? (wf.edges as Array<Record<string, unknown>>) : []

  if (typeof wf.name !== 'string' || !wf.name.trim()) errors.push('`name` is required and must be a non-empty string.')
  if (!Array.isArray(wf.nodes) || nodes.length === 0) errors.push('`nodes` must be a non-empty array.')
  if (!Array.isArray(wf.edges)) errors.push('`edges` must be an array (may be empty).')

  // Node-level checks: known type + per-node config schema.
  const nodeIds = new Set<string>()
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    const label = typeof n.id === 'string' ? `node "${n.id}"` : `node #${i}`
    if (typeof n.id !== 'string' || !n.id) errors.push(`${label}: missing string \`id\`.`)
    else if (nodeIds.has(n.id)) errors.push(`${label}: duplicate node id.`)
    else nodeIds.add(n.id)

    if (typeof n.type !== 'string' || !n.type) {
      errors.push(`${label}: missing string \`type\`.`)
      continue
    }
    if (!getNodeDefinition(n.type)) {
      warnings.push(`${label}: unknown node type "${n.type}" — it will fail at run time. See \`frostdeck nodes\`.`)
    }
    if (runtimeValidatedTypes.has(n.type)) {
      try {
        validateWorkflowNodeConfigForExecution(n.type, (n.config ?? {}) as Record<string, unknown>)
      } catch (err) {
        errors.push(`${label} (${n.type}): ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  // Edge endpoints must reference real nodes.
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]
    const label = typeof e.id === 'string' ? `edge "${e.id}"` : `edge #${i}`
    if (typeof e.source !== 'string' || !nodeIds.has(e.source)) errors.push(`${label}: \`source\` does not match any node id.`)
    if (typeof e.target !== 'string' || !nodeIds.has(e.target)) errors.push(`${label}: \`target\` does not match any node id.`)
  }

  // Whole-document runtime validation (envelope shape, categories, etc.).
  try {
    validateWorkflowForExecution(normalizeForValidation(wf, nodes))
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err))
  }

  return { ok: errors.length === 0, errors, warnings, nodeCount: nodes.length, edgeCount: edges.length }
}

/**
 * Fill the envelope fields validateWorkflowForExecution requires but that an
 * agent shouldn't have to author (category, timestamps, viewport, …), without
 * mutating the caller's object.
 */
export function normalizeForValidation(wf: Record<string, unknown>, nodes: Array<Record<string, unknown>>): Record<string, unknown> {
  const normNodes = nodes.map((n) => {
    const def = typeof n.type === 'string' ? getNodeDefinition(n.type) : undefined
    return {
      id: n.id,
      type: n.type,
      category: n.category ?? def?.category ?? 'system',
      label: n.label ?? def?.label ?? String(n.type ?? 'node'),
      description: n.description ?? '',
      config: { ...(def?.defaultConfig ?? {}), ...((n.config as object) ?? {}) },
      position: n.position ?? { x: 0, y: 0 },
      collapsed: false,
      disabled: false,
      breakpoint: false,
    }
  })
  // Default edge handles to the app's canvas defaults so an agent only needs
  // to set sourceHandle for BRANCHING edges (if-else/loop/etc.); plain edges
  // can omit both.
  const rawEdges = Array.isArray(wf.edges) ? (wf.edges as Array<Record<string, unknown>>) : []
  const normEdges = rawEdges.map((e) => ({
    ...e,
    sourceHandle: e.sourceHandle ?? 'out',
    targetHandle: e.targetHandle ?? 'in',
  }))
  return {
    id: wf.id ?? 'wf-validate',
    name: wf.name ?? 'Untitled',
    description: wf.description ?? '',
    icon: wf.icon ?? { type: 'lucide', value: 'Workflow' },
    tags: wf.tags ?? [],
    nodes: normNodes,
    edges: normEdges,
    variables: wf.variables ?? [],
    viewport: wf.viewport ?? { x: 0, y: 0, zoom: 1 },
    defaultView: wf.defaultView ?? 'canvas',
    errorHandling: wf.errorHandling ?? 'stop',
    maxRetries: wf.maxRetries ?? 0,
    createdAt: wf.createdAt ?? '2026-01-01T00:00:00.000Z',
    updatedAt: wf.updatedAt ?? '2026-01-01T00:00:00.000Z',
    runCount: wf.runCount ?? 0,
  }
}
