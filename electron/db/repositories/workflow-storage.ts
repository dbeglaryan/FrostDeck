// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Storage Mapping
// ---------------------------------------------------------------------------

import type { IconConfig } from '../../../src/types'
import type { Workflow } from '../../../src/types/workflow.types'
import { validateWorkflowForExecution } from '../../../src/types/workflow-runtime-schemas'
import { safeJsonParse } from '../../utils/safe-json'

export interface WorkflowRow {
  id: string
  name: string
  description: string
  icon: string
  tags: string
  nodes: string
  edges: string
  variables: string
  viewport: string
  default_view: string
  error_handling: string
  max_retries: number
  timeout_ms: number | null
  created_at: string
  updated_at: string
  last_run_at: string | null
  last_run_status: string | null
  run_count: number
}

const DEFAULT_ICON: IconConfig = { type: 'lucide', value: 'Workflow' }
const DEFAULT_VIEWPORT = { x: 0, y: 0, zoom: 1 }

function parseRequiredJsonField(json: string, fieldName: string): unknown {
  try {
    return JSON.parse(json)
  } catch {
    throw new Error(`${fieldName} must be valid JSON`)
  }
}

function normalizeIcon(icon: unknown): IconConfig {
  if (
    typeof icon === 'object' &&
    icon !== null &&
    'type' in icon &&
    'value' in icon &&
    ['lucide', 'emoji', 'image', 'url'].includes(String((icon as { type: unknown }).type)) &&
    typeof (icon as { value: unknown }).value === 'string'
  ) {
    return icon as IconConfig
  }

  return DEFAULT_ICON
}

export function parseWorkflowRow(row: WorkflowRow): Workflow {
  const workflow = {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: normalizeIcon(safeJsonParse<unknown>(row.icon, DEFAULT_ICON)),
    tags: safeJsonParse<unknown>(row.tags, []),
    nodes: parseRequiredJsonField(row.nodes, 'nodes'),
    edges: safeJsonParse<unknown>(row.edges, []),
    variables: safeJsonParse<unknown>(row.variables, []),
    viewport: safeJsonParse<unknown>(row.viewport, DEFAULT_VIEWPORT),
    defaultView: row.default_view,
    errorHandling: row.error_handling,
    maxRetries: row.max_retries,
    timeoutMs: row.timeout_ms ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastRunAt: row.last_run_at ?? undefined,
    lastRunStatus: row.last_run_status ?? undefined,
    runCount: row.run_count,
  }

  return validateWorkflowForExecution(workflow)
}

export function normalizeWorkflowForStorage(workflow: Workflow, now = new Date().toISOString()): Workflow {
  return validateWorkflowForExecution({
    ...workflow,
    name: workflow.name || 'Untitled Workflow',
    description: workflow.description || '',
    icon: normalizeIcon(workflow.icon),
    tags: workflow.tags || [],
    nodes: workflow.nodes || [],
    edges: workflow.edges || [],
    variables: workflow.variables || [],
    viewport: workflow.viewport || DEFAULT_VIEWPORT,
    defaultView: workflow.defaultView || 'canvas',
    errorHandling: workflow.errorHandling || 'stop',
    maxRetries: workflow.maxRetries ?? 0,
    createdAt: workflow.createdAt || now,
    updatedAt: workflow.updatedAt || now,
    runCount: workflow.runCount ?? 0,
  })
}
