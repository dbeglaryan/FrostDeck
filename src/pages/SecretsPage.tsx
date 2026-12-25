// ---------------------------------------------------------------------------
// FrostDeck  -  Secrets Vault Page (Enhanced)
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { pageTransition, listItemVariants } from '@/design-system/animations'
import {
  GlassPanel,
  Button,
  Input,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from '@/components/ui'
import {
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Copy,
  KeyRound,
  Info,
  Search,
  Download,
  Upload,
  Shield,
  FileText,
  Link2,
  Clipboard,
  Pencil,
  X,
} from 'lucide-react'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type SecretTemplate = {
  label: string
  icon: React.ComponentType<{ className?: string }>
  defaultKey: string
  description: string
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SECRET_TEMPLATES: SecretTemplate[] = [
  {
    label: 'API key',
    icon: KeyRound,
    defaultKey: 'API_KEY',
    description: 'Generic API key for service authentication',
  },
  {
    label: 'Bearer token',
    icon: Shield,
    defaultKey: 'BEARER_TOKEN',
    description: 'OAuth bearer token for API authorization',
  },
  {
    label: 'Username/Password',
    icon: KeyRound,
    defaultKey: 'DB_USERNAME',
    description: 'Credential pair for service login',
  },
  {
    label: 'Connection string',
    icon: Link2,
    defaultKey: 'DATABASE_URL',
    description: 'Database or service connection URI',
  },
  {
    label: 'SSH key',
    icon: FileText,
    defaultKey: 'SSH_PRIVATE_KEY',
    description: 'SSH private key for server access',
  },
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getSecretStrength(value: string): {
  score: number
  label: string
  color: string
} {
  let score = 0
  if (value.length >= 8) score++
  if (value.length >= 16) score++
  if (value.length >= 32) score++
  if (/[A-Z]/.test(value)) score++
  if (/[a-z]/.test(value)) score++
  if (/[0-9]/.test(value)) score++
  if (/[^A-Za-z0-9]/.test(value)) score++

  if (score <= 2) return { score, label: 'Weak', color: 'var(--fr-danger)' }
  if (score <= 4) return { score, label: 'Fair', color: 'var(--fr-warn)' }
  if (score <= 5) return { score, label: 'Good', color: 'var(--fr-text-2)' }
  return { score, label: 'Strong', color: 'var(--fr-ok)' }
}

// ---------------------------------------------------------------------------
// Strength Indicator
// ---------------------------------------------------------------------------

function StrengthIndicator({ value }: { value: string }) {
  const strength = getSecretStrength(value)
  const maxSegments = 7

  return (
    <div className="flex items-center gap-2 mt-1.5">
      <div className="flex gap-0.5 flex-1">
        {Array.from({ length: maxSegments }, (_, i) => (
          <div
            key={i}
            className="h-1 flex-1 rounded-full transition-colors"
            style={{
              backgroundColor:
                i < strength.score
                  ? strength.color
                  : 'color-mix(in srgb, var(--fr-text) 6%, transparent)',
            }}
          />
        ))}
      </div>
      <span
        className="text-small font-medium"
        style={{ color: strength.color }}
      >
        {strength.label}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Secret Card
// ---------------------------------------------------------------------------

interface SecretCardProps {
  secretKey: string
  isRevealed: boolean
  revealedValue: string
  isEditing: boolean
  editValue: string
  onToggleReveal: () => void
  onCopyValue: () => void
  onCopyRef: () => void
  onEdit: () => void
  onCancelEdit: () => void
  onSaveEdit: () => void
  onEditValueChange: (val: string) => void
  onDelete: () => void
}

function SecretCard({
  secretKey,
  isRevealed,
  revealedValue,
  isEditing,
  editValue,
  onToggleReveal,
  onCopyValue,
  onCopyRef,
  onEdit,
  onCancelEdit,
  onSaveEdit,
  onEditValueChange,
  onDelete,
}: SecretCardProps) {
  return (
    <GlassPanel variant="tile" className="rounded-panel p-3.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        {/* Icon */}
        <KeyRound className="fr-icon text-text-2" />

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Header row */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-note font-mono font-semibold text-text">
              {secretKey}
            </span>
          </div>

          {/* Value display / editor */}
          {isEditing ? (
            <div className="flex items-center gap-2 mt-2">
              <Input
                type="password"
                value={editValue}
                onChange={(e) => onEditValueChange(e.target.value)}
                placeholder="New value"
                className="text-small h-7 flex-1"
                autoFocus
              />
              <Button
                variant="primary"
                size="sm"
                onClick={onSaveEdit}
                className="text-small h-7 px-2"
              >
                Save
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={onCancelEdit}
                className="text-small h-7 px-2"
              >
                Cancel
              </Button>
            </div>
          ) : (
            <div className="text-small text-text-3 font-mono mt-1">
              {isRevealed ? revealedValue : '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022'}
            </div>
          )}

          {/* Secret strength (only when revealed) */}
          {isRevealed && revealedValue && (
            <StrengthIndicator value={revealedValue} />
          )}

        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-0.5 shrink-0 lg:justify-start">
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={onToggleReveal}
                  aria-label={isRevealed ? `Hide ${secretKey} password` : `Show ${secretKey} password`}
                  aria-pressed={isRevealed}
                  className="p-1.5 rounded-small text-text-3 hover:text-text-2 hover:bg-hover transition-colors"
                >
                  {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{isRevealed ? 'Hide value' : 'Reveal value'}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={onCopyValue}
                  aria-label={`Copy ${secretKey} to clipboard`}
                  className="p-1.5 rounded-small text-text-3 hover:text-text-2 hover:bg-hover transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Copy value</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={onCopyRef}
                  aria-label={`Copy ${secretKey} reference to clipboard`}
                  className="p-1.5 rounded-small text-text-3 hover:text-text-2 hover:bg-hover transition-colors"
                >
                  <Clipboard className="w-3.5 h-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Copy reference: {'{{secrets.' + secretKey + '}}'}</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={onEdit}
                  aria-label={`Edit ${secretKey} value`}
                  className="p-1.5 rounded-small text-text-3 hover:text-text-2 hover:bg-hover transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Edit value</TooltipContent>
            </Tooltip>

            <Dialog>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DialogTrigger asChild>
                    <button
                      aria-label={`Delete ${secretKey}`}
                      className="p-1.5 rounded-small text-text-3 hover:text-danger hover:bg-hover transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </DialogTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">Delete</TooltipContent>
              </Tooltip>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete secret</DialogTitle>
                  <DialogDescription>
                    Are you sure you want to delete the secret "{secretKey}"?
                    This action cannot be undone.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="ghost" size="sm">Cancel</Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button variant="danger-final" size="sm" onClick={onDelete}>
                      Delete
                    </Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </TooltipProvider>
        </div>
      </div>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Add Secret Dialog (with templates and categories)
// ---------------------------------------------------------------------------

interface AddSecretDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (key: string, value: string) => void
}

function AddSecretDialog({ open, onOpenChange, onAdd }: AddSecretDialogProps) {
  const [newKey, setNewKey] = useState('')
  const [newValue, setNewValue] = useState('')
  const [showValue, setShowValue] = useState(false)

  const handleTemplateSelect = (template: SecretTemplate) => {
    setNewKey(template.defaultKey)
  }

  const handleSave = () => {
    if (!newKey.trim() || !newValue.trim()) return
    onAdd(newKey.trim(), newValue.trim())
    // Reset form
    setNewKey('')
    setNewValue('')
    setShowValue(false)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add secret</DialogTitle>
          <DialogDescription>
            Windows encrypts it for your user account. Use {'{{secrets.KEY_NAME}}'} in a step.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-3">
          {/* Quick add templates */}
          <div className="flex flex-col gap-1.5">
            <span className="text-small text-text-3 font-medium">
              Quick templates
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SECRET_TEMPLATES.map((template) => {
                const Icon = template.icon
                return (
                  <button
                    key={template.label}
                    onClick={() => handleTemplateSelect(template)}
                    className={`flex items-center gap-1.5 text-small px-2.5 py-1.5 rounded-small border transition-colors ${
                      newKey === template.defaultKey
                        ? 'bg-clear border-control text-accent'
                        : 'bg-hover border-edge text-text-3 hover:border-control hover:text-text-2'
                    }`}
                    title={template.description}
                  >
                    <Icon className="w-3 h-3" />
                    {template.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Key input */}
          <div>
            <label className="text-small text-text-3 mb-1 block">
              Key
            </label>
            <Input
              value={newKey}
              onChange={(e) => setNewKey(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
              placeholder="e.g. API_KEY"
              className="font-mono"
            />
          </div>

          {/* Value input with strength indicator */}
          <div>
            <label className="text-small text-text-3 mb-1 block">
              Value
            </label>
            <div className="relative">
              <Input
                type={showValue ? 'text' : 'password'}
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="Secret value"
                className="pr-8"
              />
              <button
                type="button"
                onClick={() => setShowValue(!showValue)}
                aria-label={showValue ? 'Hide password' : 'Show password'}
                aria-pressed={showValue}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-3 hover:text-text-2"
              >
                {showValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            {newValue && <StrengthIndicator value={newValue} />}
          </div>

        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">Cancel</Button>
          </DialogClose>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSave}
            disabled={!newKey.trim() || !newValue.trim()}
          >
            Save secret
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
  secretKeys,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  secretKeys: string[]
}) {
  const [activeTab, setActiveTab] = useState('export')
  const [importText, setImportText] = useState('')
  const [importFormat, setImportFormat] = useState<'json' | 'env'>('env')

  const handleExport = useCallback(async () => {
    try {
      const secrets: Record<string, string> = {}
      for (const key of secretKeys) {
        const value = (await window.api.secrets.get(key)) as string | null
        if (value !== null) {
          secrets[key] = value
        }
      }

      // Base64 only keeps the file in one line. It protects nothing, and the dialog says so.
      const exportData = {
        version: 1,
        exportedAt: new Date().toISOString(),
        count: Object.keys(secrets).length,
        data: btoa(JSON.stringify(secrets)),
      }

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `frostdeck-secrets-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Failed to export secrets:', err)
    }
  }, [secretKeys])

  const handleImport = useCallback(async () => {
    if (!importText.trim()) return
    try {
      if (importFormat === 'env') {
        // Parse .env format: KEY=value
        const lines = importText.split('\n').filter((l) => l.trim() && !l.startsWith('#'))
        for (const line of lines) {
          const eqIndex = line.indexOf('=')
          if (eqIndex === -1) continue
          const key = line.slice(0, eqIndex).trim()
          let value = line.slice(eqIndex + 1).trim()
          // Strip surrounding quotes
          if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1)
          }
          if (key && value) {
            await window.api.secrets.set(key, value)
          }
        }
      } else {
        // The file that Export writes
        const parsed = JSON.parse(importText)
        if (parsed.data) {
          const decoded = JSON.parse(atob(parsed.data))
          for (const [key, value] of Object.entries(decoded)) {
            if (typeof value === 'string') {
              await window.api.secrets.set(key, value)
            }
          }
        }
      }
      setImportText('')
      onOpenChange(false)
      // Trigger re-load by closing dialog
      window.location.reload()
    } catch (err) {
      console.error('Failed to import secrets:', err)
    }
  }, [importText, importFormat, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Import / export secrets</DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-3">
            <TabsTrigger value="export">Export</TabsTrigger>
            <TabsTrigger value="import">Import</TabsTrigger>
          </TabsList>

          <TabsContent value="export" className="border-0 bg-transparent p-0">
            <div className="flex flex-col gap-3">
              <p className="text-note text-text-2">
                Save all {secretKeys.length} secret(s) in one JSON file, to import on another computer.
              </p>
              <p className="text-note text-warn">
                The file is not encrypted. Anyone who opens it can read your secrets. Delete it after
                you imported it.
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={handleExport}
                disabled={secretKeys.length === 0}
              >
                <Download className="w-3.5 h-3.5" />
                Export {secretKeys.length} secret{secretKeys.length !== 1 ? 's' : ''}
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="import" className="border-0 bg-transparent p-0">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="text-small text-text-3">Format:</span>
                <Select value={importFormat} onValueChange={(v) => setImportFormat(v as 'json' | 'env')}>
                  <SelectTrigger className="h-7 text-small w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="env">.env file format</SelectItem>
                    <SelectItem value="json">FrostDeck file</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={
                  importFormat === 'env'
                    ? 'API_KEY=sk-abc123\nDATABASE_URL=postgres://...\n# Comments are ignored'
                    : '{ "version": 1, "data": "..." }'
                }
                className="w-full h-32 rounded-control px-3 py-2 bg-clear border border-control text-note text-text font-mono resize-none focus:border-accent"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={handleImport}
                disabled={!importText.trim()}
              >
                <Upload className="w-3.5 h-3.5" />
                Import secrets
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function SecretsPage() {
  const [secretKeys, setSecretKeys] = useState<string[]>([])
  const [revealedValues, setRevealedValues] = useState<Record<string, string>>({})
  const [showingKeys, setShowingKeys] = useState<Set<string>>(new Set())
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isImportExportOpen, setIsImportExportOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const loadSecrets = useCallback(async () => {
    try {
      const keys = (await window.api.secrets.list()) as string[]
      setSecretKeys(keys)

    } catch (err) {
      console.error('Failed to load secrets:', err)
    }
  }, [])

  useEffect(() => {
    loadSecrets()
  }, [loadSecrets])

  const handleAdd = useCallback(
    async (key: string, value: string) => {
      try {
        await window.api.secrets.set(key, value)
        loadSecrets()
      } catch (err) {
        console.error('Failed to add secret:', err)
      }
    },
    [loadSecrets],
  )

  const handleDelete = useCallback(
    async (key: string) => {
      try {
        await window.api.secrets.delete(key)
        setShowingKeys((prev) => {
          const next = new Set(prev)
          next.delete(key)
          return next
        })
        setRevealedValues((prev) => {
          const next = { ...prev }
          delete next[key]
          return next
        })
        loadSecrets()
      } catch (err) {
        console.error('Failed to delete secret:', err)
      }
    },
    [loadSecrets],
  )

  const handleToggleShow = useCallback(
    async (key: string) => {
      if (showingKeys.has(key)) {
        setShowingKeys((prev) => {
          const next = new Set(prev)
          next.delete(key)
          return next
        })
        return
      }

      try {
        const value = (await window.api.secrets.get(key)) as string | null
        if (value !== null) {
          setRevealedValues((prev) => ({ ...prev, [key]: value }))
          setShowingKeys((prev) => new Set(prev).add(key))

          // Auto-hide after 10 seconds
          setTimeout(() => {
            setShowingKeys((prev) => {
              const next = new Set(prev)
              next.delete(key)
              return next
            })
          }, 10_000)
        }
      } catch (err) {
        console.error('Failed to reveal secret:', err)
      }
    },
    [showingKeys],
  )

  const handleCopyValue = useCallback(async (key: string) => {
    try {
      const value = (await window.api.secrets.get(key)) as string | null
      if (value !== null) {
        await navigator.clipboard.writeText(value)
      }
    } catch (err) {
      console.error('Failed to copy secret:', err)
    }
  }, [])

  const handleCopyRef = useCallback(async (key: string) => {
    try {
      await navigator.clipboard.writeText(`{{secrets.${key}}}`)
    } catch (err) {
      console.error('Failed to copy reference:', err)
    }
  }, [])

  const handleUpdate = useCallback(
    async (key: string) => {
      if (!editValue.trim()) return
      try {
        await window.api.secrets.set(key, editValue.trim())
        setEditingKey(null)
        setEditValue('')
      } catch (err) {
        console.error('Failed to update secret:', err)
      }
    },
    [editValue],
  )

  const filteredKeys = useMemo(
    () => secretKeys.filter((key) => key.toLowerCase().includes(searchQuery.trim().toLowerCase())),
    [secretKeys, searchQuery],
  )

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
            Secrets vault
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            Passwords and keys for your workflows
            {secretKeys.length > 0 && `. ${secretKeys.length} saved`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsImportExportOpen(true)}
          >
            <Download className="w-3.5 h-3.5" />
            Import/Export
          </Button>
          <Button variant="primary" size="sm" onClick={() => setIsAddOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Add secret
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-7 pb-6">
        <div>
          {/* Usage hint */}
          <GlassPanel variant="tile" className="rounded-panel p-4 mb-4">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-note text-text-2">
                  Use{' '}
                  <code className="px-1 py-0.5 rounded-check bg-hover text-accent text-small font-mono">
                    {'{{secrets.KEY_NAME}}'}
                  </code>{' '}
                  in any step to use a secret. Windows encrypts the values for your user account. What you
                  type straight into a step is saved as plain text, so keep passwords and keys here.
                </p>
              </div>
            </div>
          </GlassPanel>

              {/* Search and filter bar */}
              {secretKeys.length > 0 && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center mb-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-3" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by name..."
                      className="pl-6"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-3 hover:text-text-2"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Secret list */}
              {filteredKeys.length === 0 && secretKeys.length === 0 ? (
                <GlassPanel variant="tile" className="rounded-panel p-8 text-center">
                  <KeyRound className="w-10 h-10 mx-auto text-text-3 mb-3 opacity-40" />
                  <p className="text-note text-text-3">
                    No secrets stored yet
                  </p>
                  <p className="text-small text-text-3 mt-1 mb-3">
                    Add your first secret, or import a .env file.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <Button size="sm" onClick={() => setIsAddOpen(true)}>
                      <Plus className="w-3.5 h-3.5" />
                      Add secret
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setIsImportExportOpen(true)}>
                      <Upload className="w-3.5 h-3.5" />
                      Import
                    </Button>
                  </div>
                </GlassPanel>
              ) : filteredKeys.length === 0 ? (
                <GlassPanel variant="tile" className="rounded-panel p-6 text-center">
                  <Search className="w-8 h-8 mx-auto text-text-3 mb-2 opacity-40" />
                  <p className="text-note text-text-3">
                    No secrets match your search
                  </p>
                  <button
                    onClick={() => {
                      setSearchQuery('')
                    }}
                    className="text-small text-accent hover:underline mt-1"
                  >
                    Clear search
                  </button>
                </GlassPanel>
              ) : (
                <motion.div
                  initial="initial"
                  animate="animate"
                  className="flex flex-col gap-2"
                >
                  <AnimatePresence>
                    {filteredKeys.map((key) => (
                      <motion.div key={key} variants={listItemVariants}>
                        <SecretCard
                          secretKey={key}
                          isRevealed={showingKeys.has(key)}
                          revealedValue={revealedValues[key] ?? ''}
                          isEditing={editingKey === key}
                          editValue={editValue}
                          onToggleReveal={() => handleToggleShow(key)}
                          onCopyValue={() => handleCopyValue(key)}
                          onCopyRef={() => handleCopyRef(key)}
                          onEdit={() => {
                            setEditingKey(key)
                            setEditValue('')
                          }}
                          onCancelEdit={() => {
                            setEditingKey(null)
                            setEditValue('')
                          }}
                          onSaveEdit={() => handleUpdate(key)}
                          onEditValueChange={setEditValue}
                          onDelete={() => handleDelete(key)}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </motion.div>
              )}
        </div>
      </div>

      {/* Dialogs */}
      <AddSecretDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        onAdd={handleAdd}
      />
      <ImportExportDialog
        open={isImportExportOpen}
        onOpenChange={setIsImportExportOpen}
        secretKeys={secretKeys}
      />
    </motion.div>
  )
}
