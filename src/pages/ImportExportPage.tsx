// ---------------------------------------------------------------------------
// FrostDeck  -  Import / Export Page
// ---------------------------------------------------------------------------

import { useState, useCallback, useMemo, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  Download,
  Upload,
  FileUp,
  FileDown,
  AlertTriangle,
  Package,
  LayoutGrid,
  GitBranch,
  Settings,
  Variable,
  Code2,
  Webhook,
  Clock,
  ChevronRight,
  Loader2,
  Key,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { pageTransition, listItemVariants, transitions } from '@/design-system/animations'
import { GlassPanel } from '@/components/ui/GlassPanel'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { useToast } from '@/components/ui/Toast'
import { usePageStore } from '@/stores/pageStore'
import { useTileStore } from '@/stores/tileStore'
import { useSettingsStore } from '@/stores/settingsStore'
import type { Page, Tile, AppSettings, ScheduledTask, Snippet, Variable as GlobalVariable, Webhook as WebhookData } from '@/types'
import type { Workflow } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// FrostDeck File Format
// ---------------------------------------------------------------------------

interface FrostDeckFile {
  version: string
  exportedAt: string
  appVersion: string
  data: {
    pages?: Page[]
    tiles?: Record<string, Tile[]>
    workflows?: Workflow[]
    settings?: Partial<AppSettings>
    variables?: GlobalVariable[]
    snippets?: Snippet[]
    webhooks?: WebhookData[]
    schedules?: ScheduledTask[]
  }
}

// ---------------------------------------------------------------------------
// Export Categories
// ---------------------------------------------------------------------------

interface ExportCategory {
  key: string
  label: string
  icon: React.ElementType
  available: boolean
}

const EXPORT_CATEGORIES: ExportCategory[] = [
  { key: 'pages', label: 'Pages & tiles', icon: LayoutGrid, available: true },
  { key: 'workflows', label: 'Workflows', icon: GitBranch, available: true },
  { key: 'settings', label: 'Settings', icon: Settings, available: true },
  { key: 'variables', label: 'Variables', icon: Variable, available: true },
  { key: 'snippets', label: 'Snippets', icon: Code2, available: true },
  { key: 'webhooks', label: 'Webhooks', icon: Webhook, available: true },
  { key: 'schedules', label: 'Schedules', icon: Clock, available: true },
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function validateFrostDeckFile(data: unknown): data is FrostDeckFile {
  if (!data || typeof data !== 'object') return false
  const obj = data as Record<string, unknown>
  if (typeof obj.version !== 'string') return false
  if (typeof obj.exportedAt !== 'string') return false
  if (!obj.data || typeof obj.data !== 'object') return false
  return true
}

function countItems(file: FrostDeckFile): Record<string, number> {
  const counts: Record<string, number> = {}
  const d = file.data
  if (d.pages) counts.pages = d.pages.length
  if (d.tiles) {
    counts.tiles = Object.values(d.tiles).reduce((sum, arr) => sum + arr.length, 0)
  }
  if (d.workflows) counts.workflows = d.workflows.length
  if (d.settings) counts.settings = Object.keys(d.settings).length
  if (d.variables) counts.variables = d.variables.length
  if (d.snippets) counts.snippets = d.snippets.length
  if (d.webhooks) counts.webhooks = d.webhooks.length
  if (d.schedules) counts.schedules = d.schedules.length
  return counts
}

// ---------------------------------------------------------------------------
// Export Section
// ---------------------------------------------------------------------------

function ExportSection() {
  const [selected, setSelected] = useState<Set<string>>(new Set(['pages', 'workflows', 'settings']))
  const [isExporting, setIsExporting] = useState(false)
  const { addToast } = useToast()

  const pages = usePageStore((s) => s.pages)
  const tiles = useTileStore((s) => s.tiles)
  const settings = useSettingsStore((s) => s.settings)

  const toggleCategory = useCallback((key: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const selectAll = useCallback(() => {
    setSelected(new Set(EXPORT_CATEGORIES.filter((c) => c.available).map((c) => c.key)))
  }, [])

  const previewCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    if (selected.has('pages')) {
      counts.pages = pages.length
      counts.tiles = Object.values(tiles).reduce((sum, arr) => sum + arr.length, 0)
    }
    if (selected.has('settings')) {
      counts.settings = Object.keys(settings).length
    }
    return counts
  }, [selected, pages, tiles, settings])

  const handleExport = useCallback(async () => {
    if (selected.size === 0) {
      addToast({ variant: 'warning', title: 'Nothing selected', description: 'Select at least one category to export.' })
      return
    }

    setIsExporting(true)
    try {
      const data: FrostDeckFile['data'] = {}

      if (selected.has('pages')) {
        data.pages = pages
        data.tiles = tiles
      }
        if (selected.has('workflows')) {
          try {
            const workflows = await window.api.workflows.getAll()
            data.workflows = workflows
          } catch {
            data.workflows = []
          }
      }
      if (selected.has('settings')) {
        data.settings = { ...settings }
      }
      if (selected.has('variables')) {
        try {
          data.variables = await window.api.variables.getAll()
        } catch {
          data.variables = []
        }
      }
      if (selected.has('snippets')) {
        try {
          data.snippets = await window.api.snippets.getAll()
        } catch {
          data.snippets = []
        }
      }
      if (selected.has('webhooks')) {
        try {
          data.webhooks = await window.api.webhooks.getAll()
        } catch {
          data.webhooks = []
        }
      }
      if (selected.has('schedules')) {
        try {
          data.schedules = await window.api.schedules.getAll()
        } catch {
          data.schedules = []
        }
      }

      const file: FrostDeckFile = {
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        appVersion: await window.api.app.getVersion().catch(() => '0.1.0'),
        data,
      }

      const json = JSON.stringify(file, null, 2)
      const now = new Date()
      const datePart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

      const savePath = await window.api.dialog.saveFile({
        title: 'Export FrostDeck configuration',
        defaultPath: `frostdeck-backup-${datePart}.frostdeck`,
        filters: [{ name: 'FrostDeck', extensions: ['frostdeck'] }],
      })

      if (!savePath) {
        setIsExporting(false)
        return
      }

      await window.api.dialog.writeFile(savePath, json)
      addToast({ variant: 'success', title: 'Export complete', description: `Configuration saved successfully.` })
    } catch (err) {
      console.error('Export failed:', err)
      addToast({ variant: 'error', title: 'Export failed', description: String(err) })
    } finally {
      setIsExporting(false)
    }
  }, [selected, pages, tiles, settings, addToast])

  return (
    <GlassPanel className="p-6">
      <div className="flex items-center gap-3 mb-6">
        <Download className="fr-icon mb-3 text-text-2" />
        <div>
          <h2 className="text-title font-semibold text-text">
            Export
          </h2>
          <p className="text-note text-text-3">
            Save your configuration to a file
          </p>
        </div>
      </div>

      {/* Category checkboxes */}
      <motion.div
        initial="initial"
        animate="animate"
        className="grid gap-3 mb-6"
      >
        {EXPORT_CATEGORIES.map((cat) => (
          <motion.div key={cat.key} variants={listItemVariants}>
            <label
              className={cn(
                'flex items-center gap-3 px-4 py-3 rounded-control cursor-pointer transition-colors',
                'border border-transparent',
                selected.has(cat.key)
                  ? 'bg-clear border-control'
                  : 'bg-hover hover:bg-hover',
                !cat.available && 'opacity-40 cursor-not-allowed'
              )}
            >
              <Checkbox
                checked={selected.has(cat.key)}
                onCheckedChange={() => cat.available && toggleCategory(cat.key)}
                disabled={!cat.available}
              />
              <cat.icon className="h-4 w-4 text-text-3" />
              <span className="text-note text-text-2 flex-1">
                {cat.label}
              </span>
              {!cat.available && (
                <span className="text-small text-text-3 italic">
                  Coming soon
                </span>
              )}
            </label>
          </motion.div>
        ))}
      </motion.div>

      {/* Preview counts */}
      {Object.keys(previewCounts).length > 0 && (
        <div className="mb-6 px-4 py-3 rounded-control bg-frost border border-edge">
          <p className="text-small font-semibold text-text-3 mb-2">
            Export preview
          </p>
          <div className="flex flex-wrap gap-4">
            {previewCounts.pages !== undefined && (
              <span className="text-note text-text-2">
                <strong className="text-text">{previewCounts.pages}</strong> pages
              </span>
            )}
            {previewCounts.tiles !== undefined && (
              <span className="text-note text-text-2">
                <strong className="text-text">{previewCounts.tiles}</strong> tiles
              </span>
            )}
            {previewCounts.settings !== undefined && (
              <span className="text-note text-text-2">
                <strong className="text-text">{previewCounts.settings}</strong> settings
              </span>
            )}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-3">
        <Button variant="ghost" size="sm" onClick={selectAll}>
          Export all
        </Button>
        <Button
          size="sm"
          onClick={handleExport}
          disabled={isExporting || selected.size === 0}
        >
          {isExporting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Exporting...
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4" />
              Export selected
            </>
          )}
        </Button>
      </div>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Import Section
// ---------------------------------------------------------------------------

type MergeMode = 'replace' | 'merge'

function ImportSection() {
  const [importFile, setImportFile] = useState<FrostDeckFile | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [mergeMode, setMergeMode] = useState<MergeMode>('merge')
  const [isImporting, setIsImporting] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const dropRef = useRef<HTMLDivElement>(null)
  const { addToast } = useToast()

  const loadFile = useCallback(async (filePath: string) => {
    try {
      const content = await window.api.dialog.readFile(filePath)
      const parsed = JSON.parse(content)
      if (!validateFrostDeckFile(parsed)) {
        addToast({ variant: 'error', title: 'Invalid file', description: 'This file is not a valid FrostDeck configuration.' })
        return
      }
      setImportFile(parsed)
      setFileName(filePath.split(/[\\/]/).pop() ?? filePath)
    } catch (err) {
      console.error('Failed to read file:', err)
      addToast({ variant: 'error', title: 'Failed to read file', description: String(err) })
    }
  }, [addToast])

  const handleBrowse = useCallback(async () => {
    const path = await window.api.dialog.openFile({
      title: 'Import FrostDeck configuration',
      filters: [
        { name: 'FrostDeck', extensions: ['frostdeck', 'launchdeck'] },
        { name: 'JSON', extensions: ['json'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    })
    if (path) await loadFile(path)
  }, [loadFile])

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)
      const file = e.dataTransfer.files?.[0]
      if (!file) return
      // For Electron, file.path gives us the local path
      const filePath = (file as File & { path?: string }).path
      if (filePath) {
        await loadFile(filePath)
      } else {
        // Fallback: read via FileReader
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const parsed = JSON.parse(reader.result as string)
            if (!validateFrostDeckFile(parsed)) {
              addToast({ variant: 'error', title: 'Invalid file', description: 'Not a valid FrostDeck configuration.' })
              return
            }
            setImportFile(parsed)
            setFileName(file.name)
          } catch {
            addToast({ variant: 'error', title: 'Parse error', description: 'Could not parse the file as JSON.' })
          }
        }
        reader.readAsText(file)
      }
    },
    [loadFile, addToast]
  )

  const handleImport = useCallback(async () => {
    if (!importFile) return

    // If replace mode, require confirmation
    if (mergeMode === 'replace' && !showConfirm) {
      setShowConfirm(true)
      return
    }

    setIsImporting(true)
    setShowConfirm(false)

    try {
      const { data } = importFile

      // -- Pages: persist to DB then update store --
      if (data.pages) {
        if (mergeMode === 'replace') {
          // Persist each page to DB
          for (const page of data.pages) {
            try {
              await window.api.pages.create(page)
            } catch {
              // If create fails (e.g. already exists), try update
              await window.api.pages.update(page.id, page).catch(() => {})
            }
          }
        } else {
          const existing = usePageStore.getState().pages
          const existingIds = new Set(existing.map((p) => p.id))
          for (const page of data.pages) {
            if (!existingIds.has(page.id)) {
              try {
                await window.api.pages.create(page)
              } catch (err) {
                console.error('Failed to persist imported page:', err)
              }
            }
          }
        }
        // Show what is stored now: pages that are not in the file stay
        const allPages = await window.api.pages.getAll().catch(() => null)
        if (allPages) {
          usePageStore.getState().setPages(allPages)
        }
      }

      // -- Tiles: persist to DB then update store --
      if (data.tiles) {
        if (mergeMode === 'replace') {
          for (const [pageId, pageTiles] of Object.entries(data.tiles)) {
            for (const tile of pageTiles) {
              try {
                await window.api.tiles.create(tile)
              } catch {
                await window.api.tiles.update(tile.id, tile).catch(() => {})
              }
            }
            const stored = await window.api.tiles.getByPage(pageId).catch(() => pageTiles)
            useTileStore.getState().setTilesForPage(pageId, stored)
          }
        } else {
          for (const [pageId, pageTiles] of Object.entries(data.tiles)) {
            const existing = useTileStore.getState().tiles[pageId] ?? []
            const existingIds = new Set(existing.map((t) => t.id))
            const newTiles = pageTiles.filter((t) => !existingIds.has(t.id))
            for (const tile of newTiles) {
              try {
                await window.api.tiles.create(tile)
              } catch (err) {
                console.error('Failed to persist imported tile:', err)
              }
            }
            if (newTiles.length > 0) {
              // Refresh tiles for this page from DB
              const dbTiles = await window.api.tiles.getByPage(pageId).catch(() => null)
              if (dbTiles) {
                useTileStore.getState().setTilesForPage(pageId, dbTiles)
              } else {
                useTileStore.getState().setTilesForPage(pageId, [...existing, ...newTiles])
              }
            }
          }
        }
      }

      // -- Workflows: already persisted via IPC --
      if (data.workflows) {
        for (const workflow of data.workflows) {
          try {
            if (mergeMode === 'replace') {
              // This also replaces the one with the same id
              await window.api.workflows.create(workflow)
            } else {
              // Merge: only create if doesn't exist
              const existing = await window.api.workflows.getById(workflow.id).catch(() => null)
              if (!existing) {
                await window.api.workflows.create(workflow)
              }
            }
          } catch (err) {
            console.error('Failed to import workflow:', err)
          }
        }
      }

      // -- Settings: persist via IPC --
      if (data.settings) {
        if (mergeMode === 'replace') {
          useSettingsStore.getState().setSettings(data.settings)
        } else {
          useSettingsStore.getState().setSettings(data.settings)
        }
        // Persist each setting
        for (const [key, value] of Object.entries(data.settings)) {
          await window.api.settings.set(key, value).catch(() => {})
        }
      }

      // -- Variables: persist via IPC --
      if (data.variables) {
        for (const variable of data.variables) {
          try {
            if (mergeMode === 'replace') {
              await window.api.variables.create(variable).catch(() =>
                window.api.variables.update(variable.id, variable).catch(() => {})
              )
            } else {
              await window.api.variables.create(variable).catch(() => {})
            }
          } catch (err) {
            console.error('Failed to import variable:', err)
          }
        }
      }

      // -- Snippets: persist via IPC --
      if (data.snippets) {
        for (const snippet of data.snippets) {
          try {
            if (mergeMode === 'replace') {
              await window.api.snippets.create(snippet).catch(() =>
                window.api.snippets.update(snippet.id, snippet).catch(() => {})
              )
            } else {
              await window.api.snippets.create(snippet).catch(() => {})
            }
          } catch (err) {
            console.error('Failed to import snippet:', err)
          }
        }
      }

      // -- Webhooks: persist via IPC --
      if (data.webhooks) {
        for (const webhook of data.webhooks) {
          try {
            if (mergeMode === 'replace') {
              await window.api.webhooks.create(webhook).catch(() =>
                window.api.webhooks.update(webhook.id, webhook).catch(() => {})
              )
            } else {
              await window.api.webhooks.create(webhook).catch(() => {})
            }
          } catch (err) {
            console.error('Failed to import webhook:', err)
          }
        }
      }

      // -- Schedules: persist via IPC --
      if (data.schedules) {
        for (const schedule of data.schedules) {
          try {
            if (mergeMode === 'replace') {
              await window.api.schedules.create(schedule).catch(() =>
                window.api.schedules.update(schedule.id, schedule).catch(() => {})
              )
            } else {
              await window.api.schedules.create(schedule).catch(() => {})
            }
          } catch (err) {
            console.error('Failed to import schedule:', err)
          }
        }
      }

      addToast({ variant: 'success', title: 'Import complete', description: 'Configuration imported successfully.' })
      setImportFile(null)
      setFileName(null)
    } catch (err) {
      console.error('Import failed:', err)
      addToast({ variant: 'error', title: 'Import failed', description: String(err) })
    } finally {
      setIsImporting(false)
    }
  }, [importFile, mergeMode, showConfirm, addToast])

  const fileCounts = useMemo(() => (importFile ? countItems(importFile) : null), [importFile])

  return (
    <GlassPanel className="p-6">
      <div className="flex items-center gap-3 mb-6">
        <Upload className="fr-icon mb-3 text-text-2" />
        <div>
          <h2 className="text-title font-semibold text-text">
            Import
          </h2>
          <p className="text-note text-text-3">
            Load configuration from a file
          </p>
        </div>
      </div>

      {/* Drop zone */}
      {!importFile && (
        <div
          ref={dropRef}
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col items-center justify-center gap-3 p-8 rounded-panel',
            'border-2 border-dashed transition-all duration-200',
            isDragOver
              ? 'border-control bg-clear'
              : 'border-edge hover:border-control bg-hover'
          )}
        >
          <motion.div
            animate={isDragOver ? { scale: 1.1, y: -4 } : { scale: 1, y: 0 }}
            transition={transitions.fast}
          >
            <FileUp className="h-10 w-10 text-text-3" />
          </motion.div>
          <div className="text-center">
            <p className="text-note text-text-2 mb-1">
              Drag and drop a <strong>.frostdeck</strong> file here (or legacy <strong>.launchdeck</strong>)
            </p>
            <p className="text-small text-text-3">
              or
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleBrowse}>
            <Package className="h-4 w-4" />
            Browse files
          </Button>
        </div>
      )}

      {/* File preview */}
      {importFile && fileCounts && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={transitions.fast}
          className="space-y-4"
        >
          {/* File info */}
          <div className="flex items-center gap-3 px-4 py-3 rounded-control bg-frost border border-edge">
            <FileDown className="h-5 w-5 text-accent" />
            <div className="flex-1 min-w-0">
              <p className="text-note font-medium text-text truncate">
                {fileName}
              </p>
              <p className="text-small text-text-3">
                Version {importFile.version} &middot; Exported {new Date(importFile.exportedAt).toLocaleDateString()}
              </p>
            </div>
            <button
              onClick={() => { setImportFile(null); setFileName(null); setShowConfirm(false) }}
              className="text-small text-text-3 hover:text-text-2 transition-colors"
            >
              Remove
            </button>
          </div>

          {/* Counts */}
          <div className="grid grid-cols-2 gap-2">
            {fileCounts.pages !== undefined && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-small bg-hover">
                <LayoutGrid className="h-3.5 w-3.5 text-text-3" />
                <span className="text-note text-text-2">
                  {fileCounts.pages} pages
                </span>
              </div>
            )}
            {fileCounts.tiles !== undefined && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-small bg-hover">
                <Package className="h-3.5 w-3.5 text-text-3" />
                <span className="text-note text-text-2">
                  {fileCounts.tiles} tiles
                </span>
              </div>
            )}
            {fileCounts.workflows !== undefined && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-small bg-hover">
                <GitBranch className="h-3.5 w-3.5 text-text-3" />
                <span className="text-note text-text-2">
                  {fileCounts.workflows} workflows
                </span>
              </div>
            )}
            {fileCounts.settings !== undefined && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-small bg-hover">
                <Settings className="h-3.5 w-3.5 text-text-3" />
                <span className="text-note text-text-2">
                  {fileCounts.settings} settings
                </span>
              </div>
            )}
          </div>

          {/* Merge mode selector */}
          <div className="space-y-2">
            <p className="text-small font-semibold text-text-3">
              Import mode
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setMergeMode('merge'); setShowConfirm(false) }}
                className={cn(
                  'flex flex-col items-start gap-1 px-4 py-3 rounded-control border transition-all',
                  mergeMode === 'merge'
                    ? 'border-control bg-clear'
                    : 'border-edge bg-hover hover:bg-hover'
                )}
              >
                <span className="text-note font-medium text-text">
                  Merge
                </span>
                <span className="text-small text-text-3">
                  Add new items, skip existing
                </span>
              </button>
              <button
                onClick={() => { setMergeMode('replace'); setShowConfirm(false) }}
                className={cn(
                  'flex flex-col items-start gap-1 px-4 py-3 rounded-control border transition-all',
                  mergeMode === 'replace'
                    ? 'border-danger'
                    : 'border-edge bg-hover hover:bg-hover'
                )}
              >
                <span className="text-note font-medium text-text">
                  Overwrite
                </span>
                <span className="text-small text-text-3">
                  Add new items, overwrite existing
                </span>
              </button>
            </div>
          </div>

          {/* Confirmation for replace mode */}
          {showConfirm && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="flex items-start gap-3 px-4 py-3 rounded-control border border-danger"
            >
              <AlertTriangle className="h-5 w-5 text-danger shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-note font-medium text-text mb-1">
                  This overwrites items you have
                </p>
                <p className="text-small text-text-3 mb-3">
                  Items that are also in the file get the version from the file. Everything else stays. You cannot undo this.
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowConfirm(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleImport}
                    className="bg-danger hover:bg-danger/85"
                  >
                    Overwrite my items
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Import button */}
          {!showConfirm && (
            <Button
              size="sm"
              onClick={handleImport}
              disabled={isImporting}
              className="w-full"
            >
              {isImporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <ChevronRight className="h-4 w-4" />
                  {mergeMode === 'replace' ? 'Import and overwrite' : 'Import'}
                </>
              )}
            </Button>
          )}
        </motion.div>
      )}
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Workflow File Export Section
// ---------------------------------------------------------------------------

