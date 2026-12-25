// ---------------------------------------------------------------------------
// FrostDeck  -  Variable Picker (click-to-insert browseable expression picker)
// ---------------------------------------------------------------------------
// A small braces-icon button that sits next to any ExpressionInput /
// ExpressionTextarea. Clicking it opens a popover with a tree of
// everything the user could reference: upstream node outputs (grouped by
// node, each with typed fields + example values), workflow variables,
// global variables, and built-ins (date, paths, env, etc.). Click a row
// and the right `{{…}}` expression is inserted at the cursor.
//
// This is the "visual" complement to the existing type-`{{`-for-autocomplete
// flow — both work; this is for users who don't know the grammar yet.
// ---------------------------------------------------------------------------

import {
  useState, useMemo, useRef, useEffect, useCallback, useLayoutEffect,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import * as LucideIcons from 'lucide-react'
import {
  Braces, ChevronRight, Box, Search, Zap, Variable as VariableIcon, Clock,
  Folder, Globe, Terminal, Hash,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { nodeDefinitions, type NodeDefinition } from '@/constants/node-definitions'
import { builtInVariables, useVariableStore } from '@/stores/variableStore'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { LucideIcon } from 'lucide-react'

type FieldElement = HTMLInputElement | HTMLTextAreaElement

interface VariablePickerButtonProps {
  fieldRef: RefObject<FieldElement | null>
  onInsert?: (value: string) => void
  className?: string
  /** Optional: the id of the current node so we can filter the list to
      just UPSTREAM nodes (can only reference nodes that ran earlier). */
  currentNodeId?: string
  /** "border" (default): standalone bordered icon button. "inline":
      transparent, sits flush inside another bordered container. */
  variant?: 'border' | 'inline'
}

// Quickly look up any Lucide component by its name string.
const iconCache = new Map<string, LucideIcon>()
function resolveIcon(name: string | undefined, fallback: LucideIcon = Box): LucideIcon {
  if (!name) return fallback
  const cached = iconCache.get(name)
  if (cached) return cached
  const mod = LucideIcons as unknown as Record<string, unknown>
  const candidate = mod[name]
  if (
    candidate &&
    (typeof candidate === 'function' ||
      (typeof candidate === 'object' && '$$typeof' in (candidate as object)))
  ) {
    iconCache.set(name, candidate as LucideIcon)
    return candidate as LucideIcon
  }
  iconCache.set(name, fallback)
  return fallback
}

// Insert `text` at the field's current cursor position, preserving
// whatever comes before and after, and fire a React-compatible input
// event so controlled components pick up the new value.
function insertAtCursor(field: FieldElement, text: string): void {
  const prototype = field instanceof HTMLTextAreaElement
    ? window.HTMLTextAreaElement.prototype
    : window.HTMLInputElement.prototype
  const nativeSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set

  const start = field.selectionStart ?? field.value.length
  const end = field.selectionEnd ?? start
  const before = field.value.slice(0, start)
  const after = field.value.slice(end)
  const nextValue = before + text + after

  if (nativeSetter) nativeSetter.call(field, nextValue)
  else field.value = nextValue
  field.dispatchEvent(new Event('input', { bubbles: true }))

  const cursor = start + text.length
  requestAnimationFrame(() => {
    field.setSelectionRange(cursor, cursor)
    field.focus()
  })
}

// Icon + color per built-in category, so the list reads at a glance.
const CATEGORY_META: Record<string, { icon: LucideIcon; color: string }> = {
  time: { icon: Clock, color: 'var(--fr-text-2)' },
  random: { icon: Hash, color: 'var(--fr-text-2)' },
  path: { icon: Folder, color: 'var(--fr-text-2)' },
  env: { icon: Terminal, color: 'var(--fr-text-2)' },
  screen: { icon: Globe, color: 'var(--fr-text-2)' },
  window: { icon: Globe, color: 'var(--fr-text-2)' },
  data: { icon: Box, color: 'var(--fr-text-3)' },
  expression: { icon: Zap, color: 'var(--fr-text-2)' },
}

interface NodeSection {
  nodeId: string
  nodeLabel: string
  nodeType: string
  definition: NodeDefinition
  fields: Array<{ key: string; description: string; type: string; example?: string }>
}

/** Walk the edge graph backwards from `nodeId` to find all transitive upstream nodes. */
function collectUpstream(nodeId: string, edges: Array<{ source: string; target: string }>): Set<string> {
  const incomingByTarget = new Map<string, string[]>()
  for (const e of edges) {
    const arr = incomingByTarget.get(e.target) ?? []
    arr.push(e.source)
    incomingByTarget.set(e.target, arr)
  }
  const upstream = new Set<string>()
  const stack = [nodeId]
  while (stack.length > 0) {
    const current = stack.pop()!
    const incoming = incomingByTarget.get(current) ?? []
    for (const src of incoming) {
      if (!upstream.has(src)) {
        upstream.add(src)
        stack.push(src)
      }
    }
  }
  return upstream
}

export function VariablePickerButton({
  fieldRef,
  onInsert,
  className,
  currentNodeId,
  variant = 'border',
}: VariablePickerButtonProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [expandedNode, setExpandedNode] = useState<string | null>(null)
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  // Popover dimensions for positioning
  const POPOVER_W = 360
  const POPOVER_MAX_H = 420
  const GAP = 4

  // Compute portal-level fixed-position coordinates (right-aligned to the
  // button, opening downward when there's room, upward otherwise).
  const recomputePosition = useCallback(() => {
    const btn = buttonRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const vpW = window.innerWidth
    const vpH = window.innerHeight

    // Horizontal: right-edge of popover aligns with right-edge of button,
    // but clamp to viewport so it never gets cut off.
    let left = rect.right - POPOVER_W
    if (left < 8) left = 8
    if (left + POPOVER_W > vpW - 8) left = vpW - POPOVER_W - 8

    // Vertical: prefer below; flip above if there isn't room
    const spaceBelow = vpH - rect.bottom - 8
    const spaceAbove = rect.top - 8
    const top = spaceBelow >= Math.min(POPOVER_MAX_H, 200) || spaceBelow >= spaceAbove
      ? rect.bottom + GAP
      : rect.top - Math.min(POPOVER_MAX_H, spaceAbove) - GAP

    setPopoverPos({ top, left })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    recomputePosition()
    const onResize = () => recomputePosition()
    const onScroll = () => recomputePosition()
    window.addEventListener('resize', onResize)
    // Listen on scroll in capture phase so we reposition when any ancestor scrolls
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, recomputePosition])

  const workflow = useWorkflowStore((s) => s.workflow)
  const globalVariables = useVariableStore((s) => s.variables)
  const workflowVariables = workflow?.variables ?? []
  const workflowNodes = workflow?.nodes ?? []
  const workflowEdges = workflow?.edges ?? []

  // Limit to upstream nodes when we know which node we're inside. Fall back
  // to "all nodes" when we don't (e.g. when a panel doesn't pass currentNodeId).
  const eligibleNodeIds = useMemo(() => {
    if (!currentNodeId) return null
    return collectUpstream(currentNodeId, workflowEdges)
  }, [currentNodeId, workflowEdges])

  // Build the node-output sections for the tree.
  const nodeSections = useMemo<NodeSection[]>(() => {
    const definitionMap = new Map(nodeDefinitions.map((d) => [d.type, d]))
    const out: NodeSection[] = []
    for (const node of workflowNodes) {
      if (eligibleNodeIds && !eligibleNodeIds.has(node.id)) continue
      if (eligibleNodeIds === null && node.id === currentNodeId) continue
      const def = definitionMap.get(node.type)
      if (!def?.outputSchema?.length) continue
      out.push({
        nodeId: node.id,
        nodeLabel: node.label || def.label,
        nodeType: node.type,
        definition: def,
        fields: def.outputSchema.map((f) => ({
          key: f.key,
          description: f.description,
          type: String(f.type),
          example: f.example,
        })),
      })
    }
    return out
  }, [workflowNodes, eligibleNodeIds, currentNodeId])

  // Filter by search query (matches node label, field key, description).
  const matchesSearch = useCallback((text: string): boolean => {
    if (!search.trim()) return true
    return text.toLowerCase().includes(search.trim().toLowerCase())
  }, [search])

  const doInsert = useCallback((value: string) => {
    const field = fieldRef.current
    if (field) insertAtCursor(field, value)
    onInsert?.(value)
    setOpen(false)
    setSearch('')
  }, [fieldRef, onInsert])

  // Click-outside to close
  useEffect(() => {
    if (!open) return
    const onClickOutside = (e: MouseEvent) => {
      const t = e.target as Node
      if (popoverRef.current?.contains(t)) return
      if (buttonRef.current?.contains(t)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [open])

  // Auto-expand the first upstream node so the user sees fields immediately
  useEffect(() => {
    if (!open) return
    if (!expandedNode && nodeSections.length > 0) {
      setExpandedNode(nodeSections[0].nodeId)
    }
  }, [open, nodeSections, expandedNode])

  return (
    <div className={cn('relative inline-block', className)}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex items-center justify-center transition-colors shrink-0',
          variant === 'border'
            ? cn(
                'rounded-small border h-9 w-9',
                open
                  ? 'bg-clear border-control text-accent'
                  : 'bg-hover border-edge text-text-3 hover:text-text hover:border-control',
              )
            : cn(
                'rounded-check px-1 h-7 w-7',
                open
                  ? 'bg-clear text-accent'
                  : 'text-text-3 hover:text-text hover:bg-hover',
              ),
        )}
        title="Insert a variable, click to browse upstream nodes, variables, and built-ins"
        aria-label="Insert variable"
      >
        <Braces className="w-4 h-4" />
      </button>

      {open && popoverPos && createPortal(
        <div
          ref={popoverRef}
          style={{
            position: 'fixed',
            top: popoverPos.top,
            left: popoverPos.left,
            width: POPOVER_W,
            maxHeight: POPOVER_MAX_H,
          }}
          className="rounded-control border border-edge bg-over z-[var(--fr-layer-dialog)] flex flex-col"
        >
          {/* Search */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-line">
            <Search className="w-3.5 h-3.5 text-text-3" />
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search variables…"
              className="flex-1 bg-transparent text-small outline-none text-text placeholder:text-text-3"
            />
            <span className="text-small text-text-3 opacity-60">Esc</span>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto py-1">
            {/* ── Upstream Nodes ─────────────────────────────── */}
            {nodeSections.length > 0 && (
              <Section title={eligibleNodeIds ? 'Upstream Nodes' : 'Workflow Nodes'}>
                {nodeSections.map((section) => {
                  const NodeIcon = resolveIcon(section.definition.icon, Box)
                  const isExpanded = expandedNode === section.nodeId
                  const matchingFields = section.fields.filter(
                    (f) => matchesSearch(f.key) || matchesSearch(f.description) || matchesSearch(section.nodeLabel),
                  )
                  if (search.trim() && matchingFields.length === 0 && !matchesSearch(section.nodeLabel)) return null
                  return (
                    <div key={section.nodeId}>
                      <button
                        type="button"
                        onClick={() => setExpandedNode(isExpanded ? null : section.nodeId)}
                        className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-hover text-left"
                      >
                        <ChevronRight className={cn(
                          'w-3 h-3 text-text-3 transition-transform',
                          isExpanded ? 'rotate-90' : '',
                        )} />
                        <NodeIcon className="w-3.5 h-3.5 text-text-2" />
                        <span className="text-small font-medium text-text truncate flex-1">
                          {section.nodeLabel}
                        </span>
                        <span className="text-small text-text-3 opacity-60">
                          {matchingFields.length} fields
                        </span>
                      </button>
                      {isExpanded && matchingFields.map((field) => (
                        <button
                          key={`${section.nodeId}.${field.key}`}
                          type="button"
                          onClick={() => doInsert(`{{${section.nodeId}.${field.key}}}`)}
                          className="w-full flex items-start gap-2 pl-9 pr-3 py-1.5 hover:bg-hover text-left group"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <code className="text-small font-mono text-accent truncate">
                                {field.key}
                              </code>
                              <span className="text-small text-text-3 opacity-60 shrink-0">
                                {field.type}
                              </span>
                            </div>
                            {field.description && (
                              <div className="text-small text-text-3 truncate">
                                {field.description}
                              </div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )
                })}
              </Section>
            )}

            {/* ── Workflow Variables ──────────────────────────── */}
            {workflowVariables.length > 0 && (
              <Section title="Workflow variables">
                {workflowVariables
                  .filter((v) => matchesSearch(v.name) || matchesSearch(v.description ?? ''))
                  .map((v) => (
                    <button
                      key={`wf-${v.name}`}
                      type="button"
                      onClick={() => doInsert(`{{${v.name}}}`)}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-hover text-left"
                    >
                      <VariableIcon className="w-3.5 h-3.5 text-text-2" />
                      <span className="text-small text-text flex-1 truncate">
                        {v.name}
                      </span>
                      <code className="text-small font-mono text-text-3">
                        {'{{' + v.name + '}}'}
                      </code>
                    </button>
                  ))}
              </Section>
            )}

            {/* ── Global Variables ────────────────────────────── */}
            {globalVariables.length > 0 && (
              <Section title="Global variables">
                {globalVariables
                  .filter((v) => matchesSearch(v.name) || matchesSearch(v.description ?? ''))
                  .map((v) => (
                    <button
                      key={`gl-${v.id}`}
                      type="button"
                      onClick={() => doInsert(`{{${v.name}}}`)}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-hover text-left"
                    >
                      <VariableIcon className="w-3.5 h-3.5 text-text-2" />
                      <span className="text-small text-text flex-1 truncate">
                        {v.name}
                      </span>
                      <code className="text-small font-mono text-text-3">
                        {'{{' + v.name + '}}'}
                      </code>
                    </button>
                  ))}
              </Section>
            )}

            {/* ── Built-ins ───────────────────────────────────── */}
            <Section title="Built-ins">
              {builtInVariables
                .filter((v) => matchesSearch(v.name) || matchesSearch(v.description))
                .map((v) => {
                  // Pull category from token prefix (rough heuristic)
                  const tokenName = v.name.replace(/^\{\{|\}\}$/g, '')
                  const isPath = ['_home', '_desktop', '_documents', '_downloads', '_pictures', '_videos', '_music', '_appdata', '_userdata', '_temp', '_cache'].includes(tokenName)
                  const isTime = tokenName.startsWith('_date') || tokenName.startsWith('_time') || tokenName === '_timestamp'
                  const isRandom = tokenName === '_uuid' || tokenName.startsWith('_nanoid') || tokenName.startsWith('_random')
                  const isEnv = tokenName.startsWith('env.') || tokenName === 'clipboard'
                  const category = isPath ? 'path' : isTime ? 'time' : isRandom ? 'random' : isEnv ? 'env' : 'data'
                  const meta = CATEGORY_META[category]
                  const Icon = meta?.icon ?? Box
                  return (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => doInsert(v.name)}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-hover text-left"
                    >
                      <Icon className="w-3.5 h-3.5" style={{ color: meta?.color }} />
                      <div className="flex-1 min-w-0">
                        <code className="text-small font-mono text-text">
                          {v.name}
                        </code>
                        <div className="text-small text-text-3 truncate">
                          {v.description}
                        </div>
                      </div>
                    </button>
                  )
                })}
            </Section>

            {/* Empty state */}
            {nodeSections.length === 0 && workflowVariables.length === 0 && globalVariables.length === 0 && (
              <div className="px-3 py-4 text-center text-small text-text-3">
                <p>No upstream nodes or variables yet.</p>
                <p className="text-small opacity-60 mt-1">
                  Connect a node before this one or add a variable to see options here.
                </p>
              </div>
            )}
          </div>

          {/* Footer tip */}
          <div className="border-t border-line px-3 py-1.5 text-small text-text-3">
            Tip: type <code className="font-mono">{'{{'}</code> in any field for inline autocomplete.
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-3 pt-2 pb-1 text-small text-text-3 font-medium">
        {title}
      </div>
      {children}
    </div>
  )
}
