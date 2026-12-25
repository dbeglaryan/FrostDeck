// ---------------------------------------------------------------------------
// FrostDeck  -  Variables Page (Enhanced)
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus,
  Pencil,
  Trash2,
  Variable as VariableIcon,
  Lock,
  Search,
  Copy,
  Check,
  Download,
  Upload,
  List,
  LayoutGrid,
  Filter,
  Clock,
  ArrowUpDown,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Hash,
  Type,
  ToggleLeft,
  FileJson,
  Braces,
  AlertTriangle,
} from 'lucide-react'
import {
  pageTransition,
  listItemVariants,
} from '@/design-system/animations'
import {
  GlassPanel,
  Button,
  Input,
  Textarea,
  Badge,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Switch,
  Checkbox,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui'
import {
  useVariableStore,
  builtInVariables,
  type Variable,
} from '@/stores/variableStore'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TYPE_ICONS: Record<Variable['type'], React.ElementType> = {
  string: Type,
  number: Hash,
  boolean: ToggleLeft,
}

// The kinds are told apart by their icon and word, not by colour.
const typeColor = { bg: 'transparent', text: 'var(--fr-text-2)', border: 'var(--fr-edge)' }
const TYPE_COLORS: Record<Variable['type'], typeof typeColor> = {
  string: typeColor,
  number: typeColor,
  boolean: typeColor,
}

type SortField = 'name' | 'type' | 'updatedAt' | 'createdAt'
type SortDir = 'asc' | 'desc'
type ViewMode = 'list' | 'grid' | 'json'

// ---------------------------------------------------------------------------
// Variable Dialog (Add / Edit) — Enhanced
// ---------------------------------------------------------------------------

interface VariableDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  variable?: Variable | null
}

