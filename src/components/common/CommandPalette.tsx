import { useEffect, useMemo, useCallback, useState } from 'react'
import { Command } from 'cmdk'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  LayoutGrid,
  GitBranch,
  Settings,
  Plus,
  Play,
  Globe,
  Terminal,
  Zap,
  ArrowRight,
  FileText,
  Clock,
  Code2,
  History,
  Key,
  BarChart3,
  Webhook,
  FileSymlink,
  Download,
  MousePointerClick,
} from 'lucide-react'
import { transitions } from '@/design-system/animations'
import { useUIStore } from '@/stores/uiStore'
import { usePageStore } from '@/stores/pageStore'
import { useTileStore } from '@/stores/tileStore'
import { Kbd } from '@/components/ui/Kbd'

interface CommandItem {
  id: string
  label: string
  description?: string
  icon: React.ReactNode
  category: string
  action: () => void
  keywords?: string[]
}

// ---------------------------------------------------------------------------
// Gate component — always mounted, only subscribes to a single boolean.
// Hosts the Ctrl+K listener so it works even when the palette is closed.
// ---------------------------------------------------------------------------
export function CommandPalette() {
  const open = useUIStore((s) => s.commandPaletteOpen)
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen)

  // Global hotkey: Ctrl+K / Cmd+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setOpen(!open)
      }
      if (e.key === 'Escape' && open) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, setOpen])

  // When closed, render nothing — no store subscriptions for pages/tiles run.
  if (!open) return null

  return <CommandPaletteContent onClose={() => setOpen(false)} />
}

