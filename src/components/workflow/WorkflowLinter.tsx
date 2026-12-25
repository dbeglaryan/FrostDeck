// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Linter Panel
// ---------------------------------------------------------------------------
// Standalone collapsible panel that analyzes a workflow for potential issues.
// Does NOT modify any existing files. Import and render wherever needed.
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import {
  AlertTriangle,
  AlertCircle,
  Info,
  ChevronDown,
  ChevronRight,
  Search,
  Crosshair,
  RefreshCw,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge, Button, ScrollArea } from '@/components/ui'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { WorkflowNode, WorkflowEdge } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface LintIssue {
  severity: 'error' | 'warning' | 'info'
  message: string
  nodeId?: string
  nodeLabel?: string
  rule: string
}

// ---------------------------------------------------------------------------
// Lint rule constants
// ---------------------------------------------------------------------------

/** Node types that execute arbitrary code */
const DANGEROUS_NODE_TYPES = new Set([
  'run-script',
  'run-cli',
  'docker-exec',
  'ssh-exec',
])

/** Node types that perform HTTP / network calls */
const HTTP_NODE_TYPES = new Set([
  'http-request',
  'webhook-send',
  'api-request',
])

/** Node types classified as triggers */
const TRIGGER_NODE_TYPES = new Set([
  'manual-trigger',
  'schedule-trigger',
  'hotkey-trigger',
  'webhook-trigger',
  'event-trigger',
  'file-trigger',
])

/** Node types that represent API integrations needing credentials */
const API_NODE_TYPES = new Set([
  'http-request',
  'api-request',
  'webhook-send',
])

const MAX_SAFE_ITERATIONS = 10_000
const LARGE_PAYLOAD_BYTES = 10 * 1024 // 10 KB

// ---------------------------------------------------------------------------
// Core linting engine
// ---------------------------------------------------------------------------

export function lintWorkflow(
  allNodes: WorkflowNode[],
  edges: WorkflowEdge[],
): LintIssue[] {
  const issues: LintIssue[] = []
  // Notes are only text
  const nodes = allNodes.filter((n) => n.category !== 'annotation')

  // ---- 1. Dangerous nodes (script execution) ----
  for (const node of nodes) {
    if (DANGEROUS_NODE_TYPES.has(node.type)) {
      issues.push({
        severity: 'warning',
        message: 'This workflow contains script execution nodes',
        nodeId: node.id,
        nodeLabel: node.label,
        rule: 'dangerous-node',
      })
    }
  }

  // ---- 2. Missing retries / error handling on HTTP nodes ----
  // An HTTP node is considered "wrapped" if its direct downstream includes a
  // node with type containing "catch" or "error", or if the workflow-level
  // errorHandling is not "stop". We check at the node level here.
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const outgoingEdges = new Map<string, WorkflowEdge[]>()
  for (const edge of edges) {
    const arr = outgoingEdges.get(edge.source) ?? []
    arr.push(edge)
    outgoingEdges.set(edge.source, arr)
  }

  for (const node of nodes) {
    if (HTTP_NODE_TYPES.has(node.type)) {
      const downstream = (outgoingEdges.get(node.id) ?? []).map((e) =>
        nodeById.get(e.target),
      )
      const hasCatch = downstream.some(
        (n) =>
          n &&
          (n.type.includes('catch') ||
            n.type.includes('error') ||
            n.type.includes('try')),
      )
      if (!hasCatch) {
        issues.push({
          severity: 'warning',
          message: 'HTTP request without error handling',
          nodeId: node.id,
          nodeLabel: node.label,
          rule: 'missing-retries',
        })
      }
    }
  }

  // ---- 3. Infinite loop risk ----
  for (const node of nodes) {
    if (
      node.type === 'loop' ||
      node.type === 'for-loop' ||
      node.type === 'while-loop' ||
      node.type === 'repeat'
    ) {
      const maxIter = node.config?.maxIterations as number | undefined
      if (maxIter === undefined || maxIter === null) {
        issues.push({
          severity: 'error',
          message: 'Potential infinite loop - no maxIterations set',
          nodeId: node.id,
          nodeLabel: node.label,
          rule: 'infinite-loop',
        })
      } else if (maxIter > MAX_SAFE_ITERATIONS) {
        issues.push({
          severity: 'warning',
          message: `Potential infinite loop - maxIterations is ${maxIter.toLocaleString()}`,
          nodeId: node.id,
          nodeLabel: node.label,
          rule: 'infinite-loop',
        })
      }
    }
  }

  // ---- 4. Large payload risk ----
  for (const node of nodes) {
    const body = node.config?.body ?? node.config?.content
    if (typeof body === 'string' && body.length > LARGE_PAYLOAD_BYTES) {
      issues.push({
        severity: 'info',
        message: `Large payload detected (${(body.length / 1024).toFixed(1)} KB)`,
        nodeId: node.id,
        nodeLabel: node.label,
        rule: 'large-payload',
      })
    }
  }

  // ---- 5. Missing credentials ----
  for (const node of nodes) {
    if (API_NODE_TYPES.has(node.type)) {
      const apiKey = node.config?.apiKey as string | undefined
      const token = node.config?.token as string | undefined
      const auth = node.config?.authorization as string | undefined
      if (!apiKey && !token && !auth) {
        issues.push({
          severity: 'error',
          message: 'Missing API credentials',
          nodeId: node.id,
          nodeLabel: node.label,
          rule: 'missing-credentials',
        })
      }
    }
  }

  // ---- 6. Disconnected nodes ----
  const incomingTargets = new Set(edges.map((e) => e.target))
  for (const node of nodes) {
    const isTrigger =
      node.category === 'trigger' || TRIGGER_NODE_TYPES.has(node.type)
    if (!isTrigger && !incomingTargets.has(node.id)) {
      issues.push({
        severity: 'info',
        message: 'Disconnected node - no incoming connections',
        nodeId: node.id,
        nodeLabel: node.label,
        rule: 'disconnected-node',
      })
    }
  }

  // ---- 7. No trigger ----
  const hasTrigger = nodes.some(
    (n) => n.category === 'trigger' || TRIGGER_NODE_TYPES.has(n.type),
  )
  if (nodes.length > 0 && !hasTrigger) {
    issues.push({
      severity: 'warning',
      message: 'No trigger configured',
      rule: 'no-trigger',
    })
  }

  // ---- 8. Circular references (cycle detection via DFS) ----
  const adjacency = new Map<string, string[]>()
  for (const edge of edges) {
    const arr = adjacency.get(edge.source) ?? []
    arr.push(edge.target)
    adjacency.set(edge.source, arr)
  }

  const WHITE = 0 // unvisited
  const GRAY = 1 // in current path
  const BLACK = 2 // fully processed
  const color = new Map<string, number>()
  for (const node of nodes) color.set(node.id, WHITE)

  let cycleDetected = false

  function dfs(nodeId: string): void {
    if (cycleDetected) return
    color.set(nodeId, GRAY)
    for (const neighbor of adjacency.get(nodeId) ?? []) {
      const c = color.get(neighbor)
      if (c === GRAY) {
        cycleDetected = true
        return
      }
      if (c === WHITE) dfs(neighbor)
      if (cycleDetected) return
    }
    color.set(nodeId, BLACK)
  }

  for (const node of nodes) {
    if (color.get(node.id) === WHITE) {
      dfs(node.id)
      if (cycleDetected) break
    }
  }

  if (cycleDetected) {
    issues.push({
      severity: 'error',
      message: 'Circular connection detected',
      rule: 'circular-reference',
    })
  }

  return issues
}