function VariableDialog({ open, onOpenChange, variable }: VariableDialogProps) {
  const addVariable = useVariableStore((s) => s.addVariable)
  const updateVariable = useVariableStore((s) => s.updateVariable)

  const [name, setName] = useState(variable?.name ?? '')
  const [value, setValue] = useState(variable?.value ?? '')
  const [type, setType] = useState<Variable['type']>(variable?.type ?? 'string')
  const [description, setDescription] = useState(variable?.description ?? '')

  const isEdit = !!variable

  // Validation
  const nameError = useMemo(() => {
    if (!name.trim()) return null
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name.trim()))
      return 'Must start with letter or underscore, alphanumeric only'
    return null
  }, [name])

  const valuePreview = useMemo(() => {
    if (type === 'boolean') return value === 'true' ? 'true' : 'false'
    if (type === 'number') {
      const n = Number(value)
      return isNaN(n) ? '(invalid number)' : n.toLocaleString()
    }
    return value || '(empty string)'
  }, [type, value])

  const handleSave = () => {
    if (!name.trim() || nameError) return
    if (isEdit) {
      updateVariable(variable.id, {
        name: name.trim(),
        value,
        type,
        description: description.trim(),
      })
    } else {
      addVariable({
        name: name.trim(),
        value,
        type,
        description: description.trim(),
      })
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit variable' : 'Add variable'}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-4">
          <div className="flex flex-col gap-1.5">
            <Input
              label="Name"
              placeholder="my_variable"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {nameError && (
              <p className="text-small text-danger flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                {nameError}
              </p>
            )}
            {name.trim() && !nameError && (
              <p className="text-small text-text-3 font-mono">
                Reference as: {'{{'}
                {name.trim()}
                {'}}'}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-note font-medium text-text-2">
              Type
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['string', 'number', 'boolean'] as const).map((t) => {
                const Icon = TYPE_ICONS[t]
                const colors = TYPE_COLORS[t]
                const active = type === t
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setType(t)
                      if (t === 'boolean' && value !== 'true' && value !== 'false')
                        setValue('false')
                    }}
                    className={`
                      flex items-center justify-center gap-1.5 px-3 py-2 rounded-small text-small font-medium
                      border transition-all cursor-pointer
 ${
                        active
                          ? `bg-[${colors.bg}] text-[${colors.text}] border-[${colors.border}]`
                          : 'bg-transparent text-text-3 border-edge hover:border-control'
                      }
                    `}
                    style={
                      active
                        ? {
                            backgroundColor: colors.bg,
                            color: colors.text,
                            borderColor: colors.border,
                          }
                        : undefined
                    }
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t}
                  </button>
                )
              })}
            </div>
          </div>

          {type === 'boolean' ? (
            <div className="flex items-center justify-between px-3 py-3 rounded-small bg-frost border border-edge">
              <span className="text-note text-text-2">
                Value
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`text-small font-mono ${value === 'true' ? 'text-ok' : 'text-text-3'}`}
                >
                  {value === 'true' ? 'true' : 'false'}
                </span>
                <Switch
                  checked={value === 'true'}
                  onCheckedChange={(v) => setValue(v ? 'true' : 'false')}
                />
              </div>
            </div>
          ) : type === 'number' ? (
            <Input
              label="Value"
              type="number"
              placeholder="0"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          ) : (
            <Textarea
              label="Value"
              placeholder="Enter value... Supports multi-line text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="min-h-[80px] font-mono text-small"
              autoResize
            />
          )}

          <Textarea
            label="Description (optional)"
            placeholder="What this variable is used for..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-[50px]"
          />

          {/* Usage preview */}
          <div className="rounded-small bg-frost border border-edge px-3 py-2">
            <p className="text-small text-text-3 mb-1">
              Preview
            </p>
            <p className="text-small font-mono text-text-2">
              {'{{'}
              {name.trim() || '...'}
              {'}}'} = {valuePreview}
            </p>
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </DialogClose>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!name.trim() || !!nameError}
          >
            {isEdit ? 'Save changes' : 'Add variable'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Import/Export Dialog
// ---------------------------------------------------------------------------

function ImportExportDialog({
  open,
  onOpenChange,
  variables,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  variables: Variable[]
}) {
  const addVariable = useVariableStore((s) => s.addVariable)
  const [mode, setMode] = useState<'export' | 'import'>('export')
  const [importText, setImportText] = useState('')
  const [importError, setImportError] = useState('')
  const [importCount, setImportCount] = useState(0)

  const exportJson = useMemo(
    () =>
      JSON.stringify(
        variables.map((v) => ({
          name: v.name,
          value: v.value,
          type: v.type,
          description: v.description,
        })),
        null,
        2
      ),
    [variables]
  )

  const handleImport = () => {
    try {
      const parsed = JSON.parse(importText)
      if (!Array.isArray(parsed)) {
        setImportError('JSON must be an array of variables')
        return
      }
      let count = 0
      for (const item of parsed) {
        if (
          typeof item === 'object' &&
          item !== null &&
          typeof item.name === 'string'
        ) {
          addVariable({
            name: item.name,
            value: String(item.value ?? ''),
            type: ['string', 'number', 'boolean'].includes(item.type)
              ? item.type
              : 'string',
            description: String(item.description ?? ''),
          })
          count++
        }
      }
      setImportCount(count)
      setImportError('')
      if (count > 0) {
        setTimeout(() => onOpenChange(false), 1000)
      }
    } catch {
      setImportError('Invalid JSON format')
    }
  }

  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportJson)
    } catch {}
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Import / export variables</DialogTitle>
        </DialogHeader>

        <Tabs
          value={mode}
          onValueChange={(v) => setMode(v as 'export' | 'import')}
        >
          <TabsList className="w-full">
            <TabsTrigger value="export" className="flex-1">
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Export
            </TabsTrigger>
            <TabsTrigger value="import" className="flex-1">
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              Import
            </TabsTrigger>
          </TabsList>

          <TabsContent value="export" className="mt-4">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-note text-text-3">
                  {variables.length} variable{variables.length !== 1 ? 's' : ''}
                </span>
                <Button variant="secondary" size="sm" onClick={handleCopyExport}>
                  <Copy className="w-3.5 h-3.5" />
                  Copy JSON
                </Button>
              </div>
              <pre className="text-small font-mono bg-press border border-edge rounded-small px-3 py-2 max-h-[300px] overflow-auto text-text-2">
                {exportJson}
              </pre>
            </div>
          </TabsContent>

          <TabsContent value="import" className="mt-4">
            <div className="flex flex-col gap-3">
              <p className="text-note text-text-3">
                Paste a JSON array of variables to import.
              </p>
              <Textarea
                placeholder='[{ "name": "api_key", "value": "...", "type": "string", "description": "..." }]'
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value)
                  setImportError('')
                  setImportCount(0)
                }}
                className="min-h-[150px] font-mono text-small"
              />
              {importError && (
                <p className="text-small text-danger flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {importError}
                </p>
              )}
              {importCount > 0 && (
                <p className="text-small text-ok flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  Imported {importCount} variable
                  {importCount !== 1 ? 's' : ''} successfully!
                </p>
              )}
              <Button
                size="sm"
                onClick={handleImport}
                disabled={!importText.trim()}
              >
                <Upload className="w-3.5 h-3.5" />
                Import variables
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Delete Confirmation Dialog
// ---------------------------------------------------------------------------

