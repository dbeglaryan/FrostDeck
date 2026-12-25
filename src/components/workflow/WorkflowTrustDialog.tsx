// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Trust / Import Safety Dialog
// ---------------------------------------------------------------------------
// Standalone dialog shown before running an imported / untrusted workflow.
// Does NOT modify any existing files.
// ---------------------------------------------------------------------------

import { useMemo, useCallback } from 'react'
import {
  Shield,
  ShieldAlert,
  Terminal,
  Globe,
  HardDrive,
  Monitor,
  Eye,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import {
  Button,
  Badge,
  ScrollArea,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui'
import type { Workflow, WorkflowNode } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Threat categories & classification
// ---------------------------------------------------------------------------

export type ThreatLevel = 'critical' | 'moderate' | 'low'

export interface ThreatGroup {
  level: ThreatLevel
  label: string
  icon: typeof Terminal
  nodes: { node: WorkflowNode; detail: string }[]
}

/** Node types that execute arbitrary code */
const SCRIPT_TYPES: ReadonlySet<string> = new Set([
  'run-script',
  'run-cli',
  'docker-exec',
  'ssh-exec',
  'run-npm',
  'run-docker-compose',
])

/** Node types that access the filesystem */
const FILE_TYPES: ReadonlySet<string> = new Set([
  'write-file',
  'delete-file',
  'move-file',
  'read-file',
  'copy-file',
  'trash-file',
  'rename-file',
  'zip-files',
  'upload-file',
  'download-file',
])

/** Node types that perform network operations */
const NETWORK_TYPES: ReadonlySet<string> = new Set([
  'http-request',
  'webhook-send',
  'email',
  'api-request',
  'slack-message',
  'send-email',
])

/** Node types that interact with the OS / system */
const SYSTEM_TYPES: ReadonlySet<string> = new Set([
  'open-program',
  'open-with',
  'kill-process',
  'kill-port',
  'start-service',
  'run-macro',
  'power-control',
  'run-program',
  'system-command',
])

// ---------------------------------------------------------------------------
// Threat scanning utility
// ---------------------------------------------------------------------------

/**
 * Scan a list of workflow nodes and return classified threat groups.
 * Groups with zero matching nodes are omitted.
 */
export function scanWorkflowThreats(nodes: WorkflowNode[]): ThreatGroup[] {
  const groups: ThreatGroup[] = []

  // --- Script Execution (critical) ---
  const scriptNodes = nodes.filter((n) => SCRIPT_TYPES.has(n.type))
  if (scriptNodes.length > 0) {
    groups.push({
      level: 'critical',
      label: 'Script execution',
      icon: Terminal,
      nodes: scriptNodes.map((n) => ({
        node: n,
        detail: describeNode(n),
      })),
    })
  }

  // --- System Operations (critical) ---
  const systemNodes = nodes.filter((n) => SYSTEM_TYPES.has(n.type))
  if (systemNodes.length > 0) {
    groups.push({
      level: 'critical',
      label: 'System operations',
      icon: Monitor,
      nodes: systemNodes.map((n) => ({
        node: n,
        detail: describeNode(n),
      })),
    })
  }

  // --- Network Access (moderate) ---
  const networkNodes = nodes.filter((n) => NETWORK_TYPES.has(n.type))
  if (networkNodes.length > 0) {
    groups.push({
      level: 'moderate',
      label: 'Network access',
      icon: Globe,
      nodes: networkNodes.map((n) => ({
        node: n,
        detail: describeNode(n),
      })),
    })
  }

  // --- File Operations (low) ---
  const fileNodes = nodes.filter((n) => FILE_TYPES.has(n.type))
  if (fileNodes.length > 0) {
    groups.push({
      level: 'low',
      label: 'File operations',
      icon: HardDrive,
      nodes: fileNodes.map((n) => ({
        node: n,
        detail: describeNode(n),
      })),
    })
  }

  return groups
}

/** Build a human-readable description from a node's config. */
function describeNode(node: WorkflowNode): string {
  const cfg = node.config ?? {}
  // Pick the first meaningful config value for display
  const candidates = [
    cfg.script,
    cfg.command,
    cfg.url,
    cfg.path,
    cfg.filePath,
    cfg.program,
    cfg.target,
  ] as Array<unknown>

  for (const val of candidates) {
    if (typeof val === 'string' && val.trim().length > 0) {
      // Truncate long values
      const display = val.length > 60 ? val.slice(0, 57) + '...' : val
      return `${node.label}: ${display}`
    }
  }
  return node.label
}

// ---------------------------------------------------------------------------
// Trust tracking (localStorage)
// ---------------------------------------------------------------------------

const TRUST_STORAGE_KEY = 'frostdeck:trusted-workflows'

function getTrustedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(TRUST_STORAGE_KEY)
    if (!raw) return new Set()
    const arr = JSON.parse(raw)
    if (Array.isArray(arr)) return new Set(arr as string[])
    return new Set()
  } catch {
    return new Set()
  }
}

function setTrustedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(
      TRUST_STORAGE_KEY,
      JSON.stringify(Array.from(ids)),
    )
  } catch {
    // storage full or unavailable -- silently ignore
  }
}