// ---------------------------------------------------------------------------
// Content component — only mounts when the palette is open.
// All "heavy" store subscriptions live here so they are torn down when closed.
// ---------------------------------------------------------------------------
function CommandPaletteContent({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()

  const pages = usePageStore((s) => s.pages)
  const activePageId = usePageStore((s) => s.activePageId)
  const tilesMap = useTileStore((s) => s.tiles)
  const setActivePage = usePageStore((s) => s.setActivePage)

  // Fetch saved workflows for the palette
  const [savedWorkflows, setSavedWorkflows] = useState<Array<{ id: string; name: string }>>([])
  const [savedMacros, setSavedMacros] = useState<Array<{ id: string; name: string; description?: string }>>([])
  useEffect(() => {
    window.api?.workflows?.getAll?.()
      .then((wfs: unknown[]) => {
        const typed = wfs as Array<{ id: string; name: string }>
        setSavedWorkflows(typed ?? [])
      })
      .catch(() => {})
    ;(window as Window & { api?: { macros?: { getAll?: () => Promise<unknown[]> } } })
      .api?.macros?.getAll?.()
      .then((ms) => setSavedMacros((ms ?? []) as Array<{ id: string; name: string; description?: string }>))
      .catch(() => {})
  }, [])

  // Build command list
  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      // --- Navigation ---
      { id: 'nav-dashboard', label: 'Dashboard', description: 'Go to the main dashboard', icon: <LayoutGrid className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/'), keywords: ['home', 'main'] },
      { id: 'nav-workflows', label: 'Workflows', description: 'Open the workflow editor', icon: <GitBranch className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/workflow'), keywords: ['automation', 'macro'] },
      { id: 'nav-settings', label: 'Settings', description: 'Open settings', icon: <Settings className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/settings'), keywords: ['preferences', 'config'] },
      { id: 'nav-variables', label: 'Variables', description: 'Manage variables', icon: <Code2 className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/variables'), keywords: ['env', 'vars'] },
      { id: 'nav-snippets', label: 'Snippets', description: 'Manage code snippets', icon: <FileText className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/snippets'), keywords: ['code', 'template'] },
      { id: 'nav-webhooks', label: 'Webhooks', description: 'Manage webhooks', icon: <Webhook className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/webhooks'), keywords: ['http', 'api', 'hook'] },
      { id: 'nav-scheduler', label: 'Scheduler', description: 'Manage scheduled tasks', icon: <Clock className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/scheduler'), keywords: ['cron', 'schedule', 'timer'] },
      { id: 'nav-history', label: 'History', description: 'View execution history', icon: <History className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/history'), keywords: ['log', 'past'] },
      { id: 'nav-analytics', label: 'Analytics', description: 'View usage analytics', icon: <BarChart3 className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/analytics'), keywords: ['stats', 'usage'] },
      { id: 'nav-secrets', label: 'Secrets', description: 'Manage secrets vault', icon: <Key className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/secrets'), keywords: ['vault', 'password', 'credential'] },

      // --- Actions ---
      { id: 'action-new-tile', label: 'New tile', description: 'Create a new tile', icon: <Plus className="w-4 h-4" />, category: 'Actions', action: () => navigate('/'), keywords: ['add', 'create'] },
      { id: 'action-new-workflow', label: 'New workflow', description: 'Create a new automation workflow', icon: <Zap className="w-4 h-4" />, category: 'Actions', action: () => navigate('/workflow'), keywords: ['add', 'create', 'automation'] },
      { id: 'action-open-log-folder', label: 'Open log folder', description: 'Show FrostDeck log files in Explorer', icon: <FileSymlink className="w-4 h-4" />, category: 'Actions', action: () => { void (window as Window & { api?: { app?: { openLogFolder?: () => Promise<void> } } }).api?.app?.openLogFolder?.() }, keywords: ['log', 'debug', 'diagnostics', 'file'] },
      { id: 'action-check-updates', label: 'Check for updates', description: 'Manually check if a new version is available', icon: <Download className="w-4 h-4" />, category: 'Actions', action: () => { void (window as Window & { api?: { app?: { checkForUpdates?: () => Promise<unknown> } } }).api?.app?.checkForUpdates?.() }, keywords: ['update', 'version', 'upgrade'] },
      { id: 'action-ai-create-tile', label: 'Create tile with AI', description: 'Describe a tile and let AI build it', icon: <Zap className="w-4 h-4" />, category: 'Actions', action: () => useUIStore.getState().setAiTileBuilderOpen(true), keywords: ['ai', 'create', 'generate', 'tile', 'gpt', 'claude'] },
      { id: 'nav-macros', label: 'Macros', description: 'Record & play macros', icon: <MousePointerClick className="w-4 h-4" />, category: 'Navigation', action: () => navigate('/macros'), keywords: ['record', 'playback', 'automation'] },
    ]

    // --- Saved Workflows ---
    for (const wf of savedWorkflows) {
      items.push({
        id: `workflow-${wf.id}`,
        label: wf.name || 'Untitled Workflow',
        description: 'Open in workflow editor',
        icon: <GitBranch className="w-4 h-4" />,
        category: 'Workflows',
        action: () => navigate(`/workflow/${wf.id}`),
        keywords: ['automation'],
      })
    }

    // --- Saved Macros ---
    for (const m of savedMacros) {
      items.push({
        id: `macro-${m.id}`,
        label: m.name || 'Untitled Macro',
        description: m.description || 'Open in macro editor',
        icon: <MousePointerClick className="w-4 h-4" />,
        category: 'Macros',
        action: () => navigate(`/macros?open=${encodeURIComponent(m.id)}`),
        keywords: ['record', 'playback'],
      })
    }

    // --- Pages ---
    for (const page of pages) {
      items.push({
        id: `page-${page.id}`,
        label: page.name,
        description: 'Switch to this page',
        icon: <FileText className="w-4 h-4" />,
        category: 'Pages',
        action: () => { setActivePage(page.id); navigate('/') },
      })
    }

    // --- Tiles ---
    const tiles = activePageId ? tilesMap[activePageId] : undefined
    if (tiles) {
      for (const tile of tiles) {
        items.push({
          id: `tile-${tile.id}`,
          label: tile.name,
          description: tile.description || tile.type,
          icon: tile.type === 'web-link' ? <Globe className="w-4 h-4" /> :
                tile.type === 'program' ? <Terminal className="w-4 h-4" /> :
                tile.type === 'workflow' ? <GitBranch className="w-4 h-4" /> :
                <Play className="w-4 h-4" />,
          category: 'Tiles',
          action: () => {
            // Same confirm-before-run gate as the dashboard grid: a destructive
            // tile must not fire instantly from the command palette either.
            if (tile.confirmBeforeRun && !window.confirm(`Run "${tile.name}"?\n\nThis tile is set to ask for confirmation before running.`)) {
              return
            }
            window.api.tile.execute({ type: tile.type, config: tile.config ?? {} })
          },
          keywords: tile.tags,
        })
      }
    }

    return items
  }, [navigate, pages, tilesMap, activePageId, setActivePage, savedWorkflows, savedMacros])

  const handleSelect = useCallback(
    (id: string) => {
      const cmd = commands.find((c) => c.id === id)
      if (cmd) {
        cmd.action()
        onClose()
      }
    },
    [commands, onClose]
  )

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        key="cmd-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={transitions.fast}
        className="fr-scrim"
        onClick={onClose}
      />

      {/* Palette */}
      <motion.div
        key="cmd-palette"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={transitions.fast}
        className="fixed top-[12%] left-1/2 -translate-x-1/2 z-[var(--fr-layer-dialog)] w-[600px] max-w-[90vw]"
      >
        <Command
          label="Find anything"
          className="fr-panel fr-panel-clear rounded-tl-[40px] shadow-over"
          loop
        >
          {/* Search input */}
          <div className="flex items-center gap-3 border-b border-line pl-7 pr-4">
            <Search className="w-4 h-4 text-text-3 shrink-0" />
            <Command.Input
              placeholder="Find a tile, workflow, page or setting"
              className="flex-1 h-large bg-transparent text-title text-text placeholder:text-text-3 outline-none"
              autoFocus
            />
            <Kbd keys={['Esc']} />
          </div>

          {/* Results */}
          <Command.List className="max-h-[360px] overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-note text-text-3">
              Nothing found. Try another word.
            </Command.Empty>

            {['Navigation', 'Actions', 'Workflows', 'Macros', 'Pages', 'Tiles'].map((category) => {
              const categoryItems = commands.filter((c) => c.category === category)
              if (categoryItems.length === 0) return null

              return (
                <Command.Group
                  key={category}
                  heading={category}
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-small [&_[cmdk-group-heading]]:font-normal [&_[cmdk-group-heading]]:text-text-3"
                >
                  {categoryItems.map((item) => (
                    <Command.Item
                      key={item.id}
                      value={`${item.label} ${item.description ?? ''} ${item.keywords?.join(' ') ?? ''}`}
                      onSelect={() => handleSelect(item.id)}
                      className="flex cursor-pointer items-center gap-3 rounded-control border border-transparent px-2.5 py-2 text-text-2 data-[selected=true]:border-control data-[selected=true]:text-text"
                    >
                      <span className="shrink-0 text-text-3">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-note font-medium truncate">{item.label}</div>
                        {item.description && (
                          <div className="text-small text-text-3 truncate">
                            {item.description}
                          </div>
                        )}
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-text-3 shrink-0" />
                    </Command.Item>
                  ))}
                </Command.Group>
              )
            })}
          </Command.List>

          {/* Footer */}
          <div className="flex items-center gap-4 px-4 py-2 border-t border-line text-small text-text-3">
            <span className="flex items-center gap-1">
              <Kbd keys={['↑', '↓']} /> Navigate
            </span>
            <span className="flex items-center gap-1">
              <Kbd keys={['↵']} /> Open
            </span>
            <span className="flex items-center gap-1">
              <Kbd keys={['Esc']} /> Close
            </span>
          </div>
        </Command>
      </motion.div>
    </AnimatePresence>
  )
}