function DeleteDialog({
  open,
  onOpenChange,
  onConfirm,
  name,
  count,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  name: string
  count?: number
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            Delete variable{count && count > 1 ? 's' : ''}
          </DialogTitle>
        </DialogHeader>
        <p className="text-note text-text-2 py-2">
          {count && count > 1 ? (
            <>
              Are you sure you want to delete{' '}
              <strong className="text-text">
                {count} variables
              </strong>
              ? This action cannot be undone.
            </>
          ) : (
            <>
              Are you sure you want to delete{' '}
              <strong className="text-text">
                {name}
              </strong>
              ? This action cannot be undone.
            </>
          )}
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </DialogClose>
          <Button variant="danger-final" size="sm" onClick={onConfirm}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Copy Button
// ---------------------------------------------------------------------------

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={handleCopy}>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-ok" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{copied ? 'Copied!' : 'Copy reference'}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

// ---------------------------------------------------------------------------
// Variable Card (grid view)
// ---------------------------------------------------------------------------

function VariableCard({
  variable,
  selected,
  onSelect,
  onEdit,
  onDelete,
}: {
  variable: Variable
  selected: boolean
  onSelect: (id: string) => void
  onEdit: (v: Variable) => void
  onDelete: (v: Variable) => void
}) {
  const [showValue, setShowValue] = useState(true)
  const Icon = TYPE_ICONS[variable.type]
  const colors = TYPE_COLORS[variable.type]

  return (
    <GlassPanel
      variant="tile"
      className={`rounded-control p-4 flex flex-col gap-3 cursor-pointer transition-all ${
        selected
          ? 'ring-1 ring-control bg-clear'
          : 'hover:bg-hover'
      }`}
      onClick={() => onSelect(variable.id)}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-small shrink-0"
            style={{
              backgroundColor: colors.bg,
              border: `1px solid ${colors.border}`,
            }}
          >
            <Icon className="h-3.5 w-3.5" style={{ color: colors.text }} />
          </div>
          <span className="text-note font-semibold text-text font-mono truncate">
            {variable.name}
          </span>
        </div>
        <Badge
          className="shrink-0 text-small"
          style={{
            backgroundColor: colors.bg,
            color: colors.text,
            borderColor: colors.border,
          }}
        >
          {variable.type}
        </Badge>
      </div>

      {/* Value */}
      <div className="flex items-center gap-1.5 min-w-0">
        <code className="text-small text-text-2 font-mono bg-clear px-2 py-1 rounded-check flex-1 truncate">
          {showValue ? variable.value || '(empty)' : '••••••••'}
        </code>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setShowValue(!showValue)
          }}
          className="text-text-3 hover:text-text-2 transition-colors shrink-0"
        >
          {showValue ? (
            <EyeOff className="w-3 h-3" />
          ) : (
            <Eye className="w-3 h-3" />
          )}
        </button>
      </div>

      {/* Description */}
      {variable.description && (
        <p className="text-small text-text-3 line-clamp-2">
          {variable.description}
        </p>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between pt-1 border-t border-line">
        <span className="text-small text-text-3 flex items-center gap-1">
          <Clock className="w-2.5 h-2.5" />
          {new Date(variable.updatedAt).toLocaleDateString()}
        </span>
        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          <CopyButton text={`{{${variable.name}}}`} />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onEdit(variable)}
          >
            <Pencil className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(variable)}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Variable Row (list view)
// ---------------------------------------------------------------------------

function VariableRow({
  variable,
  selected,
  onSelect,
  onEdit,
  onDelete,
}: {
  variable: Variable
  selected: boolean
  onSelect: (id: string) => void
  onEdit: (v: Variable) => void
  onDelete: (v: Variable) => void
}) {
  const [showValue, setShowValue] = useState(true)
  const Icon = TYPE_ICONS[variable.type]
  const colors = TYPE_COLORS[variable.type]

  return (
    <GlassPanel
      variant="tile"
      className={`rounded-control p-4 mb-2 transition-all ${
        selected
          ? 'ring-1 ring-control bg-clear'
          : ''
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Checkbox
            checked={selected}
            onCheckedChange={() => onSelect(variable.id)}
          />
          <div
            className="flex h-8 w-8 items-center justify-center rounded-small shrink-0"
            style={{
              backgroundColor: colors.bg,
              border: `1px solid ${colors.border}`,
            }}
          >
            <Icon className="h-4 w-4" style={{ color: colors.text }} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-note font-semibold text-text font-mono">
                {variable.name}
              </span>
              <Badge
                className="text-small"
                style={{
                  backgroundColor: colors.bg,
                  color: colors.text,
                  borderColor: colors.border,
                }}
              >
                {variable.type}
              </Badge>
            </div>
            {variable.description && (
              <p className="text-small text-text-3 mt-0.5 truncate">
                {variable.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <code className="text-note text-text-2 font-mono bg-clear px-2 py-0.5 rounded-check max-w-[200px] truncate">
              {showValue ? variable.value || '(empty)' : '••••••••'}
            </code>
            <button
              type="button"
              onClick={() => setShowValue(!showValue)}
              className="text-text-3 hover:text-text-2 transition-colors"
            >
              {showValue ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <CopyButton text={`{{${variable.name}}}`} />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onEdit(variable)}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(variable)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Stats Bar
// ---------------------------------------------------------------------------

function StatsBar({ variables }: { variables: Variable[] }) {
  const byType = useMemo(() => {
    const counts = { string: 0, number: 0, boolean: 0 }
    variables.forEach((v) => {
      if (v.type in counts) counts[v.type]++
    })
    return counts
  }, [variables])

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 rounded-small bg-frost border border-edge">
      <div className="flex items-center gap-1.5">
        <VariableIcon className="w-3.5 h-3.5 text-text-3" />
        <span className="text-small text-text-2">
          <strong>{variables.length}</strong> total
        </span>
      </div>
      <div className="hidden sm:block h-3 w-px bg-line" />
      {(['string', 'number', 'boolean'] as const).map((t) => {
        const colors = TYPE_COLORS[t]
        return (
          <div key={t} className="flex items-center gap-1">
            <div
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: colors.text }}
            />
            <span className="text-small text-text-3">
              {byType[t]} {t}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// JSON View
// ---------------------------------------------------------------------------

function JsonView({ variables }: { variables: Variable[] }) {
  const json = useMemo(() => {
    const obj: Record<string, unknown> = {}
    variables.forEach((v) => {
      if (v.type === 'number') obj[v.name] = Number(v.value) || 0
      else if (v.type === 'boolean') obj[v.name] = v.value === 'true'
      else obj[v.name] = v.value
    })
    return JSON.stringify(obj, null, 2)
  }, [variables])

  const [copied, setCopied] = useState(false)

  return (
    <div className="relative">
      <div className="absolute top-2 right-2 z-10">
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(json)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          {copied ? (
            <Check className="w-3 h-3" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre className="text-small font-mono bg-press border border-edge rounded-control px-4 py-3 overflow-auto max-h-[60vh] text-text-2">
        {json}
      </pre>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Variables Page (main)
// ---------------------------------------------------------------------------

export default function VariablesPage() {
  const variables = useVariableStore((s) => s.variables)
  const deleteVariable = useVariableStore((s) => s.deleteVariable)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingVariable, setEditingVariable] = useState<Variable | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Variable | null>(null)
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [typeFilter, setTypeFilter] = useState<Variable['type'] | 'all'>('all')
  const [sortField, setSortField] = useState<SortField>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [importExportOpen, setImportExportOpen] = useState(false)
  const [showBuiltIn, setShowBuiltIn] = useState(false)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  // Filter & sort
  const filtered = useMemo(() => {
    let result = [...variables]
    if (search) {
      const q = search.toLowerCase()
      result = result.filter(
        (v) =>
          v.name.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.value.toLowerCase().includes(q)
      )
    }
    if (typeFilter !== 'all') {
      result = result.filter((v) => v.type === typeFilter)
    }
    result.sort((a, b) => {
      let cmp = 0
      if (sortField === 'name') cmp = a.name.localeCompare(b.name)
      else if (sortField === 'type') cmp = a.type.localeCompare(b.type)
      else if (sortField === 'updatedAt')
        cmp =
          new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
      else if (sortField === 'createdAt')
        cmp =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      return sortDir === 'asc' ? cmp : -cmp
    })
    return result
  }, [variables, search, typeFilter, sortField, sortDir])

  const handleEdit = (variable: Variable) => {
    setEditingVariable(variable)
    setDialogOpen(true)
  }

  const handleAdd = () => {
    setEditingVariable(null)
    setDialogOpen(true)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      deleteVariable(deleteTarget.id)
      setDeleteTarget(null)
      selectedIds.delete(deleteTarget.id)
      setSelectedIds(new Set(selectedIds))
    }
  }

  const toggleSelect = useCallback(
    (id: string) => {
      const next = new Set(selectedIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      setSelectedIds(next)
    },
    [selectedIds]
  )

  const selectAll = () => {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filtered.map((v) => v.id)))
    }
  }

  const handleBulkDelete = () => {
    selectedIds.forEach((id) => deleteVariable(id))
    setSelectedIds(new Set())
    setBulkDeleteOpen(false)
  }

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDir('asc')
    }
  }

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      {/* Header */}
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-hero">
            Variables
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            Manage global variables for use across tiles and workflows
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setImportExportOpen(true)}
          >
            <FileJson className="h-4 w-4" />
            Import/Export
          </Button>
          <Button size="sm" onClick={handleAdd}>
            <Plus className="h-4 w-4" />
            Add variable
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-7 pb-6">
        <div>
          {/* Stats */}
          {variables.length > 0 && <StatsBar variables={variables} />}

          {/* Toolbar */}
          {variables.length > 0 && (
            <div className="flex flex-col gap-3 mt-4 mb-4 md:flex-row md:items-center">
              {/* Search */}
              <div className="w-full md:flex-1 md:max-w-xs">
                <Input
                  placeholder="Search variables..."
                  prefix={<Search className="h-4 w-4" />}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              {/* Type filter */}
              <Select
                value={typeFilter}
                onValueChange={(v) =>
                  setTypeFilter(v as Variable['type'] | 'all')
                }
              >
                <SelectTrigger className="w-full md:w-[150px] h-9">
                  <Filter className="w-3.5 h-3.5 mr-1.5 text-text-3" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="string">String</SelectItem>
                  <SelectItem value="number">Number</SelectItem>
                  <SelectItem value="boolean">Boolean</SelectItem>
                </SelectContent>
              </Select>

              {/* Sort */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="sm">
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    Sort
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => toggleSort('name')}>
                    Name{' '}
                    {sortField === 'name'
                      ? sortDir === 'asc'
                        ? '\u2191'
                        : '\u2193'
                      : ''}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => toggleSort('type')}>
                    Type{' '}
                    {sortField === 'type'
                      ? sortDir === 'asc'
                        ? '\u2191'
                        : '\u2193'
                      : ''}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => toggleSort('updatedAt')}>
                    Last updated{' '}
                    {sortField === 'updatedAt'
                      ? sortDir === 'asc'
                        ? '\u2191'
                        : '\u2193'
                      : ''}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => toggleSort('createdAt')}>
                    Created{' '}
                    {sortField === 'createdAt'
                      ? sortDir === 'asc'
                        ? '\u2191'
                        : '\u2193'
                      : ''}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* View mode */}
              <div className="flex items-center border border-edge rounded-small overflow-hidden">
                {(
                  [
                    { mode: 'list', icon: List },
                    { mode: 'grid', icon: LayoutGrid },
                    { mode: 'json', icon: Braces },
                  ] as const
                ).map(({ mode, icon: ModeIcon }) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`p-1.5 transition-colors ${
                      viewMode === mode
                        ? 'bg-clear text-accent'
                        : 'text-text-3 hover:text-text-2'
                    }`}
                  >
                    <ModeIcon className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bulk actions */}
          <AnimatePresence>
            {selectedIds.size > 0 && viewMode === 'list' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-3"
              >
                <div className="flex items-center gap-3 px-4 py-2 rounded-small bg-clear border border-control">
                  <Checkbox
                    checked={selectedIds.size === filtered.length}
                    onCheckedChange={selectAll}
                    label={`${selectedIds.size} selected`}
                  />
                  <div className="flex-1" />
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setBulkDeleteOpen(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete selected
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Variable List */}
          {viewMode === 'list' && filtered.length > 0 && (
            <motion.div
              initial="initial"
              animate="animate"
            >
              {filtered.map((variable) => (
                <motion.div key={variable.id} variants={listItemVariants}>
                  <VariableRow
                    variable={variable}
                    selected={selectedIds.has(variable.id)}
                    onSelect={toggleSelect}
                    onEdit={handleEdit}
                    onDelete={setDeleteTarget}
                  />
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* Variable Grid */}
          {viewMode === 'grid' && filtered.length > 0 && (
            <motion.div
              initial="initial"
              animate="animate"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3"
            >
              {filtered.map((variable) => (
                <motion.div key={variable.id} variants={listItemVariants}>
                  <VariableCard
                    variable={variable}
                    selected={selectedIds.has(variable.id)}
                    onSelect={toggleSelect}
                    onEdit={handleEdit}
                    onDelete={setDeleteTarget}
                  />
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* JSON View */}
          {viewMode === 'json' && filtered.length > 0 && (
            <JsonView variables={filtered} />
          )}

          {/* No search results */}
          {variables.length > 0 && filtered.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-note text-text-3">
                No matching variables found.
              </p>
            </div>
          )}

          {/* Empty state */}
          {variables.length === 0 && (
            <GlassPanel
              variant="tile"
              className="rounded-panel p-10 mt-4 flex flex-col items-center justify-center text-center"
            >
              <VariableIcon className="fr-icon mb-3 text-text-2" />
              <h3 className="text-body font-semibold text-text mb-1">
                No variables yet
              </h3>
              <p className="text-note text-text-3 mb-4 max-w-sm">
                Create global variables to store values that can be referenced
                across your tiles and workflows using {'{{variableName}}'}{' '}
                syntax.
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={handleAdd}>
                  <Plus className="h-4 w-4" />
                  Add variable
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setImportExportOpen(true)}
                >
                  <Upload className="h-4 w-4" />
                  Import
                </Button>
              </div>
            </GlassPanel>
          )}

          {/* Built-in variables section */}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setShowBuiltIn(!showBuiltIn)}
              className="flex flex-wrap items-center gap-2 mb-3 cursor-pointer group"
            >
              {showBuiltIn ? (
                <ChevronDown className="h-3.5 w-3.5 text-text-3" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-text-3" />
              )}
              <Lock className="h-3.5 w-3.5 text-text-3" />
              <span className="text-note font-semibold text-text-3 group-hover:text-text-2 transition-colors">
                Built-in variables ({builtInVariables.length})
              </span>
            </button>
            <AnimatePresence>
              {showBuiltIn && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <motion.div
                    initial="initial"
                    animate="animate"
                  >
                    {builtInVariables.map((bv) => (
                      <motion.div key={bv.name} variants={listItemVariants}>
                        <GlassPanel
                          variant="tile"
                          className="rounded-control p-3 mb-2 opacity-60"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-small bg-over">
                                <Lock className="h-3.5 w-3.5 text-text-3" />
                              </div>
                              <div>
                                <span className="text-note font-semibold text-text-2 font-mono">
                                  {bv.name}
                                </span>
                                <p className="text-small text-text-3">
                                  {bv.description}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <code className="text-small text-text-3 font-mono bg-clear px-2 py-0.5 rounded-small">
                                {bv.getValue()}
                              </code>
                              <CopyButton text={bv.name} />
                            </div>
                          </div>
                        </GlassPanel>
                      </motion.div>
                    ))}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Dialogs */}
      <VariableDialog
        // A new form each time, filled with what is being edited
        key={`${dialogOpen}-${editingVariable?.id ?? 'new'}`}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open)
          if (!open) setEditingVariable(null)
        }}
        variable={editingVariable}
      />
      <DeleteDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        onConfirm={handleDelete}
        name={deleteTarget?.name ?? ''}
      />
      <DeleteDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        onConfirm={handleBulkDelete}
        name=""
        count={selectedIds.size}
      />
      <ImportExportDialog
        open={importExportOpen}
        onOpenChange={setImportExportOpen}
        variables={variables}
      />
    </motion.div>
  )
}