/** Check whether a workflow is already trusted by the user. */
export function isWorkflowTrusted(workflowId: string): boolean {
  return getTrustedIds().has(workflowId)
}

/** Mark a workflow as trusted. */
export function trustWorkflow(workflowId: string): void {
  const ids = getTrustedIds()
  ids.add(workflowId)
  setTrustedIds(ids)
}

/** Revoke trust for a workflow. */
export function revokeWorkflowTrust(workflowId: string): void {
  const ids = getTrustedIds()
  ids.delete(workflowId)
  setTrustedIds(ids)
}

// ---------------------------------------------------------------------------
// Threat-level styling helpers
// ---------------------------------------------------------------------------

const levelColor: Record<ThreatLevel, string> = {
  critical: 'text-danger',
  moderate: 'text-warn',
  low: 'text-text-2',
}

const levelBadge: Record<ThreatLevel, 'error' | 'warning' | 'default'> = {
  critical: 'error',
  moderate: 'warning',
  low: 'default',
}

// ---------------------------------------------------------------------------
// ThreatGroupSection (collapsible)
// ---------------------------------------------------------------------------

function ThreatGroupSection({ group }: { group: ThreatGroup }) {
  const [expanded, setExpanded] = useState(true)
  const Icon = group.icon
  const Chevron = expanded ? ChevronDown : ChevronRight

  return (
    <div
      className={cn(
        'rounded-control overflow-hidden',
        'border border-edge',
      )}
    >
      {/* Group header */}
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className={cn(
          'flex items-center gap-2 w-full px-3 py-2',
          'text-left select-none',
          'hover:bg-hover',
        )}
      >
        <Icon className={cn('w-4 h-4 shrink-0', levelColor[group.level])} />
        <span
          className={cn(
            'text-small font-semibold',
            levelColor[group.level],
          )}
        >
          {group.label}
        </span>
        <Badge
          variant={levelBadge[group.level]}
          className="ml-1 text-small h-4"
        >
          {group.nodes.length} node{group.nodes.length !== 1 ? 's' : ''}
        </Badge>
        <Chevron className="w-3.5 h-3.5 ml-auto text-text-3" />
      </button>

      {/* Node list */}
      {expanded && (
        <ul className="py-1">
          {group.nodes.map(({ node, detail }) => (
            <li
              key={node.id}
              className={cn(
                'flex items-center gap-2 px-4 py-1.5',
                'text-small text-text-2',
              )}
            >
              <span className="text-text-3">
                {'\u2022'}
              </span>
              <span className="truncate">{detail}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// WorkflowTrustDialog
// ---------------------------------------------------------------------------

export interface WorkflowTrustDialogProps {
  /** The workflow to review */
  workflow: Workflow
  /** Called when the user trusts the workflow -- caller should proceed with execution */
  onTrust: () => void
  /** Called when the user cancels */
  onCancel: () => void
  /** Called when the user wants to review nodes in the editor */
  onReviewNodes?: () => void
  /** Controls dialog visibility */
  open?: boolean
}

export default function WorkflowTrustDialog({
  workflow,
  onTrust,
  onCancel,
  onReviewNodes,
  open = true,
}: WorkflowTrustDialogProps) {
  const threats = useMemo(
    () => scanWorkflowThreats(workflow.nodes),
    [workflow.nodes],
  )

  const hasCritical = threats.some((g) => g.level === 'critical')
  const totalDangerous = threats.reduce(
    (sum, g) => sum + g.nodes.length,
    0,
  )

  const handleTrust = useCallback(() => {
    trustWorkflow(workflow.id)
    onTrust()
  }, [workflow.id, onTrust])

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onCancel() }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            {hasCritical ? (
              <ShieldAlert className="w-5 h-5 text-warn" />
            ) : (
              <Shield className="w-5 h-5 text-text-2" />
            )}
            <DialogTitle>Workflow security review</DialogTitle>
          </div>
          <DialogDescription>
            {totalDangerous > 0
              ? `This workflow contains ${totalDangerous} operation${totalDangerous !== 1 ? 's' : ''} that may affect your system. Review the details below before running.`
              : 'This workflow does not contain any notable system operations.'}
          </DialogDescription>
        </DialogHeader>

        {/* Threat groups */}
        {threats.length > 0 ? (
          <ScrollArea className="max-h-[280px] my-2">
            <div className="flex flex-col gap-2 pr-2">
              {threats.map((group) => (
                <ThreatGroupSection key={group.label} group={group} />
              ))}
            </div>
          </ScrollArea>
        ) : (
          <div className="flex flex-col items-center justify-center py-6 gap-1.5">
            <Shield className="w-8 h-8 text-ok" />
            <span className="text-small text-text-3">
              No dangerous operations detected
            </span>
          </div>
        )}

        {/* Footer */}
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>

          {onReviewNodes && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onReviewNodes}
              className="gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              Review Nodes
            </Button>
          )}

          <Button
            variant={hasCritical ? 'danger' : 'primary'}
            size="sm"
            onClick={handleTrust}
            className="gap-1.5"
          >
            <Shield className="w-3.5 h-3.5" />
            Trust &amp; Run
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