function WorkflowFileExportSection() {
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [isExporting, setIsExporting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const { addToast } = useToast()

  useEffect(() => {
    window.api.workflows.getAll().then(setWorkflows).catch(() => setWorkflows([]))
  }, [])

  const handleExport = useCallback(async () => {
    if (!selectedId) {
      addToast({ variant: 'warning', title: 'No workflow selected', description: 'Select a workflow to export.' })
      return
    }
    setIsExporting(true)
    setMessage(null)
    try {
      const result = await window.api.workflows.exportToFile(selectedId)
      if (result.cancelled) {
        // user cancelled the dialog — do nothing
        return
      }
      if (result.success && result.path) {
        setMessage(`Saved to ${result.path}`)
        addToast({ variant: 'success', title: 'Workflow exported', description: `Saved to ${result.path}` })
      } else {
        addToast({ variant: 'error', title: 'Export failed', description: String((result as Record<string, unknown>).error ?? 'Unknown error') })
      }
    } catch (err) {
      addToast({ variant: 'error', title: 'Export failed', description: String(err) })
    } finally {
      setIsExporting(false)
    }
  }, [selectedId, addToast])

  return (
    <GlassPanel className="p-6">
      <div className="flex items-center gap-3 mb-5">
        <FileDown className="fr-icon mb-3 text-text-2" />
        <div>
          <h2 className="text-title font-semibold text-text">
            Export workflow as file
          </h2>
          <p className="text-note text-text-3">
            Save a single workflow to a portable <code className="text-small">.ldwf.json</code> file
          </p>
        </div>
      </div>

      <div className="mb-4">
        <label className="text-small font-semibold text-text-3 block mb-2">
          Select workflow
        </label>
        <div className="grid gap-2 max-h-48 overflow-y-auto">
          {workflows.length === 0 && (
            <p className="text-note text-text-3 px-1">No workflows found.</p>
          )}
          {workflows.map((wf) => (
            <button
              key={wf.id}
              onClick={() => setSelectedId(wf.id)}
              className={cn(
                'flex items-center gap-3 px-4 py-3 rounded-control border text-left transition-all',
                selectedId === wf.id
                  ? 'border-control bg-clear'
                  : 'border-edge bg-hover hover:bg-hover'
              )}
            >
              <GitBranch className="h-4 w-4 text-text-3 shrink-0" />
              <span className="text-note text-text-2 truncate">
                {wf.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {message && (
        <p className="text-small text-text-3 mb-3 truncate">
          {message}
        </p>
      )}

      <Button
        size="sm"
        onClick={handleExport}
        disabled={isExporting || !selectedId}
      >
        {isExporting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Exporting...
          </>
        ) : (
          <>
            <FileDown className="h-4 w-4" />
            Export workflow
          </>
        )}
      </Button>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Workflow File Import Section
// ---------------------------------------------------------------------------

function WorkflowFileImportSection() {
  const [isImporting, setIsImporting] = useState(false)
  const [result, setResult] = useState<{ workflowId?: string; placeholders?: string[] } | null>(null)
  const { addToast } = useToast()

  const handleImport = useCallback(async () => {
    setIsImporting(true)
    setResult(null)
    try {
      const res = await window.api.workflows.importFromFile()
      if (res.cancelled) {
        return
      }
      if (res.success) {
        setResult({ workflowId: res.workflowId, placeholders: res.placeholders })
        if ((res.placeholders ?? []).length === 0) {
          addToast({ variant: 'success', title: 'Workflow imported', description: 'Workflow imported successfully.' })
        }
      } else {
        addToast({ variant: 'error', title: 'Import failed', description: String((res as Record<string, unknown>).error ?? 'Unknown error') })
      }
    } catch (err) {
      addToast({ variant: 'error', title: 'Import failed', description: String(err) })
    } finally {
      setIsImporting(false)
    }
  }, [addToast])

  return (
    <GlassPanel className="p-6">
      <div className="flex items-center gap-3 mb-5">
        <FileUp className="fr-icon mb-3 text-text-2" />
        <div>
          <h2 className="text-title font-semibold text-text">
            Import workflow from file
          </h2>
          <p className="text-note text-text-3">
            Load a <code className="text-small">.ldwf.json</code> workflow exported from FrostDeck
          </p>
        </div>
      </div>

      {result && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mb-4"
        >
          {(result.placeholders ?? []).length > 0 ? (
            <div className="flex items-start gap-3 px-4 py-3 rounded-control border border-edge">
              <Key className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-note font-medium text-text mb-1">
                  This workflow references secrets:
                </p>
                <ul className="mb-2 flex flex-wrap gap-1.5">
                  {result.placeholders!.map((p) => (
                    <li
                      key={p}
                      className="px-2 py-0.5 rounded-small bg-frost border border-edge text-small font-mono text-text-2"
                    >
                      {p}
                    </li>
                  ))}
                </ul>
                <p className="text-small text-text-3">
                  Map them in the <strong>Secrets</strong> page before running this workflow.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 px-4 py-3 rounded-control border border-edge">
              <GitBranch className="h-4 w-4 text-text-2 shrink-0" />
              <p className="text-note text-text-2">
                Workflow imported successfully.
              </p>
            </div>
          )}
        </motion.div>
      )}

      <Button
        size="sm"
        onClick={handleImport}
        disabled={isImporting}
      >
        {isImporting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Importing...
          </>
        ) : (
          <>
            <FileUp className="h-4 w-4" />
            Import workflow
          </>
        )}
      </Button>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// ImportExportPage
// ---------------------------------------------------------------------------

export default function ImportExportPage(): React.ReactElement {
  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="max-w-4xl px-7 pb-7 pt-[22px]"
    >
      <div className="mb-5">
        <h1 className="text-hero">
          Import & export
        </h1>
        <p className="text-note text-text-3">
          Back up your configuration or transfer it between devices
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ExportSection />
        <ImportSection />
      </div>

      <div className="mt-8 mb-4">
        <h2 className="text-title font-semibold text-text mb-1">
          Workflow files
        </h2>
        <p className="text-note text-text-3">
          Export or import individual workflows as portable <code className="text-small">.ldwf.json</code> files
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <WorkflowFileExportSection />
        <WorkflowFileImportSection />
      </div>
    </motion.div>
  )
}