// ---------------------------------------------------------------------------
// Severity helpers
// ---------------------------------------------------------------------------

type Severity = LintIssue['severity']

const severityIcon: Record<Severity, typeof AlertCircle> = {
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
}

const severityColor: Record<Severity, string> = {
  error: 'text-danger',
  warning: 'text-warn',
  info: 'text-text-2',
}

const severityBg: Record<Severity, string> = {
  error: '',
  warning: '',
  info: '',
}

const severityBadge: Record<Severity, 'error' | 'warning' | 'info'> = {
  error: 'error',
  warning: 'warning',
  info: 'info',
}

function severityOrder(s: Severity): number {
  return s === 'error' ? 0 : s === 'warning' ? 1 : 2
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface WorkflowLinterProps {
  /** Optional class name for the outer wrapper */
  className?: string
  /** Auto-lint on workflow changes (default true) */
  autoLint?: boolean
  /** Initial collapsed state (default true) */
  defaultCollapsed?: boolean
}

export default function WorkflowLinter({
  className,
  autoLint = true,
  defaultCollapsed = true,
}: WorkflowLinterProps) {
  const workflow = useWorkflowStore((s) => s.workflow)
  const selectNode = useWorkflowStore((s) => s.selectNode)

  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const [issues, setIssues] = useState<LintIssue[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const workflowNodes = workflow?.nodes
  const workflowEdges = workflow?.edges

  // Stable reference for nodes / edges to use in debounced auto-lint
  const nodesRef = useRef(workflowNodes)
  const edgesRef = useRef(workflowEdges)
  nodesRef.current = workflowNodes
  edgesRef.current = workflowEdges

  // Debounced auto-lint when workflow changes
  useEffect(() => {
    if (!autoLint) return
    if (!workflowNodes || !workflowEdges) {
      setIssues([])
      return
    }

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      const n = nodesRef.current
      const e = edgesRef.current
      if (n && e) setIssues(lintWorkflow(n, e))
    }, 600)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [autoLint, workflowNodes, workflowEdges])

  // Manual lint
  const runLint = useCallback(() => {
    if (!workflow) return
    setIssues(lintWorkflow(workflow.nodes, workflow.edges))
  }, [workflow])

  // Jump to node
  const jumpToNode = useCallback(
    (nodeId: string) => {
      selectNode(nodeId)
      // Dispatch a custom event that the canvas can listen to for centering
      window.dispatchEvent(
        new CustomEvent('frostdeck:focus-node', { detail: { nodeId } }),
      )
    },
    [selectNode],
  )

  // Sort: errors first, then warnings, then info
  const sortedIssues = useMemo(
    () => [...issues].sort((a, b) => severityOrder(a.severity) - severityOrder(b.severity)),
    [issues],
  )

  const errorCount = useMemo(
    () => issues.filter((i) => i.severity === 'error').length,
    [issues],
  )
  const warningCount = useMemo(
    () => issues.filter((i) => i.severity === 'warning').length,
    [issues],
  )
  const infoCount = useMemo(
    () => issues.filter((i) => i.severity === 'info').length,
    [issues],
  )

  if (!workflow) return null

  return (
    <div
      className={cn(
        'border border-edge',
        'rounded-control',
        'bg-frost',
        'overflow-hidden',
        className,
      )}
    >
      {/* Header */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className={cn(
          'flex items-center gap-2 w-full px-3 py-2',
          'text-left select-none',
          'hover:bg-hover',
          'transition-colors duration-120',
        )}
      >
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5 text-text-3 shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-text-3 shrink-0" />
        )}

        <Search className="w-3.5 h-3.5 text-text-2 shrink-0" />

        <span className="text-small font-semibold text-text">
          Linter
        </span>

        {/* Issue count badges */}
        {issues.length > 0 ? (
          <div className="flex items-center gap-1 ml-auto">
            {errorCount > 0 && (
              <Badge variant="error">{errorCount}</Badge>
            )}
            {warningCount > 0 && (
              <Badge variant="warning">{warningCount}</Badge>
            )}
            {infoCount > 0 && (
              <Badge variant="info">{infoCount}</Badge>
            )}
          </div>
        ) : (
          <span className="ml-auto text-small text-text-3">
            No issues
          </span>
        )}
      </button>

      {/* Collapsible body */}
      {!collapsed && (
        <div className="border-t border-line">
          {/* Toolbar */}
          <div className="flex items-center gap-2 px-3 py-1.5 border-b border-line">
            <Button
              variant="ghost"
              size="sm"
              onClick={runLint}
              className="gap-1.5 text-small"
            >
              <RefreshCw className="w-3 h-3" />
              Run lint
            </Button>

            <span className="ml-auto text-small text-text-3">
              {issues.length} issue{issues.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Issue list */}
          {sortedIssues.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 gap-1.5">
              <span className="text-small text-text-3">
                No issues found
              </span>
            </div>
          ) : (
            <ScrollArea className="max-h-[240px]">
              <div className="flex flex-col">
                {sortedIssues.map((issue, idx) => {
                  const Icon = severityIcon[issue.severity]
                  return (
                    <div
                      key={`${issue.rule}-${issue.nodeId ?? ''}-${idx}`}
                      className={cn(
                        'flex items-start gap-2 px-3 py-2',
                        'border-b border-line last:border-b-0',
                        severityBg[issue.severity],
                      )}
                    >
                      <Icon
                        className={cn(
                          'w-3.5 h-3.5 mt-0.5 shrink-0',
                          severityColor[issue.severity],
                        )}
                      />

                      <div className="flex-1 min-w-0">
                        <p className="text-small text-text leading-snug">
                          {issue.message}
                        </p>
                        {issue.nodeLabel && (
                          <p className="text-small text-text-3 mt-0.5 truncate">
                            Node: {issue.nodeLabel}
                          </p>
                        )}
                        <Badge
                          variant={severityBadge[issue.severity]}
                          className="mt-1 text-small h-4"
                        >
                          {issue.rule}
                        </Badge>
                      </div>

                      {issue.nodeId && (
                        <button
                          type="button"
                          onClick={() => jumpToNode(issue.nodeId!)}
                          title="Jump to node"
                          className={cn(
                            'shrink-0 inline-flex items-center gap-1',
                            'px-1.5 py-0.5 rounded-small',
                            'text-small font-medium',
                            'text-accent',
                            'hover:bg-hover',
                            'transition-colors duration-120',
                          )}
                        >
                          <Crosshair className="w-3 h-3" />
                          Jump
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </ScrollArea>
          )}
        </div>
      )}
    </div>
  )
}
