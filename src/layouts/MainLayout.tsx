// ---------------------------------------------------------------------------
// FrostDeck  -  Main Application Layout
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react'
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutGrid,
  GitBranch,
  Settings,
  PanelLeft,
  Search,
  Square,
  ArrowUpDown,
  Variable,
  FileCode,
  Globe,
  Clock,
  History,
  Bell,
  BarChart3,
  KeyRound,
  Pencil,
  Copy,
  Trash2,
  Plus,
  BookOpen,
  MousePointerClick,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Kbd } from '@/components/ui/Kbd'
import { SimpleTooltip } from '@/components/ui/Tooltip'
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@/components/ui'
import { useUIStore } from '@/stores/uiStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { usePageStore } from '@/stores/pageStore'
import { useTileStore } from '@/stores/tileStore'
import { useScheduleStore } from '@/stores/scheduleStore'
import { useSystemTelemetry } from '@/hooks/useSystemTelemetry'
import { useMacroPlaybackStore } from '@/stores/macroPlaybackStore'
import { useIPCNavigation } from '@/hooks/useIPCNavigation'
import { PageTemplateDialog, type PageTemplate } from '@/components/common/PageTemplateDialog'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const mainNavItems = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid },
  { to: '/workflow', label: 'Workflows', icon: GitBranch },
] as const

const toolsNavItems = [
  { to: '/macros', label: 'Macros', icon: MousePointerClick },
  { to: '/variables', label: 'Variables', icon: Variable },
  { to: '/snippets', label: 'Snippets', icon: FileCode },
  { to: '/webhooks', label: 'Webhooks', icon: Globe },
  { to: '/scheduler', label: 'Scheduler', icon: Clock },
  { to: '/history', label: 'History', icon: History },
] as const

const systemNavItems = [
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/secrets', label: 'Secrets', icon: KeyRound },
  { to: '/import-export', label: 'Import/Export', icon: ArrowUpDown },
  { to: '/docs', label: 'Documentation', icon: BookOpen },
  { to: '/settings', label: 'Settings', icon: Settings },
] as const

// ---------------------------------------------------------------------------
// Top bar
// ---------------------------------------------------------------------------
//
// Windows draws minimize, maximize and close itself, over the end of this bar.

function TopBar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const openPalette = useUIStore((s) => s.toggleCommandPalette)

  return (
    <>
      <NavLink to="/" className="fr-brand">
        <span className="fr-mark" />
        <span>FrostDeck</span>
      </NavLink>
      <header className="fr-top">
        <button
          className="fr-button fr-button-quiet fr-button-icon fr-hide-narrow"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Show names in the sidebar' : 'Show only icons in the sidebar'}
          title={collapsed ? 'Show names in the sidebar' : 'Show only icons in the sidebar'}
        >
          <PanelLeft className="fr-icon" />
        </button>
        <button className="fr-field" onClick={openPalette}>
          <Search className="fr-icon" />
          <span className="flex-1 text-text-3">Find anything</span>
          <Kbd>Ctrl K</Kbd>
        </button>
      </header>
    </>
  )
}

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------

interface RecentWorkflow {
  id: string
  name: string
  lastRunStatus?: string
}

