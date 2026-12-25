// ---------------------------------------------------------------------------
// FrostDeck  -  NodeInspectorPanel  (node execution detail inspector)
// ---------------------------------------------------------------------------
// Shows detailed input/output/schema when a node is selected. Appears as a
// bottom panel tab alongside "Execution Log" and "History".
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Inspect,
  ArrowDownToLine,
  ArrowUpFromLine,
  FileJson2,
  Braces,
  Hash,
  ToggleLeft,
  Type,
  List,
  CircleSlash,
  HelpCircle,
  Clipboard,
  FlaskConical,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { transitions } from '@/design-system/animations'
import { useWorkflowStore } from '@/stores/workflowStore'
import { getNodeDefinition } from '@/constants/node-definitions'
import { setDraggedExpression } from '@/components/workflow/insert-expression'
import type { OutputField } from '@/constants/node-definitions'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type InspectorTab = 'input' | 'output' | 'schema'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Try parsing a string as JSON; return parsed value or the raw string. */
function tryParseJSON(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

/** Get a display label for a JSON value type. */
function getTypeLabel(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (Array.isArray(value)) return `array[${value.length}]`
  if (typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>)
    return `object{${keys.length}}`
  }
  return typeof value
}

/** Get the type-based color class for a JSON value. */
function getValueColor(value: unknown): string {
  if (value === null || value === undefined) return 'text-danger'
  if (typeof value === 'string') return 'text-ok'
  if (typeof value === 'number') return 'text-text-2'
  if (typeof value === 'boolean') return 'text-warn'
  return 'text-text-2'
}

/** Format a primitive value for display. */
function formatPrimitive(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (typeof value === 'string') return `"${value}"`
  return String(value)
}

// ---------------------------------------------------------------------------
// Copy-to-clipboard hook
// ---------------------------------------------------------------------------

function useCopyFeedback() {
  const [copiedPath, setCopiedPath] = useState<string | null>(null)

  const copyToClipboard = useCallback((text: string, path: string) => {
    navigator.clipboard.writeText(text)
    setCopiedPath(path)
    setTimeout(() => setCopiedPath(null), 1500)
  }, [])

  return { copiedPath, copyToClipboard }
}

// ---------------------------------------------------------------------------
// JsonTreeNode  (recursive collapsible JSON tree)
// ---------------------------------------------------------------------------

interface JsonTreeNodeProps {
  keyName: string
  value: unknown
  path: string
  depth: number
  defaultOpen?: boolean
  onCopyRef: (ref: string, path: string) => void
  copiedPath: string | null
}

