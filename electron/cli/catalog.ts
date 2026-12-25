// ---------------------------------------------------------------------------
// FrostDeck CLI — node catalog & workflow schema (pure, no Electron)
// ---------------------------------------------------------------------------
// Powers the agent-facing discovery surface: `frostdeck nodes`,
// `frostdeck nodes <type>`, and `frostdeck schema`. Everything here is derived
// from the SAME registry the app uses (src/constants/node-definitions), so the
// CLI can never drift from the real node set. Deliberately imports nothing from
// Electron or the database so it stays fast and unit-testable.
// ---------------------------------------------------------------------------

import { nodeDefinitions, getNodeDefinition } from '../../src/constants/node-definitions'
import { getNodeMeta } from '../../src/constants/node-metadata'
import type { FieldMeta } from '../../src/constants/node-definitions'

export interface CatalogNode {
  type: string
  label: string
  category: string
  description: string
  isTrigger: boolean
  isGroup: boolean
  inputs: string[]
  outputs: string[]
}

export interface CatalogNodeDetail extends CatalogNode {
  /** Config keys with their default values — the shape an agent fills in. */
  defaultConfig: Record<string, unknown>
  /** Fields this node emits, referenceable downstream as {{nodeId.key}}. */
  outputs_schema: Array<{ key: string; type: string; description?: string }>
  /** A complete, valid example config to copy and adapt (when enriched). */
  example?: Record<string, unknown>
  /** Per-field metadata: label, help, type, required, options (when enriched). */
  fields?: FieldMeta[]
  /** One-line agent-facing guidance, e.g. handle/loop conventions (when enriched). */
  hint?: string
}

/** One-line summary of every node type, grouped-friendly. */
export function nodeCatalog(): CatalogNode[] {
  return nodeDefinitions.map((d) => ({
    type: d.type,
    label: d.label,
    category: d.category,
    description: d.description,
    isTrigger: d.isTrigger,
    isGroup: d.isGroup,
    inputs: (d.inputs ?? []).map((h) => h.id),
    outputs: (d.outputs ?? []).map((h) => h.id),
  }))
}

/** Distinct categories, in first-seen order. */
export function nodeCategories(): string[] {
  const seen: string[] = []
  for (const d of nodeDefinitions) if (!seen.includes(d.category)) seen.push(d.category)
  return seen
}

/** Full detail for one node type, or null if unknown. */
export function describeNode(type: string): CatalogNodeDetail | null {
  const d = getNodeDefinition(type)
  if (!d) return null
  const meta = getNodeMeta(type)
  return {
    type: d.type,
    label: d.label,
    category: d.category,
    description: d.description,
    isTrigger: d.isTrigger,
    isGroup: d.isGroup,
    inputs: (d.inputs ?? []).map((h) => h.id),
    outputs: (d.outputs ?? []).map((h) => h.id),
    defaultConfig: (d.defaultConfig ?? {}) as Record<string, unknown>,
    outputs_schema: (d.outputSchema ?? []).map((o) => ({
      key: o.key,
      type: o.type,
      description: o.description,
    })),
    ...(meta?.example !== undefined ? { example: meta.example } : {}),
    ...(meta?.fields ? { fields: meta.fields } : {}),
    ...(meta?.hint ? { hint: meta.hint } : {}),
  }
}

/** How many node types currently have enriched metadata (examples + fields). */
export function enrichedNodeCount(): number {
  return nodeDefinitions.filter((d) => getNodeMeta(d.type)).length
}

/**
 * JSON Schema (draft-07) for a FrostDeck workflow document — the exact shape an
 * agent should emit for `frostdeck create` / `frostdeck validate`. Kept in step
 * with the runtime validator (validateWorkflowForExecution).
 */
export function workflowJsonSchema(): Record<string, unknown> {
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'FrostDeckWorkflow',
    type: 'object',
    required: ['name', 'nodes', 'edges'],
    additionalProperties: true,
    properties: {
      id: { type: 'string', description: 'Optional; generated if omitted.' },
      name: { type: 'string', description: 'Human name, 3-6 words.' },
      description: { type: 'string' },
      nodes: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['id', 'type', 'config', 'position'],
          properties: {
            id: { type: 'string', description: 'Unique within the workflow.' },
            type: { type: 'string', description: 'A valid node type (see `frostdeck nodes`).' },
            label: { type: 'string' },
            config: { type: 'object', description: 'Per-node config; see `frostdeck nodes <type>`.' },
            position: {
              type: 'object',
              required: ['x', 'y'],
              properties: { x: { type: 'number' }, y: { type: 'number' } },
            },
          },
        },
      },
      edges: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'source', 'target'],
          properties: {
            id: { type: 'string' },
            source: { type: 'string', description: 'Source node id.' },
            target: { type: 'string', description: 'Target node id.' },
            sourceHandle: {
              type: 'string',
              description:
                "Output handle for branching nodes. if-else: 'true'/'false'; loop: 'body'/'done'; " +
                "try-catch: 'success'/'catch'; switch-case: 'case-1'/'case-2'/'default'; " +
                "parallel: 'path-1'/'path-2'/'path-3'. Omit or 'out' for a plain edge.",
            },
            targetHandle: { type: 'string', description: "Usually 'in'." },
          },
        },
      },
      variables: { type: 'array', description: 'Optional workflow variables.' },
    },
    'x-frostdeck': {
      firstNodeMustBeTrigger: true,
      loopPattern: "loop --sourceHandle 'body'--> body… --> loop-end --> loop (back-edge); loop --'done'--> after",
      secrets: 'Reference stored secrets as {{secrets.KEY}} — resolved in the main process at run time.',
    },
  }
}