function Sidebar({ collapsed }: { collapsed: boolean }) {
  const location = useLocation()
  const navigate = useNavigate()
  const pages = usePageStore((s) => s.pages)
  const activePageId = usePageStore((s) => s.activePageId)
  const setActivePage = usePageStore((s) => s.setActivePage)
  const updatePage = usePageStore((s) => s.updatePage)
  const deletePage = usePageStore((s) => s.deletePage)
  const addPage = usePageStore((s) => s.addPage)

  // Inline rename state
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const renameInputRef = useRef<HTMLInputElement>(null)

  const startRename = useCallback((pageId: string, currentName: string) => {
    setRenamingPageId(pageId)
    setRenameValue(currentName)
    // Focus will happen via useEffect below
  }, [])

  const commitRename = useCallback(() => {
    if (renamingPageId && renameValue.trim()) {
      updatePage(renamingPageId, { name: renameValue.trim() })
    }
    setRenamingPageId(null)
  }, [renamingPageId, renameValue, updatePage])

  const cancelRename = useCallback(() => {
    setRenamingPageId(null)
  }, [])

  useEffect(() => {
    if (renamingPageId && renameInputRef.current) {
      renameInputRef.current.focus()
      renameInputRef.current.select()
    }
  }, [renamingPageId])

  const handleDuplicatePage = useCallback((page: { name: string; icon: { type: string; value: string } }) => {
    addPage(`${page.name} (copy)`, page.icon as { type: 'lucide' | 'emoji' | 'image' | 'url'; value: string })
  }, [addPage])

  const handleDeletePage = useCallback((pageId: string) => {
    if (pages.length <= 1) return // Don't delete the last page
    const ok = window.confirm('Delete this page and all its tiles?')
    if (ok) deletePage(pageId)
  }, [pages.length, deletePage])

  // Template dialog state
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false)
  const addTile = useTileStore((s) => s.addTile)

  const handleAddPageWithTemplate = useCallback(() => {
    setTemplateDialogOpen(true)
  }, [])

  const handleSelectTemplate = useCallback(
    (template: PageTemplate) => {
      const page = addPage(template.name === 'Blank' ? 'New Page' : template.name)
      setActivePage(page.id)
      if (location.pathname !== '/') navigate('/')

      // Add template tiles to the new page
      for (const tileDef of template.tiles) {
        addTile(page.id, {
          type: tileDef.type,
          name: tileDef.name,
          description: tileDef.description,
          icon: tileDef.icon,
          size: tileDef.size,
          color: tileDef.color,
          config: tileDef.config,
        })
      }
    },
    [addPage, setActivePage, navigate, location.pathname, addTile],
  )

  const [recentWorkflows, setRecentWorkflows] = useState<RecentWorkflow[]>([])

  const refreshWorkflowList = useCallback(() => {
    window.api?.workflows?.getAll?.()
      .then((wfs: unknown[]) => {
        const typed = wfs as Array<{ id: string; name: string; lastRunStatus?: string; updatedAt: string }>
        setRecentWorkflows(
          typed.slice(0, 5).map((w) => ({
            id: w.id,
            name: w.name,
            lastRunStatus: w.lastRunStatus,
          })),
        )
      })
      .catch(() => {})
  }, [])

  // Fetch on mount + re-fetch when route changes (covers create/delete/navigate)
  useEffect(() => {
    refreshWorkflowList()
  }, [location.pathname, refreshWorkflowList])

  // Also listen for a custom event so other components can trigger a refresh
  useEffect(() => {
    const handler = () => refreshWorkflowList()
    window.addEventListener('frostdeck:workflows-changed', handler)
    return () => window.removeEventListener('frostdeck:workflows-changed', handler)
  }, [refreshWorkflowList])

  return (
    <aside className="fr-side">
      <nav className="fr-nav" aria-label="FrostDeck">
        {mainNavItems.map((item) => (
          <div key={item.to}>
            <SideLink {...item} collapsed={collapsed} />
            {item.to === '/workflow' && !collapsed && recentWorkflows.length > 0 && (
              <div className="ml-[18px] mt-0.5 flex flex-col gap-0.5 border-l border-line pl-2">
                {recentWorkflows.map((wf) => (
                  <button
                    key={wf.id}
                    onClick={() => navigate(`/workflow/${wf.id}`)}
                    aria-current={location.pathname === `/workflow/${wf.id}` ? 'page' : undefined}
                    className="flex min-h-7 items-center gap-2 rounded-small px-2 text-left text-note text-text-2 hover:bg-hover hover:text-text aria-[current]:text-text"
                  >
                    <span className="truncate">{wf.name}</span>
                    {wf.lastRunStatus === 'error' && (
                      <span className="ml-auto shrink-0 text-small text-danger">Problem</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>

      <nav className="fr-nav" aria-label="Pages">
        <p className="fr-nav-title">{!collapsed && 'Pages'}</p>
        {pages.map((page) => {
          const isActive = page.id === activePageId && location.pathname === '/'

          if (renamingPageId === page.id) {
            return (
              <input
                key={page.id}
                ref={renameInputRef}
                aria-label="Name of the page"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename()
                  if (e.key === 'Escape') cancelRename()
                  e.stopPropagation()
                }}
                className="fr-field"
              />
            )
          }

          return (
            <ContextMenu key={page.id}>
              <ContextMenuTrigger asChild>
                <button
                  onClick={() => {
                    setActivePage(page.id)
                    if (location.pathname !== '/') navigate('/')
                  }}
                  onDoubleClick={(e) => {
                    e.preventDefault()
                    if (!collapsed) startRename(page.id, page.name)
                  }}
                  aria-pressed={isActive}
                  aria-label={page.name}
                  title={collapsed ? page.name : undefined}
                  className="fr-nav-link aria-pressed:text-text"
                >
                  <span className="fr-icon flex items-center justify-center text-body leading-none">
                    {page.icon.type === 'emoji' ? page.icon.value : <LayoutGrid className="fr-icon" />}
                  </span>
                  {!collapsed && <span className="truncate">{page.name}</span>}
                </button>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem icon={<Pencil />} onClick={() => startRename(page.id, page.name)}>
                  Rename
                </ContextMenuItem>
                <ContextMenuItem icon={<Copy />} onClick={() => handleDuplicatePage(page)}>
                  Duplicate
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem
                  icon={<Trash2 className="text-danger" />}
                  onClick={() => handleDeletePage(page.id)}
                  disabled={pages.length <= 1}
                  className="fr-menu-item-risk"
                >
                  Delete
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          )
        })}
        <button
          className="fr-nav-link"
          onClick={handleAddPageWithTemplate}
          aria-label="Add a page"
          title={collapsed ? 'Add a page' : undefined}
        >
          <Plus className="fr-icon" />
          {!collapsed && <span>Add a page</span>}
        </button>
      </nav>

      <nav className="fr-nav" aria-label="Tools">
        <p className="fr-nav-title">{!collapsed && 'Tools'}</p>
        {toolsNavItems.map((item) => (
          <SideLink key={item.to} {...item} collapsed={collapsed} />
        ))}
      </nav>

      <nav className="fr-nav fr-side-end" aria-label="Program">
        {systemNavItems.map((item) => (
          <SideLink key={item.to} {...item} collapsed={collapsed} />
        ))}
      </nav>

      <PageTemplateDialog
        open={templateDialogOpen}
        onOpenChange={setTemplateDialogOpen}
        onSelectTemplate={handleSelectTemplate}
      />
    </aside>
  )
}

/** One place in the program. NavLink sets aria-current on the open one. */
function SideLink({
  to,
  label,
  icon: Icon,
  collapsed,
}: {
  to: string
  label: string
  icon: LucideIcon
  collapsed: boolean
}) {
  const link = (
    <NavLink to={to} end={to === '/'} className="fr-nav-link" aria-label={label}>
      <Icon className="fr-icon" />
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  )
  return collapsed ? (
    <SimpleTooltip content={label} side="right">
      {link}
    </SimpleTooltip>
  ) : (
    link
  )
}

// ---------------------------------------------------------------------------
// Status Bar
// ---------------------------------------------------------------------------

function StatusBar() {
  const [version, setVersion] = useState('')
  useEffect(() => {
    window.api?.app?.getVersion?.().then(setVersion).catch(() => {})
  }, [])
  const notificationCount = useUIStore((s) => s.notificationCount)
  const tileStatuses = useTileStore((s) => s.tileStatuses)
  const macroSession = useMacroPlaybackStore((s) => s.activeSession)
  const abortMacro = useMacroPlaybackStore((s) => s.abort)
  const tasks = useScheduleStore((s) => s.tasks)
  const telemetry = useSystemTelemetry()

  // Derive aggregate status from all tile statuses
  const statusValues = Object.values(tileStatuses)
  const hasError = statusValues.some((s) => s === 'error')
  const hasRunning = statusValues.some((s) => s === 'running') || macroSession !== null
  const statusLabel = hasError ? 'Problem' : macroSession ? `Macro: ${macroSession.label}` : hasRunning ? 'Running' : 'Ready'

  // Find the next scheduled task that is enabled and has a next-run timestamp.
  const nextTask = (() => {
    const now = Date.now()
    let soonest: { name: string; at: number } | null = null
    for (const t of tasks) {
      if (!t.enabled || !t.nextRunAt) continue
      const at = new Date(t.nextRunAt).getTime()
      if (Number.isNaN(at) || at < now) continue
      if (!soonest || at < soonest.at) soonest = { name: t.name, at }
    }
    return soonest
  })()
  const nextTaskRelative = nextTask ? formatRelativeTime(nextTask.at - Date.now()) : null

  return (
    <footer className="deck-status">
      <span role="status" className={cn('max-w-[280px] truncate', hasError && 'text-danger', hasRunning && 'text-text')}>
        {statusLabel}
      </span>
      {macroSession && (
        <button
          onClick={() => abortMacro()}
          className="flex h-6 items-center gap-1 rounded-check border border-edge px-2 text-text hover:bg-hover"
          title="Stop the macro (Esc)"
        >
          <Square className="size-2.5" aria-hidden /> Stop
        </button>
      )}

      <div className="ml-auto flex items-center gap-4 tabular-nums">
        {nextTask && nextTaskRelative && (
          <span title={`${nextTask.name}, ${new Date(nextTask.at).toLocaleString()}`}>Next task in {nextTaskRelative}</span>
        )}
        {telemetry && (
          <span title={`Processor ${telemetry.cpuPct}%, memory ${telemetry.ramUsedGb} of ${telemetry.ramTotalGb} GB`}>
            CPU {telemetry.cpuPct}%, RAM {telemetry.ramPct}%
          </span>
        )}
        {notificationCount > 0 && (
          <span className="flex items-center gap-1 text-text-2">
            <Bell className="size-3" aria-hidden /> {notificationCount > 99 ? '99+' : notificationCount} new
          </span>
        )}
        {version && <span>{version}</span>}
      </div>
    </footer>
  )
}

/** Compact relative time for "next fire": "23 min", "2 h" */
function formatRelativeTime(ms: number): string {
  if (ms < 60_000) return `${Math.max(0, Math.floor(ms / 1000))} s`
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)} min`
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)} h`
  return `${Math.floor(ms / 86_400_000)} days`
}

// ---------------------------------------------------------------------------
// MainLayout
// ---------------------------------------------------------------------------

const NARROW = window.matchMedia('(max-width: 47.5em)')
function watchNarrow(changed: () => void): () => void {
  NARROW.addEventListener('change', changed)
  return () => NARROW.removeEventListener('change', changed)
}

export default function MainLayout(): React.ReactElement {
  // Listen for navigation events from the main process (tray menu, hotkeys)
  useIPCNavigation()

  const sidebarPosition = useSettingsStore((s) => s.settings.sidebarPosition)
  // Kept across restarts by the settings store.
  // Zoomed in, or in a small window, there is no room for the names.
  const narrow = useSyncExternalStore(watchNarrow, () => NARROW.matches)
  const chosen = useSettingsStore((s) => s.settings.sidebarCollapsed)
  const collapsed = narrow || chosen
  const updateSetting = useSettingsStore((s) => s.updateSetting)

  return (
    <>
      <a className="fr-skip" href="#main" onClick={(e) => {
        // The address after # belongs to the router.
        e.preventDefault()
        document.getElementById('main')?.focus()
      }}>
        Skip to the content
      </a>
      <div className={cn('fr-app deck-app', collapsed && 'fr-app-rail')} data-side={sidebarPosition}>
        <TopBar collapsed={collapsed} onToggle={() => updateSetting('sidebarCollapsed', !collapsed)} />
        <Sidebar collapsed={collapsed} />
        <main className="fr-work" id="main" tabIndex={-1}>
          <div className="h-full overflow-y-auto">
            <Outlet />
          </div>
        </main>
      </div>
      <StatusBar />
    </>
  )
}