function JsonTreeNode({
  keyName,
  value,
  path,
  depth,
  defaultOpen = false,
  onCopyRef,
  copiedPath,
}: JsonTreeNodeProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen || depth < 1)

  const isObject = value !== null && typeof value === 'object'
  const isArray = Array.isArray(value)
  const entries = isObject
    ? Object.entries(value as Record<string, unknown>)
    : []

  const refString = `{{${path}}}`
  const isCopied = copiedPath === path

  return (
    <div style={{ paddingLeft: depth > 0 ? 12 : 0 }}>
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation()
          setDraggedExpression(e, refString)
        }}
        title={`Drag into an input, or click to copy ${refString}`}
        className={cn(
          'flex items-center gap-1 group py-[1px] rounded-check cursor-grab active:cursor-grabbing',
          'hover:bg-hover transition-colors duration-75',
        )}
      >
        {/* Expand/collapse toggle */}
        {isObject ? (
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="w-3.5 h-3.5 flex items-center justify-center shrink-0 text-text-3"
          >
            {isOpen ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
          </button>
        ) : (
          <span className="w-3.5 shrink-0" />
        )}

        {/* Key name */}
        <span className="text-text-2 font-medium text-small font-mono shrink-0">
          {keyName}
        </span>

        <span className="text-text-3 text-small mx-0.5">:</span>

        {/* Value or type summary */}
        {isObject ? (
          <span className="text-small text-text-3 font-mono">
            {isArray ? `[${entries.length}]` : `{${entries.length}}`}
          </span>
        ) : (
          <span className={cn('text-small font-mono truncate', getValueColor(value))}>
            {formatPrimitive(value)}
          </span>
        )}

        {/* Copy reference button */}
        <button
          onClick={(e) => {
            e.stopPropagation()
            onCopyRef(refString, path)
          }}
          className={cn(
            'ml-auto opacity-0 group-hover:opacity-100 transition-opacity duration-100',
            'flex items-center gap-0.5 px-1 py-0.5 rounded-check text-small',
            isCopied
              ? 'text-ok'
              : 'text-text-3 hover:text-text-2',
          )}
          title={`Copy ${refString}`}
        >
          {isCopied ? (
            <Check className="w-2.5 h-2.5" />
          ) : (
            <Copy className="w-2.5 h-2.5" />
          )}
          <span className="font-mono">{isCopied ? 'Copied' : refString}</span>
        </button>
      </div>

      {/* Children (expanded) */}
      <AnimatePresence initial={false}>
        {isObject && isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            {entries.map(([childKey, childValue]) => (
              <JsonTreeNode
                key={childKey}
                keyName={childKey}
                value={childValue}
                path={`${path}.${childKey}`}
                depth={depth + 1}
                onCopyRef={onCopyRef}
                copiedPath={copiedPath}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tab button
// ---------------------------------------------------------------------------

interface TabButtonProps {
  label: string
  icon: React.ElementType
  active: boolean
  onClick: () => void
}

function TabButton({ label, icon: Icon, active, onClick }: TabButtonProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-1.5 px-3 py-1.5 text-small font-semibold transition-colors relative',
        active
          ? 'text-accent-hover'
          : 'text-text-3 hover:text-text-2',
      )}
    >
      <Icon className="w-3.5 h-3.5" />
      {label}
      {active && (
        <motion.div
          layoutId="inspector-tab-indicator"
          className="absolute bottom-0 left-0 right-0 h-[2px] bg-accent"
          transition={transitions.fast}
        />
      )}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Schema type icon
// ---------------------------------------------------------------------------

function SchemaTypeIcon({ type }: { type: string }) {
  const iconMap: Record<string, React.ElementType> = {
    string: Type,
    number: Hash,
    boolean: ToggleLeft,
    object: Braces,
    array: List,
    any: HelpCircle,
  }
  const Icon = iconMap[type] ?? HelpCircle
  return <Icon className="w-3 h-3 shrink-0" />
}

// ---------------------------------------------------------------------------
// Input Tab Content
// ---------------------------------------------------------------------------

interface InputTabProps {
  nodeId: string
  onCopyRef: (ref: string, path: string) => void
  copiedPath: string | null
}

function InputTab({ nodeId, onCopyRef, copiedPath }: InputTabProps) {
  const workflow = useWorkflowStore((s) => s.workflow)
  const executionLog = useWorkflowStore((s) => s.executionLog)

  // Find predecessor node IDs from edges
  const predecessorIds = useMemo(() => {
    if (!workflow) return []
    return workflow.edges
      .filter((e) => e.target === nodeId)
      .map((e) => e.source)
  }, [workflow, nodeId])

  // Collect outputs from predecessor nodes via execution log. Keep the node's
  // ID (references resolve by id, e.g. {{id.field}}) AND its label (display).
  const inputData = useMemo(() => {
    const items: Array<{ id: string; label: string; data: unknown }> = []

    for (const predId of predecessorIds) {
      const node = workflow?.nodes.find((n) => n.id === predId)
      if (!node) continue

      const logEntry = [...executionLog]
        .reverse()
        .find((e) => e.nodeId === predId && e.status === 'success')

      if (logEntry?.output) {
        items.push({ id: predId, label: node.label || predId, data: tryParseJSON(logEntry.output) })
      }
    }

    return items
  }, [predecessorIds, workflow, executionLog])

  const entries = inputData

  if (predecessorIds.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center py-8">
        <ArrowDownToLine className="w-6 h-6 text-text-3 mb-2" />
        <p className="text-small text-text-3">
          No upstream connections
        </p>
        <p className="text-small text-text-3 mt-0.5">
          Connect a node to this input to see incoming data
        </p>
      </div>
    )
  }

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center py-8">
        <ArrowDownToLine className="w-6 h-6 text-text-3 mb-2" />
        <p className="text-small text-text-3">
          No input data yet
        </p>
        <p className="text-small text-text-3 mt-0.5">
          Run the workflow to see data from upstream nodes
        </p>
      </div>
    )
  }

  return (
    <div className="px-3 py-2 overflow-y-auto h-full">
      {entries.map(({ id: sourceId, label: sourceLabel, data: sourceData }) => (
        <div key={sourceId} className="mb-3">
          <div className="flex items-center gap-1.5 mb-1">
            <ArrowDownToLine className="w-3 h-3 text-text-3" />
            <span className="text-small font-semibold text-text-3">
              From: {sourceLabel}
            </span>
          </div>
          <div className="rounded-check bg-frost border border-edge p-2">
            {typeof sourceData === 'object' && sourceData !== null ? (
              Object.entries(sourceData as Record<string, unknown>).map(
                ([key, val]) => (
                  <JsonTreeNode
                    key={key}
                    keyName={key}
                    value={val}
                    path={`${sourceId}.${key}`}
                    depth={0}
                    defaultOpen
                    onCopyRef={onCopyRef}
                    copiedPath={copiedPath}
                  />
                ),
              )
            ) : (
              <span className={cn('text-small font-mono', getValueColor(sourceData))}>
                {formatPrimitive(sourceData)}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Output Tab Content
// ---------------------------------------------------------------------------

interface OutputTabProps {
  nodeId: string
  onCopyRef: (ref: string, path: string) => void
  copiedPath: string | null
}

function OutputTab({ nodeId, onCopyRef, copiedPath }: OutputTabProps) {
  const executionLog = useWorkflowStore((s) => s.executionLog)

  // Get the most recent log entry for this node
  const latestEntry = useMemo(() => {
    return [...executionLog].reverse().find((e) => e.nodeId === nodeId)
  }, [executionLog, nodeId])

  if (!latestEntry) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center py-8">
        <ArrowUpFromLine className="w-6 h-6 text-text-3 mb-2" />
        <p className="text-small text-text-3">
          No output data yet
        </p>
        <p className="text-small text-text-3 mt-0.5">
          Run or test this node to see its output
        </p>
      </div>
    )
  }

  // If there's an error, show it
  if (latestEntry.error) {
    return (
      <div className="px-3 py-2 overflow-y-auto h-full">
        <div className="rounded-check border border-danger p-2">
          <div className="flex items-center gap-1.5 mb-1">
            <CircleSlash className="w-3 h-3 text-danger" />
            <span className="text-small font-semibold text-danger">
              Error
            </span>
          </div>
          <pre className="text-small font-mono text-danger whitespace-pre-wrap break-all leading-relaxed">
            {latestEntry.error}
          </pre>
        </div>
      </div>
    )
  }

  // Parse output
  const outputRaw = latestEntry.output
  if (!outputRaw) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center py-8">
        <ArrowUpFromLine className="w-6 h-6 text-text-3 mb-2" />
        <p className="text-small text-text-3">
          Node completed with no output
        </p>
      </div>
    )
  }

  const parsed = tryParseJSON(outputRaw)

  return (
    <div className="px-3 py-2 overflow-y-auto h-full">
      {/* Copy all button */}
      <div className="flex items-center justify-between mb-2">
        <span className="text-small font-semibold text-text-3">
          Output
          <span className="ml-1.5 text-text-3 normal-case font-normal">
            {getTypeLabel(parsed)}
          </span>
        </span>
        <button
          onClick={() => navigator.clipboard.writeText(outputRaw)}
          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-check text-small text-text-3 hover:text-text-2 hover:bg-hover transition-colors"
        >
          <Clipboard className="w-2.5 h-2.5" />
          Copy raw
        </button>
      </div>

      <div className="rounded-check bg-frost border border-edge p-2">
        {typeof parsed === 'object' && parsed !== null ? (
          Object.entries(parsed as Record<string, unknown>).map(([key, val]) => (
            <JsonTreeNode
              key={key}
              keyName={key}
              value={val}
              path={`${nodeId}.${key}`}
              depth={0}
              defaultOpen
              onCopyRef={onCopyRef}
              copiedPath={copiedPath}
            />
          ))
        ) : (
          <div className="flex items-center gap-1">
            <span className={cn('text-small font-mono', getValueColor(parsed))}>
              {formatPrimitive(parsed)}
            </span>
            <button
              onClick={() => onCopyRef(`{{${nodeId}}}`, nodeId)}
              className="ml-auto flex items-center gap-0.5 px-1 py-0.5 rounded-check text-small text-text-3 hover:text-text-2 transition-colors"
            >
              <Copy className="w-2.5 h-2.5" />
              <span className="font-mono">{`{{${nodeId}}}`}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Schema Tab Content
// ---------------------------------------------------------------------------

interface SchemaTabProps {
  nodeType: string
  nodeId: string
  onCopyRef: (ref: string, path: string) => void
  copiedPath: string | null
}

function SchemaTab({ nodeType, nodeId, onCopyRef, copiedPath }: SchemaTabProps) {
  const definition = getNodeDefinition(nodeType)
  const schema: OutputField[] = definition?.outputSchema ?? []

  if (schema.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center py-8">
        <FileJson2 className="w-6 h-6 text-text-3 mb-2" />
        <p className="text-small text-text-3">
          No output schema defined
        </p>
        <p className="text-small text-text-3 mt-0.5">
          This node type does not have a declared output schema
        </p>
      </div>
    )
  }

  const typeColors: Record<string, string> = {
    string: 'text-text',
    number: 'text-text-2',
    boolean: 'text-text',
    object: 'text-text-2',
    array: 'text-text-2',
    any: 'text-text-3',
  }

  return (
    <div className="px-3 py-2 overflow-y-auto h-full">
      <div className="flex items-center gap-1.5 mb-2">
        <FileJson2 className="w-3 h-3 text-text-3" />
        <span className="text-small font-semibold text-text-3">
          Output schema
        </span>
        <span className="text-small text-text-3">
          ({schema.length} {schema.length === 1 ? 'field' : 'fields'})
        </span>
      </div>

      <div className="space-y-1">
        {schema.map((field) => {
          const refPath = `${nodeId}.${field.key}`
          const refString = `{{${refPath}}}`
          const isCopied = copiedPath === refPath

          return (
            <div
              key={field.key}
              className={cn(
                'group flex items-start gap-2 px-2 py-1.5 rounded-check',
                'bg-frost border border-edge',
                'hover:bg-hover transition-colors duration-75',
              )}
            >
              {/* Type icon */}
              <div className={cn('mt-0.5', typeColors[field.type] ?? 'text-text-3')}>
                <SchemaTypeIcon type={field.type} />
              </div>

              {/* Key + description */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-small font-mono font-medium text-text">
                    {field.key}
                  </span>
                  <span className={cn('text-small font-mono', typeColors[field.type] ?? 'text-text-3')}>
                    {field.type}
                  </span>
                </div>
                <p className="text-small text-text-3 leading-snug mt-0.5">
                  {field.description}
                </p>
                {field.example && (
                  <span className="text-small text-text-3 font-mono mt-0.5 inline-block">
                    e.g. {field.example}
                  </span>
                )}
              </div>

              {/* Copy reference */}
              <button
                onClick={() => onCopyRef(refString, refPath)}
                className={cn(
                  'opacity-0 group-hover:opacity-100 transition-opacity duration-100',
                  'flex items-center gap-0.5 px-1.5 py-0.5 rounded-check text-small shrink-0 mt-0.5',
                  isCopied
                    ? 'text-ok'
                    : 'text-text-3 hover:text-text-2 hover:bg-hover',
                )}
                title={`Copy ${refString}`}
              >
                {isCopied ? (
                  <>
                    <Check className="w-2.5 h-2.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-2.5 h-2.5" />
                    <span className="font-mono">{refString}</span>
                  </>
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// NodeInspectorPanel
// ---------------------------------------------------------------------------

export function NodeInspectorPanel({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) {
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId)
  const workflow = useWorkflowStore((s) => s.workflow)
  const executionLog = useWorkflowStore((s) => s.executionLog)
  const addExecutionLogEntry = useWorkflowStore((s) => s.addExecutionLogEntry)

  const [activeTab, setActiveTab] = useState<InspectorTab>('output')
  const [testing, setTesting] = useState(false)

  const { copiedPath, copyToClipboard } = useCopyFeedback()

  // Find the selected node
  const selectedNode = useMemo(() => {
    if (!selectedNodeId || !workflow) return null
    return workflow.nodes.find((n) => n.id === selectedNodeId) ?? null
  }, [selectedNodeId, workflow])

  const handleCopyRef = useCallback(
    (ref: string, path: string) => {
      copyToClipboard(ref, path)
    },
    [copyToClipboard],
  )

  // Run just this node (fed its upstream outputs as pinned inputs) and record
  // the result so its Output tab — and downstream nodes' Input tabs — show it,
  // ready to drag into inputs.
  const handleTest = useCallback(async () => {
    if (!selectedNode || !workflow?.id || testing) return
    setTesting(true)
    try {
      const pinned: Record<string, unknown> = {}
      for (const edge of workflow.edges) {
        if (edge.target !== selectedNode.id) continue
        const entry = [...executionLog].reverse().find((e) => e.nodeId === edge.source && e.status === 'success')
        if (entry?.output) {
          try { pinned[edge.source] = JSON.parse(entry.output) } catch { pinned[edge.source] = entry.output }
        }
      }
      const result = await window.api.workflows.testNode(workflow.id, selectedNode.id, pinned)
      addExecutionLogEntry({
        nodeId: selectedNode.id,
        nodeLabel: selectedNode.label,
        nodeType: selectedNode.type,
        status: result.error ? 'error' : 'success',
        startedAt: new Date().toISOString(),
        duration: result.duration,
        timestamp: Date.now(),
        output: result.output != null ? JSON.stringify(result.output) : undefined,
        error: result.error ?? undefined,
      })
      setActiveTab('output')
    } catch (err) {
      console.error('[Inspector] test node failed:', err)
    } finally {
      setTesting(false)
    }
  }, [selectedNode, workflow, executionLog, addExecutionLogEntry, testing])

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={{ height: 0 }}
          animate={{ height: 280 }}
          exit={{ height: 0 }}
          transition={transitions.fast}
          className="shrink-0 overflow-hidden border-t border-line bg-clear"
        >
          {/* Header bar */}
          <div className="flex items-center gap-2 px-4 py-1.5 border-b border-line bg-frost">
            <Inspect className="w-3.5 h-3.5 text-text-3" />

            {selectedNode ? (
              <span className="text-small font-semibold text-text-2 flex-1 truncate">
                {selectedNode.label}
                <span className="ml-1.5 text-small font-normal text-text-3">
                  ({selectedNode.type})
                </span>
              </span>
            ) : (
              <span className="text-small text-text-3 flex-1">
                Node inspector
              </span>
            )}

            {/* Test node button */}
            {selectedNode && (
              <button
                onClick={handleTest}
                disabled={testing}
                title="Run just this node and show its output (drag the fields into inputs)"
                className={cn(
                  'flex items-center gap-1 px-2 py-0.5 rounded-check text-small font-semibold transition-colors',
                  'text-accent-hover hover:bg-hover disabled:opacity-60',
                )}
              >
                {testing ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3" />}
                {testing ? 'Testing…' : 'Test'}
              </button>
            )}

            {/* Close button */}
            <button
              onClick={onClose}
              className="p-0.5 rounded-check text-text-3 hover:text-text-2 hover:bg-hover transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {selectedNode ? (
            <>
              {/* Tab bar */}
              <div className="flex items-center border-b border-line">
                <TabButton
                  label="Input"
                  icon={ArrowDownToLine}
                  active={activeTab === 'input'}
                  onClick={() => setActiveTab('input')}
                />
                <TabButton
                  label="Output"
                  icon={ArrowUpFromLine}
                  active={activeTab === 'output'}
                  onClick={() => setActiveTab('output')}
                />
                <TabButton
                  label="Schema"
                  icon={FileJson2}
                  active={activeTab === 'schema'}
                  onClick={() => setActiveTab('schema')}
                />
              </div>

              {/* Tab content */}
              <div className="overflow-hidden" style={{ height: 280 - 36 - 32 }}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15, ease: 'easeInOut' }}
                    className="h-full"
                  >
                    {activeTab === 'input' && (
                      <InputTab
                        nodeId={selectedNode.id}
                        onCopyRef={handleCopyRef}
                        copiedPath={copiedPath}
                      />
                    )}
                    {activeTab === 'output' && (
                      <OutputTab
                        nodeId={selectedNode.id}
                        onCopyRef={handleCopyRef}
                        copiedPath={copiedPath}
                      />
                    )}
                    {activeTab === 'schema' && (
                      <SchemaTab
                        nodeType={selectedNode.type}
                        nodeId={selectedNode.id}
                        onCopyRef={handleCopyRef}
                        copiedPath={copiedPath}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </>
          ) : (
            /* Empty state */
            <div className="flex flex-col items-center justify-center text-center" style={{ height: 280 - 36 }}>
              <Inspect className="w-8 h-8 text-text-3 mb-3" />
              <p className="text-small text-text-3">
                Select a node to inspect
              </p>
              <p className="text-small text-text-3 mt-0.5">
                Click a node on the canvas to view its input, output, and schema
              </p>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default NodeInspectorPanel
