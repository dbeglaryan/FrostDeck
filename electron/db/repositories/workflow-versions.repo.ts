// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Versions Repository
// ---------------------------------------------------------------------------

import { nanoid } from 'nanoid'
import { getDatabase, saveDatabase } from '../database'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WorkflowVersion {
  id: string
  workflowId: string
  versionNumber: number
  nodes: string
  edges: string
  variables: string
  savedAt: string
  description: string
}

export interface WorkflowVersionSummary {
  id: string
  workflowId: string
  versionNumber: number
  savedAt: string
  description: string
  nodeCount: number
  edgeCount: number
  variableCount: number
}

interface WorkflowVersionRow {
  id: string
  workflow_id: string
  version_number: number
  nodes: string
  edges: string
  variables: string
  saved_at: string
  description: string
}

function rowToVersion(row: WorkflowVersionRow): WorkflowVersion {
  return {
    id: row.id,
    workflowId: row.workflow_id,
    versionNumber: row.version_number,
    nodes: row.nodes,
    edges: row.edges,
    variables: row.variables,
    savedAt: row.saved_at,
    description: row.description || '',
  }
}

function parseCollectionLength(raw: string): number {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.length : 0
  } catch {
    return 0
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function saveVersion(
  workflowId: string,
  nodes: string,
  edges: string,
  variables: string,
  description: string = '',
): WorkflowVersion {
  const db = getDatabase()

  // Get current max version number for this workflow
  let maxVersion = 0
  try {
    const row = db.prepare(
      'SELECT MAX(version_number) as max_ver FROM workflow_versions WHERE workflow_id = ?',
    ).get(workflowId) as any
    if (row) {
      maxVersion = Number(row.max_ver) || 0
    }
  } catch {
    // Table might not exist yet
  }

  const version: WorkflowVersion = {
    id: nanoid(10),
    workflowId,
    versionNumber: maxVersion + 1,
    nodes,
    edges,
    variables,
    savedAt: new Date().toISOString(),
    description,
  }

  db.prepare(
    `INSERT INTO workflow_versions
       (id, workflow_id, version_number, nodes, edges, variables, saved_at, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    version.id,
    version.workflowId,
    version.versionNumber,
    version.nodes,
    version.edges,
    version.variables,
    version.savedAt,
    version.description,
  )
  saveDatabase()
  return version
}

export function getVersions(workflowId: string, limit: number = 20): WorkflowVersion[] {
  const db = getDatabase()

  try {
    const rows = db.prepare(
      'SELECT * FROM workflow_versions WHERE workflow_id = ? ORDER BY version_number DESC LIMIT ?',
    ).all(workflowId, limit) as WorkflowVersionRow[]
    return rows.map(rowToVersion)
  } catch {
    // Table might not exist
    return []
  }
}

export function getVersionSummaries(workflowId: string, limit: number = 20): WorkflowVersionSummary[] {
  return getVersions(workflowId, limit).map((version) => ({
    id: version.id,
    workflowId: version.workflowId,
    versionNumber: version.versionNumber,
    savedAt: version.savedAt,
    description: version.description,
    nodeCount: parseCollectionLength(version.nodes),
    edgeCount: parseCollectionLength(version.edges),
    variableCount: parseCollectionLength(version.variables),
  }))
}

export function getVersion(versionId: string): WorkflowVersion | null {
  const db = getDatabase()

  try {
    const row = db.prepare('SELECT * FROM workflow_versions WHERE id = ?').get(versionId) as WorkflowVersionRow | undefined
    return row ? rowToVersion(row) : null
  } catch {
    return null
  }
}

export function restoreVersion(workflowId: string, versionId: string): boolean {
  const db = getDatabase()

  const version = getVersion(versionId)
  if (!version || version.workflowId !== workflowId) return false

  const current = db.prepare(
    'SELECT nodes, edges, variables FROM workflows WHERE id = ?'
  ).get(workflowId) as { nodes: string; edges: string; variables: string } | undefined
  if (!current) return false

  const structureChanged =
    current.nodes !== version.nodes ||
    current.edges !== version.edges ||
    current.variables !== version.variables

  if (!structureChanged) {
    return true
  }

  if (structureChanged) {
    saveVersion(
      workflowId,
      current.nodes,
      current.edges,
      current.variables,
      `Snapshot before restoring v${version.versionNumber}`,
    )
  }

  const now = new Date().toISOString()

  db.prepare(
    'UPDATE workflows SET nodes = ?, edges = ?, variables = ?, updated_at = ? WHERE id = ?'
  ).run(version.nodes, version.edges, version.variables, now, workflowId)
  saveVersion(
    workflowId,
    version.nodes,
    version.edges,
    version.variables,
    `Restored from v${version.versionNumber}`,
  )
  saveDatabase()
  return true
}
