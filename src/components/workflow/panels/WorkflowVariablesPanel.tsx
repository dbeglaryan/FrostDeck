// ---------------------------------------------------------------------------
// FrostDeck  -  WorkflowVariablesPanel  (slide-out variables manager)
// ---------------------------------------------------------------------------

import { useCallback, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Variable,
  Plus,
  Trash2,
  Copy,
  Search,
  X,
  ChevronDown,
  ChevronRight,
  Info,
  Pencil,
  Check,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { transitions } from '@/design-system/animations'
import { useWorkflowStore } from '@/stores/workflowStore'
import {
  Input,
  Button,
  IconButton,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Badge,
} from '@/components/ui'
import type { WorkflowVariable } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const VARIABLE_TYPES: { value: WorkflowVariable['type']; label: string }[] = [
  { value: 'string', label: 'String' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'array', label: 'Array' },
  { value: 'object', label: 'Object' },
]

const BUILT_IN_VARIABLES = [
  { name: '{{_index}}', description: 'Current loop iteration index (0-based)' },
  { name: '{{_item}}', description: 'Current item in a for-each loop' },
  { name: '{{_error}}', description: 'Last error message from a try/catch block' },
  { name: '{{_timestamp}}', description: 'Current Unix timestamp in milliseconds' },
  { name: '{{secrets.KEY}}', description: 'Access a secret from the secure vault' },
]

const TYPE_COLORS: Record<string, string> = {
  string: 'var(--fr-text-2)',
  number: 'var(--fr-text-2)',
  boolean: 'var(--fr-text-2)',
  array: 'var(--fr-text-2)',
  object: 'var(--fr-text-2)',
}

function formatDefaultValue(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

// ---------------------------------------------------------------------------
// Variable Row  (inline editor)
// ---------------------------------------------------------------------------

interface VariableRowProps {
  variable: WorkflowVariable
  isLive: boolean
  liveValue?: unknown
  onUpdate: (name: string, updates: Partial<WorkflowVariable>) => void
  onDelete: (name: string) => void
  onCopyRef: (name: string) => void
}

function VariableRow({
  variable,
  isLive,
  liveValue,
  onUpdate,
  onDelete,
  onCopyRef,
}: VariableRowProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState(variable.name)
  const [editType, setEditType] = useState(variable.type)
  const [editDefault, setEditDefault] = useState(formatDefaultValue(variable.defaultValue))

  const typeColor = TYPE_COLORS[variable.type] ?? 'var(--fr-text-3)'

  const handleSave = useCallback(() => {
    let parsedDefault: unknown = editDefault
    if (editType === 'number') parsedDefault = Number(editDefault) || 0
    else if (editType === 'boolean') parsedDefault = editDefault === 'true'
    else if (editType === 'array' || editType === 'object') {
      try {
        parsedDefault = JSON.parse(editDefault)
      } catch {
        parsedDefault = editType === 'array' ? [] : {}
      }
    }

    onUpdate(variable.name, {
      name: editName.trim() || variable.name,
      type: editType,
      defaultValue: parsedDefault,
    })
    setIsEditing(false)
  }, [editName, editType, editDefault, variable.name, onUpdate])

  const handleCancel = useCallback(() => {
    setEditName(variable.name)
    setEditType(variable.type)
    setEditDefault(formatDefaultValue(variable.defaultValue))
    setIsEditing(false)
  }, [variable])

  if (isEditing) {
    return (
      <div className="px-3 py-2.5 border-b border-line bg-hover">
        <div className="flex flex-col gap-2">
          <Input
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            placeholder="Variable name"
            className="h-7 text-small"
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSave()
              if (e.key === 'Escape') handleCancel()
            }}
          />
          <div className="flex items-center gap-2">
            <Select value={editType} onValueChange={(v) => setEditType(v as WorkflowVariable['type'])}>
              <SelectTrigger className="h-7 text-small flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VARIABLE_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Input
            value={editDefault}
            onChange={(e) => setEditDefault(e.target.value)}
            placeholder="Default value"
            className="h-7 text-small"
          />
          <div className="flex items-center gap-1 justify-end">
            <Button variant="ghost" size="sm" onClick={handleCancel} className="h-6 text-small px-2">
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSave} className="h-6 text-small px-2">
              <Check className="w-3 h-3" />
              Save
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex items-center gap-2 px-3 py-2 group transition-colors duration-100',
        'hover:bg-hover',
        'border-b border-line last:border-b-0',
      )}
    >
      {/* Type indicator dot */}
      <div
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: typeColor }}
      />

      {/* Name + value */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-small font-medium text-text truncate">
            {variable.name}
          </span>
          <Badge variant="default" className="text-small px-1 py-0 shrink-0" style={{ borderColor: `${typeColor}40`, color: typeColor }}>
            {variable.type}
          </Badge>
        </div>
        <span className="text-small text-text-3 block truncate mt-0.5">
          {isLive ? (
            <>
              <span className="text-ok mr-1">LIVE</span>
              {formatDefaultValue(liveValue)}
            </>
          ) : (
            <>Default: {formatDefaultValue(variable.defaultValue) || '(empty)'}</>
          )}
        </span>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        <IconButton
          size="sm"
          tooltip="Copy reference"
          onClick={() => onCopyRef(variable.name)}
          className="w-6 h-6"
        >
          <Copy className="w-3 h-3" />
        </IconButton>
        <IconButton
          size="sm"
          tooltip="Edit variable"
          onClick={() => setIsEditing(true)}
          className="w-6 h-6"
        >
          <Pencil className="w-3 h-3" />
        </IconButton>
        <IconButton
          size="sm"
          tooltip="Delete variable"
          onClick={() => onDelete(variable.name)}
          className="w-6 h-6 text-danger hover:text-danger"
        >
          <Trash2 className="w-3 h-3" />
        </IconButton>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface WorkflowVariablesPanelProps {
  isOpen: boolean
  onClose: () => void
}

export function WorkflowVariablesPanel({ isOpen, onClose }: WorkflowVariablesPanelProps) {
  const workflow = useWorkflowStore((s) => s.workflow)
  const executionState = useWorkflowStore((s) => s.executionState)
  const setWorkflowVariables = useWorkflowStore((s) => s.setWorkflowVariables)

  const [searchQuery, setSearchQuery] = useState('')
  const [isBuiltInExpanded, setIsBuiltInExpanded] = useState(false)
  const [isAddingNew, setIsAddingNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<WorkflowVariable['type']>('string')
  const [newDefault, setNewDefault] = useState('')

  const variables = useMemo(() => workflow?.variables ?? [], [workflow?.variables])
  const isLive = executionState === 'running' || executionState === 'paused'

  const filteredVariables = useMemo(() => {
    if (!searchQuery.trim()) return variables
    const q = searchQuery.toLowerCase()
    return variables.filter((v) => v.name.toLowerCase().includes(q))
  }, [variables, searchQuery])

  // -------------------------------------------------------------------------
  // CRUD handlers
  // -------------------------------------------------------------------------

  const handleAddVariable = useCallback(() => {
    if (!workflow || !newName.trim()) return

    let parsedDefault: unknown = newDefault
    if (newType === 'number') parsedDefault = Number(newDefault) || 0
    else if (newType === 'boolean') parsedDefault = newDefault === 'true'
    else if (newType === 'array' || newType === 'object') {
      try {
        parsedDefault = JSON.parse(newDefault)
      } catch {
        parsedDefault = newType === 'array' ? [] : {}
      }
    }

    const newVar: WorkflowVariable = {
      name: newName.trim(),
      type: newType,
      defaultValue: parsedDefault,
    }

    setWorkflowVariables([...variables, newVar])
    // Use store's workflow update — updateWorkflowMeta doesn't handle variables,
    // so we use the lower-level store update

    setNewName('')
    setNewType('string')
    setNewDefault('')
    setIsAddingNew(false)
  }, [workflow, variables, newName, newType, newDefault, setWorkflowVariables])

  const handleUpdateVariable = useCallback(
    (originalName: string, updates: Partial<WorkflowVariable>) => {
      setWorkflowVariables(
        variables.map((v) => (v.name === originalName ? { ...v, ...updates } : v)),
      )
    },
    [variables, setWorkflowVariables],
  )

  const handleDeleteVariable = useCallback(
    (name: string) => {
      setWorkflowVariables(variables.filter((v) => v.name !== name))
    },
    [variables, setWorkflowVariables],
  )

  const handleCopyRef = useCallback((name: string) => {
    navigator.clipboard.writeText(`{{${name}}}`).catch(console.error)
  }, [])

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="variables-panel"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 300, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={transitions.fast}
          className={cn(
            'h-full flex flex-col shrink-0 overflow-hidden',
            'bg-frost',
            'border-l border-line',
          )}
        >
          {/* Header */}
          <div className="flex items-center gap-2 px-4 py-3 border-b border-line shrink-0">
            <Variable className="w-4 h-4 text-text-3" />
            <span className="flex-1 text-note font-semibold text-text">
              Variables
            </span>
            <IconButton size="sm" onClick={onClose} tooltip="Close panel">
              <X className="w-4 h-4" />
            </IconButton>
          </div>

          {/* Search */}
          <div className="px-3 py-2 border-b border-line shrink-0">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-text-3" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter variables..."
                className="pl-7 h-7 text-small"
              />
            </div>
          </div>

          {/* Variables list */}
          <div className="flex-1 overflow-y-auto min-h-0">
            {filteredVariables.length === 0 && !isAddingNew ? (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <Variable className="w-6 h-6 text-text-3 mb-2" />
                <p className="text-small text-text-3">
                  {variables.length === 0 ? 'No variables defined' : 'No matching variables'}
                </p>
                <p className="text-small text-text-3 mt-0.5">
                  {variables.length === 0
                    ? 'Add variables to share data between nodes'
                    : 'Try a different search term'}
                </p>
              </div>
            ) : (
              <>
                {filteredVariables.map((v) => (
                  <VariableRow
                    key={v.name}
                    variable={v}
                    isLive={isLive}
                    onUpdate={handleUpdateVariable}
                    onDelete={handleDeleteVariable}
                    onCopyRef={handleCopyRef}
                  />
                ))}
              </>
            )}

            {/* Add new variable form */}
            {isAddingNew && (
              <div className="px-3 py-3 border-b border-line bg-hover">
                <p className="text-small font-medium text-text-2 mb-2">
                  New variable
                </p>
                <div className="flex flex-col gap-2">
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Variable name"
                    className="h-7 text-small"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddVariable()
                      if (e.key === 'Escape') setIsAddingNew(false)
                    }}
                  />
                  <Select value={newType} onValueChange={(v) => setNewType(v as WorkflowVariable['type'])}>
                    <SelectTrigger className="h-7 text-small">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VARIABLE_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={newDefault}
                    onChange={(e) => setNewDefault(e.target.value)}
                    placeholder="Default value"
                    className="h-7 text-small"
                  />
                  <div className="flex items-center gap-1 justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsAddingNew(false)}
                      className="h-6 text-small px-2"
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleAddVariable}
                      disabled={!newName.trim()}
                      className="h-6 text-small px-2"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Built-in variables reference */}
          <div className="border-t border-line shrink-0">
            <button
              onClick={() => setIsBuiltInExpanded((prev) => !prev)}
              className={cn(
                'flex items-center gap-2 w-full px-3 py-2 text-left transition-colors',
                'hover:bg-hover',
              )}
            >
              {isBuiltInExpanded ? (
                <ChevronDown className="w-3 h-3 text-text-3" />
              ) : (
                <ChevronRight className="w-3 h-3 text-text-3" />
              )}
              <Info className="w-3 h-3 text-text-3" />
              <span className="text-small font-medium text-text-3">
                Built-in variables
              </span>
            </button>
            <AnimatePresence>
              {isBuiltInExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="overflow-hidden"
                >
                  <div className="px-3 pb-2 space-y-1.5">
                    {BUILT_IN_VARIABLES.map((bv) => (
                      <div
                        key={bv.name}
                        className="flex items-start gap-2 group cursor-pointer"
                        onClick={() => {
                          navigator.clipboard.writeText(bv.name).catch(console.error)
                        }}
                      >
                        <code className="text-small font-mono text-accent bg-clear px-1.5 py-0.5 rounded-check shrink-0">
                          {bv.name}
                        </code>
                        <span className="text-small text-text-3 leading-snug flex-1">
                          {bv.description}
                        </span>
                        <Copy className="w-3 h-3 text-text-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5" />
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Add variable button */}
          <div className="px-3 py-2 border-t border-line shrink-0">
            <Button
              variant="secondary"
              size="sm"
              className="w-full text-small"
              onClick={() => setIsAddingNew(true)}
              disabled={isAddingNew}
            >
              <Plus className="w-3.5 h-3.5" />
              Add variable
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default WorkflowVariablesPanel
