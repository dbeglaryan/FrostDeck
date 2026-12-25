import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { pageTransition } from '@/design-system/animations'
import {
  Switch,
  Slider,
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
} from '@/components/ui'
import { useSettingsStore } from '@/stores/settingsStore'
import {
  Keyboard,
  AlertTriangle,
  RotateCcw,
  Download,
  Upload,
  Info,
  Bug,
  BookOpen,
  Github,
  Archive,
  Database,
  Sparkles,
  Check,
  Loader2,
  Search as SearchIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Shared sub-components
// ---------------------------------------------------------------------------

function SettingRow({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between py-3">
      <div className="min-w-0 flex-1 sm:mr-4">
        <div className="text-note font-medium text-text">
          {label}
        </div>
        {description && (
          <div className="text-small text-text-3 mt-0.5">
            {description}
          </div>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function SettingSection({
  id,
  title,
  icon,
  children,
}: {
  /** Anchor id used by the sticky section rail to scroll to this section. */
  id?: string
  title: string
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <GlassPanel
      variant="tile"
      id={id ? `section-${id}` : undefined}
      className="rounded-panel p-4 sm:p-5 mb-4 scroll-mt-4"
      data-setting-section-title={title}
    >
      <h3 className="text-body font-semibold text-text mb-3 flex items-center gap-2">
        {icon}
        {title}
      </h3>
      <div className="divide-y divide-line">{children}</div>
    </GlassPanel>
  )
}

function formatHotkey(accel: string): string {
  return accel
    .replace('CommandOrControl', 'Ctrl')
    .replace('Control', 'Ctrl')
    .replace('Meta', 'Cmd')
}

// ---------------------------------------------------------------------------
// Confirm Dialog wrapper
// ---------------------------------------------------------------------------

function ConfirmButton({
  label,
  description,
  confirmLabel,
  variant = 'danger',
  onConfirm,
}: {
  label: string
  description: string
  confirmLabel: string
  variant?: 'primary' | 'danger'
  onConfirm: () => void
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={variant === 'danger' ? 'danger' : 'secondary'} size="sm">
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button
              variant={variant === 'danger' ? 'danger' : 'primary'}
              size="sm"
              onClick={onConfirm}
            >
              {confirmLabel}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Keyboard Shortcuts Editor
// ---------------------------------------------------------------------------

interface ShortcutDef {
  id: string
  label: string
  description: string
  category: 'General' | 'Workflow Editor' | 'Dashboard' | 'Navigation'
  settingKey?: 'hotkeyToggle' | 'hotkeyCommandPalette' | 'hotkeyQuickRecord'
  defaultValue: string
}

const SHORTCUT_DEFINITIONS: ShortcutDef[] = [
  // General
  { id: 'toggle-window', label: 'Show / hide window', description: 'Toggle app visibility', category: 'General', settingKey: 'hotkeyToggle', defaultValue: 'CommandOrControl+Space' },
  { id: 'command-palette', label: 'Command palette', description: 'Open the command palette', category: 'General', settingKey: 'hotkeyCommandPalette', defaultValue: 'CommandOrControl+Shift+K' },
  { id: 'quick-record', label: 'Quick record', description: 'Start recording a macro', category: 'General', settingKey: 'hotkeyQuickRecord', defaultValue: 'CommandOrControl+Shift+R' },
  { id: 'settings', label: 'Open settings', description: 'Navigate to settings', category: 'General', defaultValue: 'CommandOrControl+,' },
  // Workflow Editor
  { id: 'wf-save', label: 'Save workflow', description: 'Save the current workflow', category: 'Workflow Editor', defaultValue: 'CommandOrControl+S' },
  { id: 'wf-undo', label: 'Undo', description: 'Undo the last action', category: 'Workflow Editor', defaultValue: 'CommandOrControl+Z' },
  { id: 'wf-redo', label: 'Redo', description: 'Redo the last undone action', category: 'Workflow Editor', defaultValue: 'CommandOrControl+Shift+Z' },
  { id: 'wf-delete-node', label: 'Delete Node', description: 'Delete selected node', category: 'Workflow Editor', defaultValue: 'Delete' },
  // Dashboard
  { id: 'dash-new-tile', label: 'New tile', description: 'Add a new tile', category: 'Dashboard', defaultValue: 'CommandOrControl+N' },
  { id: 'dash-search', label: 'Search tiles', description: 'Focus the search bar', category: 'Dashboard', defaultValue: 'CommandOrControl+F' },
  { id: 'dash-edit-mode', label: 'Toggle edit mode', description: 'Enable or disable edit mode', category: 'Dashboard', defaultValue: 'CommandOrControl+E' },
  // Navigation
  { id: 'nav-home', label: 'Go Home', description: 'Navigate to the dashboard', category: 'Navigation', defaultValue: 'CommandOrControl+H' },
  { id: 'nav-terminal', label: 'Open terminal', description: 'Navigate to the terminal', category: 'Navigation', defaultValue: 'CommandOrControl+T' },
  { id: 'nav-snippets', label: 'Open snippets', description: 'Navigate to snippets', category: 'Navigation', defaultValue: 'CommandOrControl+Shift+S' },
]

const SHORTCUT_CATEGORIES = ['General', 'Workflow Editor', 'Dashboard', 'Navigation'] as const

const SHORTCUTS_STORAGE_KEY = 'frostdeck-keyboard-shortcuts'

function loadCustomShortcuts(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveCustomShortcuts(shortcuts: Record<string, string>) {
  try {
    localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(shortcuts))
  } catch { /* ignore */ }
}

function KeyboardShortcutsEditor({
  updateHotkey,
  settings,
}: {
  updateHotkey: (key: 'hotkeyToggle' | 'hotkeyCommandPalette' | 'hotkeyQuickRecord', value: string) => void
  settings: { hotkeyToggle: string; hotkeyCommandPalette: string; hotkeyQuickRecord: string }
}) {
  const [customShortcuts, setCustomShortcuts] = useState<Record<string, string>>(loadCustomShortcuts)
  const [activeCategory, setActiveCategory] = useState<string>('General')
  const [recordingId, setRecordingId] = useState<string | null>(null)
  const [conflict, setConflict] = useState<string | null>(null)

  const getShortcutValue = useCallback(
    (def: ShortcutDef): string => {
      if (def.settingKey) {
        return settings[def.settingKey]
      }
      return customShortcuts[def.id] ?? def.defaultValue
    },
    [settings, customShortcuts]
  )

  const allShortcutValues = useMemo(() => {
    const map: Record<string, string> = {}
    for (const def of SHORTCUT_DEFINITIONS) {
      map[def.id] = getShortcutValue(def)
    }
    return map
  }, [getShortcutValue])

  const detectConflict = useCallback(
    (newValue: string, excludeId: string): string | null => {
      for (const def of SHORTCUT_DEFINITIONS) {
        if (def.id === excludeId) continue
        const existing = allShortcutValues[def.id]
        if (existing === newValue) return def.label
      }
      return null
    },
    [allShortcutValues]
  )

  const handleShortcutChange = useCallback(
    (def: ShortcutDef, newValue: string) => {
      const conflictLabel = detectConflict(newValue, def.id)
      if (conflictLabel) {
        setConflict(`"${formatHotkey(newValue)}" is already used by "${conflictLabel}"`)
        setTimeout(() => setConflict(null), 3000)
        return
      }

      if (def.settingKey) {
        updateHotkey(def.settingKey, newValue)
      } else {
        const next = { ...customShortcuts, [def.id]: newValue }
        setCustomShortcuts(next)
        saveCustomShortcuts(next)
      }
    },
    [customShortcuts, detectConflict, updateHotkey]
  )

  const handleResetAll = useCallback(() => {
    setCustomShortcuts({})
    saveCustomShortcuts({})
    updateHotkey('hotkeyToggle', 'CommandOrControl+Space')
    updateHotkey('hotkeyCommandPalette', 'CommandOrControl+Shift+K')
    updateHotkey('hotkeyQuickRecord', 'CommandOrControl+Shift+R')
  }, [updateHotkey])

  const filtered = SHORTCUT_DEFINITIONS.filter((d) => d.category === activeCategory)

  return (
    <div className="space-y-3">
      {conflict && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-small border border-edge text-warn text-small">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {conflict}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1">
          {SHORTCUT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`
                px-2.5 py-1 rounded-small text-small font-medium transition-colors
 ${
                  activeCategory === cat
                    ? 'bg-clear text-accent'
                    : 'text-text-3 hover:text-text-2 hover:bg-hover'
                }
              `}
            >
              {cat}
            </button>
          ))}
        </div>
        <Button variant="ghost" size="sm" className="h-7 text-small gap-1 self-start sm:self-auto" onClick={handleResetAll}>
          <RotateCcw className="h-3 w-3" />
          Reset all
        </Button>
      </div>

      <div className="rounded-small border border-edge overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead>
            <tr className="bg-hover">
              <th className="text-left text-small font-medium text-text-3 px-3 py-2">Action</th>
              <th className="text-left text-small font-medium text-text-3 px-3 py-2 w-[180px]">Shortcut</th>
              <th className="w-[80px] px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.map((def) => (
              <tr key={def.id} className="hover:bg-hover transition-colors">
                <td className="px-3 py-2">
                  <div className="text-small font-medium text-text">
                    {def.label}
                  </div>
                  <div className="text-small text-text-3">{def.description}</div>
                </td>
                <td className="px-3 py-2">
                  <ShortcutRecorder
                    value={getShortcutValue(def)}
                    isRecording={recordingId === def.id}
                    onStartRecording={() => setRecordingId(def.id)}
                    onStopRecording={() => setRecordingId(null)}
                    onChange={(v) => {
                      handleShortcutChange(def, v)
                      setRecordingId(null)
                    }}
                  />
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    onClick={() => setRecordingId(def.id)}
                    className="text-small text-text-3 hover:text-accent transition-colors"
                  >
                    Record
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ShortcutRecorder({
  value,
  isRecording,
  onStartRecording,
  onStopRecording,
  onChange,
}: {
  value: string
  isRecording: boolean
  onStartRecording: () => void
  onStopRecording: () => void
  onChange: (v: string) => void
}) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isRecording) return
      e.preventDefault()
      e.stopPropagation()

      const parts: string[] = []
      if (e.ctrlKey || e.metaKey) parts.push('CommandOrControl')
      if (e.shiftKey) parts.push('Shift')
      if (e.altKey) parts.push('Alt')

      const key = e.key
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return

      parts.push(key.length === 1 ? key.toUpperCase() : key)
      onChange(parts.join('+'))
    },
    [isRecording, onChange]
  )

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onStartRecording}
      onBlur={onStopRecording}
      onKeyDown={handleKeyDown}
      className={`
        px-2 py-1 rounded-small text-center cursor-pointer text-small font-mono transition-colors
        border
 ${
          isRecording
            ? 'bg-clear border-control text-accent'
            : 'bg-hover border-edge text-text-2'
        }
      `}
    >
      {isRecording ? 'Press keys...' : formatHotkey(value)}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Backup & Restore
// ---------------------------------------------------------------------------

const BACKUP_STORAGE_KEY = 'frostdeck-backup-settings'

function loadBackupSettings(): { lastBackup: string | null } {
  try {
    const raw = localStorage.getItem(BACKUP_STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return { lastBackup: null }
}

function saveBackupSettings(s: { lastBackup: string | null }) {
  try { localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(s)) } catch { /* ignore */ }
}

function BackupRestoreSection() {
  const [backupSettings, setBackupSettings] = useState(loadBackupSettings)
  const [isCreating, setIsCreating] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)

  const updateBackupSettings = useCallback(
    (updates: Partial<typeof backupSettings>) => {
      const next = { ...backupSettings, ...updates }
      setBackupSettings(next)
      saveBackupSettings(next)
    },
    [backupSettings]
  )

  const handleCreateBackup = useCallback(async () => {
    setIsCreating(true)
    try {
      // Gather all data from localStorage and settings
      const backupData: Record<string, unknown> = {}
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith('frostdeck')) {
          try { backupData[key] = JSON.parse(localStorage.getItem(key) || '') } catch {
            backupData[key] = localStorage.getItem(key)
          }
        }
      }

      // Also include settings from the DB
      try {
        const dbSettings = await window.api.settings.getAll()
        backupData['__db_settings__'] = dbSettings
      } catch { /* ignore */ }

      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `frostdeck-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)

      updateBackupSettings({ lastBackup: new Date().toISOString() })
    } catch (err) {
      console.error('Backup failed:', err)
    } finally {
      setIsCreating(false)
    }
  }, [updateBackupSettings])

  const handleRestore = useCallback(async () => {
    setIsRestoring(true)
    try {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = '.json'
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0]
        if (!file) return
        try {
          const text = await file.text()
          const data = JSON.parse(text)
          for (const [key, value] of Object.entries(data)) {
            if (key === '__db_settings__') {
              // Restore DB settings
              if (value && typeof value === 'object') {
                for (const [sk, sv] of Object.entries(value as Record<string, unknown>)) {
                  await window.api.settings.set(sk, sv).catch(() => {})
                }
              }
            } else {
              localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
            }
          }
          // Reload to apply
          window.location.reload()
        } catch (err) {
          console.error('Failed to parse backup file:', err)
        }
      }
      input.click()
    } finally {
      setIsRestoring(false)
    }
  }, [])

  return (
    <>
      <SettingRow label="Save settings to a file" description="Settings only. For pages, tiles and workflows use Import / export">
        <Button variant="secondary" size="sm" onClick={handleCreateBackup} disabled={isCreating}>
          <Download className="h-3.5 w-3.5" />
          {isCreating ? 'Saving...' : 'Save'}
        </Button>
      </SettingRow>
      <SettingRow label="Load settings from a file" description="Use a file you saved here before">
        <Button variant="secondary" size="sm" onClick={handleRestore} disabled={isRestoring}>
          <Upload className="h-3.5 w-3.5" />
          {isRestoring ? 'Loading...' : 'Load'}
        </Button>
      </SettingRow>
      {backupSettings.lastBackup && (
        <SettingRow label="Last saved" description="When you last saved your settings to a file">
          <span className="text-small text-text-3 font-mono">
            {new Date(backupSettings.lastBackup).toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </SettingRow>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function SettingsPage() {
  const settings = useSettingsStore((s) => s.settings)
  const updateSetting = useSettingsStore((s) => s.updateSetting)
  const resetSettings = useSettingsStore((s) => s.resetSettings)
  const navigate = useNavigate()

  const [version, setVersion] = useState('')
  const [dbPath, setDbPath] = useState('')
  const [actualAutoLaunch, setActualAutoLaunch] = useState(settings.startWithOS)
  // tileGridColumns is now a first-class setting — read from the store.
  const tileGridColumns = settings.tileGridColumns

  useEffect(() => {
    window.api.app.getVersion().then(setVersion).catch(() => {})
    window.api.app.getDbPath().then((p) => {
      setDbPath(p)
    }).catch(() => {})
    window.api.app.getAutoLaunch()
      .then((enabled) => setActualAutoLaunch(enabled))
      .catch(() => {})
  }, [])

  const updateHotkey = useCallback(
    (key: 'hotkeyToggle' | 'hotkeyCommandPalette' | 'hotkeyQuickRecord', value: string) => {
      updateSetting(key, value)
      setTimeout(() => {
        window.api.app.reregisterHotkeys().catch(() => {})
      }, 100)
    },
    [updateSetting]
  )

  const handleAutoLaunchToggle = useCallback(
    (checked: boolean) => {
      updateSetting('startWithOS', checked)
      setActualAutoLaunch(checked)
      window.api.app.setAutoLaunch(checked).catch(() => {})
    },
    [updateSetting]
  )

  const handleTileGridColumnsChange = useCallback(
    (cols: number) => {
      updateSetting('tileGridColumns', cols)
    },
    [updateSetting],
  )

  const handleClearHistory = useCallback(() => {
    window.api.history.clear().catch(() => {})
  }, [])

  const handleResetSettings = useCallback(() => {
    resetSettings()
    window.api.app.reregisterHotkeys().catch(() => {})
  }, [resetSettings])

  const [updateStatus, setUpdateStatus] = useState('Looks for a new release on GitHub')
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false)
  const handleCheckUpdates = useCallback(async () => {
    setIsCheckingUpdates(true)
    try {
      const result = await window.api.app.checkForUpdates()
      if (!result.success) setUpdateStatus('Could not check. Is this computer online?')
      else if (result.version && result.version !== version) setUpdateStatus(`Version ${result.version} is available`)
      else setUpdateStatus('You have the newest version')
    } catch {
      setUpdateStatus('Updates work only in the installed program')
    } finally {
      setIsCheckingUpdates(false)
    }
  }, [version])

  // Search & section-rail state
  const [searchQuery, setSearchQuery] = useState('')
  const [activeSectionId, setActiveSectionId] = useState<string>('general')
  const scrollAreaRef = useRef<HTMLDivElement | null>(null)

  // Track which section is currently in the viewport so the rail highlights it.
  useEffect(() => {
    const root = scrollAreaRef.current
    if (!root) return
    const observer = new IntersectionObserver(
      (entries) => {
        // Pick the topmost intersecting section.
        const visible = entries
          .filter((e) => e.isIntersecting)
          .map((e) => ({ id: e.target.id.replace(/^section-/, ''), top: e.boundingClientRect.top }))
        if (visible.length === 0) return
        visible.sort((a, b) => a.top - b.top)
        setActiveSectionId(visible[0].id)
      },
      { root, rootMargin: '-10% 0px -75% 0px', threshold: 0 },
    )
    const sections = root.querySelectorAll('[id^="section-"]')
    sections.forEach((s) => observer.observe(s))
    return () => observer.disconnect()
  }, [])

  const scrollToSection = useCallback((id: string) => {
    const el = scrollAreaRef.current?.querySelector(`#section-${id}`)
    if (el && el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  // Filter sections by search query — matches section title + setting labels
  // (`data-setting-section-title` + DOM text content). When the user types,
  // sections that don't match get hidden via CSS.
  useEffect(() => {
    const root = scrollAreaRef.current
    if (!root) return
    const q = searchQuery.trim().toLowerCase()
    const sections = root.querySelectorAll<HTMLElement>('[data-setting-section-title]')
    sections.forEach((sec) => {
      if (!q) {
        sec.style.display = ''
        return
      }
      const title = (sec.dataset.settingSectionTitle ?? '').toLowerCase()
      const text = sec.textContent?.toLowerCase() ?? ''
      sec.style.display = title.includes(q) || text.includes(q) ? '' : 'none'
    })
  }, [searchQuery])

  const sectionItems: Array<{ id: string; label: string }> = [
    { id: 'general', label: 'General' },
    { id: 'appearance', label: 'Appearance' },
    { id: 'keyboard', label: 'Keyboard' },
    { id: 'execution', label: 'Execution' },
    { id: 'ai', label: 'AI' },
    { id: 'accessibility', label: 'Accessibility' },
    { id: 'backup', label: 'Settings file' },
    { id: 'data', label: 'Data' },
    { id: 'about', label: 'About' },
  ]

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-hero">
            Settings
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            Configure FrostDeck to work your way
          </p>
        </div>
        {/* Search across every setting in the page */}
        <div className="relative w-[260px] max-w-[40%]">
          <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-3 pointer-events-none" />
          <input
            type="search"
            placeholder="Search settings…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-8 pl-8 pr-2 rounded-small bg-frost border border-control text-note text-text placeholder:text-text-3 focus:border-accent panel-etched"
          />
        </div>
      </div>

      <div className="flex-1 flex min-h-0 overflow-hidden px-7 pb-6 gap-5">
        {/* Sticky left rail: section index */}
        <nav
          className="hidden md:flex shrink-0 w-[152px] flex-col gap-0.5 sticky top-0 self-start pt-1"
          aria-label="Settings sections"
        >
          {sectionItems.map((item) => (
            <button
              key={item.id}
              onClick={() => scrollToSection(item.id)}
              className={cn(
                'text-left px-3 py-1.5 rounded-control text-body border transition-colors',
                activeSectionId === item.id
                  ? 'bg-clear text-text border-control'
                  : 'border-transparent text-text-2 hover:text-text hover:bg-hover',
              )}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div ref={scrollAreaRef} className="flex-1 overflow-y-auto pr-1">
          <div>
          {/* ------------------------------------------------------------------ */}
          {/* General                                                            */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="general" title="General">
            <SettingRow
              label="Start with OS"
              description="Launch FrostDeck automatically when you log in"
            >
              <Switch
                aria-label="Start with OS"
                checked={actualAutoLaunch}
                onCheckedChange={handleAutoLaunchToggle}
              />
            </SettingRow>
            <SettingRow
              label="Minimize to tray on close"
              description="Keep FrostDeck running in the system tray when closed"
            >
              <Switch
                aria-label="Minimize to tray on close"
                checked={settings.minimizeToTray}
                onCheckedChange={(checked) => updateSetting('minimizeToTray', checked)}
              />
            </SettingRow>
            <SettingRow
              label="Always on top"
              description="Keep the FrostDeck window above all other windows"
            >
              <Switch
                aria-label="Always on top"
                checked={settings.alwaysOnTop}
                onCheckedChange={(checked) => updateSetting('alwaysOnTop', checked)}
              />
            </SettingRow>
          </SettingSection>

          {/* ------------------------------------------------------------------ */}
          {/* Appearance                                                         */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="appearance" title="Appearance">
            <SettingRow label="Sidebar position" description="Place the sidebar on the left or right">
              <div className="flex gap-1">
                {(['left', 'right'] as const).map((pos) => (
                  <button
                    key={pos}
                    onClick={() => updateSetting('sidebarPosition', pos)}
                    className={`
                      px-3 py-1 rounded-small text-small font-medium capitalize transition-colors
 ${
                        settings.sidebarPosition === pos
                          ? 'bg-clear text-text ring-1 ring-control'
                          : 'bg-hover text-text-2 hover:bg-hover'
                      }
                    `}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </SettingRow>
            <SettingRow label="Grid zoom" description={`${settings.gridZoom}%`}>
              <div className="w-32">
                <Slider
                  value={[settings.gridZoom]}
                  onValueChange={([value]) => updateSetting('gridZoom', value)}
                  min={50}
                  max={200}
                  step={10}
                />
              </div>
            </SettingRow>
            <SettingRow label="Grid gap" description={`${settings.gridGap}px between tiles`}>
              <div className="w-32">
                <Slider
                  value={[settings.gridGap]}
                  onValueChange={([value]) => updateSetting('gridGap', value)}
                  min={4}
                  max={24}
                  step={2}
                />
              </div>
            </SettingRow>
            <SettingRow label="Dashboard tile columns" description="Number of columns in the tile grid">
              <div className="flex gap-1">
                {([3, 4, 6, 8] as const).map((cols) => (
                  <button
                    key={cols}
                    onClick={() => handleTileGridColumnsChange(cols)}
                    className={`
                      px-3 py-1 rounded-small text-small font-medium transition-colors
 ${
                        tileGridColumns === cols
                          ? 'bg-clear text-text ring-1 ring-control'
                          : 'bg-hover text-text-2 hover:bg-hover'
                      }
                    `}
                  >
                    {cols}
                  </button>
                ))}
              </div>
            </SettingRow>
          </SettingSection>

          {/* ------------------------------------------------------------------ */}
          {/* Keyboard Shortcuts                                                 */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="keyboard" title="Keyboard shortcuts" icon={<Keyboard className="h-4 w-4 text-text-3" />}>
            <div className="py-3">
              <KeyboardShortcutsEditor
                updateHotkey={updateHotkey}
                settings={{
                  hotkeyToggle: settings.hotkeyToggle,
                  hotkeyCommandPalette: settings.hotkeyCommandPalette,
                  hotkeyQuickRecord: settings.hotkeyQuickRecord,
                }}
              />
            </div>
          </SettingSection>

          {/* ------------------------------------------------------------------ */}
          {/* Execution                                                          */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="execution" title="Execution">
            <SettingRow
              label="Confirm before running tiles"
              description="Ask for confirmation before executing tiles"
            >
              <Switch
                aria-label="Confirm before running tiles"
                checked={settings.confirmBeforeRun}
                onCheckedChange={(checked) => updateSetting('confirmBeforeRun', checked)}
              />
            </SettingRow>
          </SettingSection>

          {/* ------------------------------------------------------------------ */}
          {/* AI Integration                                                     */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="ai" title="AI" icon={<Sparkles className="h-4 w-4 text-accent" />}>
            <AiSettingsSection />
          </SettingSection>

          {/* ------------------------------------------------------------------ */}
          {/* Accessibility                                                      */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="accessibility" title="Accessibility">
            <SettingRow
              label="Reduce motion"
              description="Disable animations throughout the app"
            >
              <Switch
                aria-label="Reduce motion"
                checked={settings.reduceMotion}
                onCheckedChange={(checked) => updateSetting('reduceMotion', checked)}
              />
            </SettingRow>
            <SettingRow
              label="Reduce transparency"
              description="A solid background behind dialogs, without blur"
            >
              <Switch
                aria-label="Reduce transparency"
                checked={settings.reduceTransparency}
                onCheckedChange={(checked) => updateSetting('reduceTransparency', checked)}
              />
            </SettingRow>
            <SettingRow
              label="High contrast"
              description="Stronger outlines and brighter text"
            >
              <Switch
                aria-label="High contrast"
                checked={settings.highContrast}
                onCheckedChange={(checked) => updateSetting('highContrast', checked)}
              />
            </SettingRow>
          </SettingSection>

          {/* ------------------------------------------------------------------ */}
          {/* Backup & Restore                                                   */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="backup" title="Settings file" icon={<Archive className="h-4 w-4 text-text-3" />}>
            <BackupRestoreSection />
          </SettingSection>

          {/* ------------------------------------------------------------------ */}
          {/* Data Management                                                    */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="data" title="Data management" icon={<Database className="h-4 w-4 text-text-3" />}>
            <SettingRow label="Database location" description={dbPath || 'Loading...'}>
              <span className="text-small text-text-3 font-mono max-w-[220px] truncate block">
                {dbPath ? dbPath.split(/[/\\]/).pop() : '...'}
              </span>
            </SettingRow>
            <SettingRow
              label="Export all data"
              description="Export pages, tiles, settings and more"
            >
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/import-export')}
              >
                Import / export
              </Button>
            </SettingRow>
            <SettingRow
              label="Clear execution history"
              description="Remove every run of a tile from the History page"
            >
              <ConfirmButton
                label="Clear history"
                description="This will permanently delete all execution history entries. This action cannot be undone."
                confirmLabel="Clear all"
                onConfirm={handleClearHistory}
              />
            </SettingRow>
            <SettingRow
              label="Reset all settings"
              description="Restore every setting to its factory default"
            >
              <ConfirmButton
                label="Reset settings"
                description="All settings will be reverted to their defaults. Your pages, tiles, and workflows will not be affected."
                confirmLabel="Reset"
                onConfirm={handleResetSettings}
              />
            </SettingRow>
          </SettingSection>

          {/* ------------------------------------------------------------------ */}
          {/* About                                                              */}
          {/* ------------------------------------------------------------------ */}
          <SettingSection id="about" title="About" icon={<Info className="h-4 w-4 text-text-3" />}>
            <SettingRow label="App version" description="Current application version">
              <span className="text-note font-mono text-text-2">
                {version || '...'}
              </span>
            </SettingRow>
            <SettingRow label="Check for updates" description={updateStatus}>
              <Button variant="secondary" size="sm" onClick={() => void handleCheckUpdates()} disabled={isCheckingUpdates}>
                {isCheckingUpdates ? 'Checking...' : 'Check for updates'}
              </Button>
            </SettingRow>
            <div className="py-3 flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => window.open('https://github.com/dbeglaryan/frostdeck', '_blank')}
                className="gap-1"
              >
                <Github className="w-3.5 h-3.5" />
                GitHub
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => window.open('https://github.com/dbeglaryan/frostdeck#readme', '_blank')}
                className="gap-1"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Readme
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => window.open('https://github.com/dbeglaryan/frostdeck/issues/new', '_blank')}
                className="gap-1"
              >
                <Bug className="w-3.5 h-3.5" />
                Report bug
              </Button>
            </div>
            <SettingRow label="License" description="Open-source license">
              <span className="text-note text-text-2">
                MIT
              </span>
            </SettingRow>
          </SettingSection>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// AI Settings Section
// ---------------------------------------------------------------------------
// Lets the user paste their OpenAI / Anthropic API keys once, instead of
// having to wire `{{secrets.OPENAI_API_KEY}}` into every AI node manually.
// Keys persist to the encrypted secrets vault and are picked up
// automatically by the LLM client, the AI Chat Completion node, the AI
// Workflow Builder, and the AI Tile Builder.
// ---------------------------------------------------------------------------

function AiSettingsSection() {
  const [openaiKey, setOpenaiKey] = useState('')
  const [anthropicKey, setAnthropicKey] = useState('')
  const [openaiHas, setOpenaiHas] = useState(false)
  const [anthropicHas, setAnthropicHas] = useState(false)
  const [showOpenai, setShowOpenai] = useState(false)
  const [showAnthropic, setShowAnthropic] = useState(false)
  const [savingProvider, setSavingProvider] = useState<'openai' | 'anthropic' | null>(null)
  const [testing, setTesting] = useState<'openai' | 'anthropic' | null>(null)
  const [testResult, setTestResult] = useState<{ provider: string; ok: boolean; msg: string } | null>(null)

  // Load availability on mount — keys are encrypted so we never show them,
  // just a "configured ✓" status.
  useEffect(() => {
    const api = (window as Window & {
      api?: { app?: { llm?: { availability?: () => Promise<{ openai: boolean; anthropic: boolean }> } } }
    }).api
    api?.app?.llm?.availability?.()
      .then((res) => {
        setOpenaiHas(res.openai)
        setAnthropicHas(res.anthropic)
      })
      .catch(() => {})
  }, [])

  const saveKey = useCallback(async (provider: 'openai' | 'anthropic', value: string) => {
    if (!value.trim()) return
    setSavingProvider(provider)
    const key = provider === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY'
    try {
      await window.api.secrets.set(key, value.trim())
      if (provider === 'openai') { setOpenaiKey(''); setOpenaiHas(true) }
      else { setAnthropicKey(''); setAnthropicHas(true) }
    } catch (err) {
      console.error('Failed to save API key:', err)
    } finally {
      setSavingProvider(null)
    }
  }, [])

  const removeKey = useCallback(async (provider: 'openai' | 'anthropic') => {
    const key = provider === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY'
    try {
      await window.api.secrets.delete(key)
      if (provider === 'openai') setOpenaiHas(false)
      else setAnthropicHas(false)
    } catch { /* ignore */ }
  }, [])

  const testProvider = useCallback(async (provider: 'openai' | 'anthropic') => {
    setTesting(provider)
    setTestResult(null)
    const api = (window as Window & {
      api?: { app?: { llm?: {
        complete?: (req: unknown) => Promise<{ ok: boolean; error?: string; content?: string }>
      } } }
    }).api
    try {
      const res = await api?.app?.llm?.complete?.({
        provider,
        model: provider === 'openai' ? 'gpt-4o-mini' : 'claude-3-5-haiku-20241022',
        messages: [
          { role: 'system', content: 'Reply with just the word "pong".' },
          { role: 'user', content: 'ping' },
        ],
        temperature: 0,
        maxTokens: 10,
      })
      if (res?.ok) {
        setTestResult({ provider, ok: true, msg: `Responded: "${String(res.content).slice(0, 60)}"` })
      } else {
        setTestResult({ provider, ok: false, msg: res?.error ?? 'Unknown error' })
      }
    } catch (err) {
      setTestResult({ provider, ok: false, msg: err instanceof Error ? err.message : String(err) })
    } finally {
      setTesting(null)
    }
  }, [])

  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-text-3 leading-relaxed">
        Add your API keys once and every AI feature (Chat node, Workflow Builder, Tile Builder) uses them automatically.
        Keys are stored encrypted in the local secrets vault, never sent anywhere except the provider you&rsquo;re calling.
      </p>

      {/* OpenAI */}
      <div className="rounded-small border border-edge bg-frost p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-note font-medium">OpenAI</span>
            {openaiHas && (
              <span className="flex items-center gap-1 text-small px-1.5 py-0.5 rounded-check text-ok">
                <Check className="w-2.5 h-2.5" /> Configured
              </span>
            )}
          </div>
          <span className="text-small text-text-3">
            <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" className="hover:underline">Get key →</a>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type={showOpenai ? 'text' : 'password'}
            value={openaiKey}
            onChange={(e) => setOpenaiKey(e.target.value)}
            placeholder={openaiHas ? '•••••••••••• (replace key)' : 'sk-proj-…'}
            className="flex-1 font-mono text-small"
            onKeyDown={(e) => { if (e.key === 'Enter') void saveKey('openai', openaiKey) }}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowOpenai((v) => !v)}
            title={showOpenai ? 'Hide key' : 'Show key'}
          >
            {showOpenai ? 'Hide' : 'Show'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!openaiKey.trim() || savingProvider === 'openai'}
            onClick={() => void saveKey('openai', openaiKey)}
          >
            {savingProvider === 'openai' ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Save'}
          </Button>
        </div>
        {openaiHas && (
          <div className="flex items-center gap-2 mt-2">
            <Button variant="ghost" size="sm" onClick={() => void testProvider('openai')} disabled={testing === 'openai'}>
              {testing === 'openai' ? <><Loader2 className="w-3 h-3 animate-spin" /> Testing…</> : 'Test key'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void removeKey('openai')}>Remove</Button>
          </div>
        )}
      </div>

      {/* Anthropic */}
      <div className="rounded-small border border-edge bg-frost p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-note font-medium">Anthropic (Claude)</span>
            {anthropicHas && (
              <span className="flex items-center gap-1 text-small px-1.5 py-0.5 rounded-check text-ok">
                <Check className="w-2.5 h-2.5" /> Configured
              </span>
            )}
          </div>
          <span className="text-small text-text-3">
            <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer" className="hover:underline">Get key →</a>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type={showAnthropic ? 'text' : 'password'}
            value={anthropicKey}
            onChange={(e) => setAnthropicKey(e.target.value)}
            placeholder={anthropicHas ? '•••••••••••• (replace key)' : 'sk-ant-…'}
            className="flex-1 font-mono text-small"
            onKeyDown={(e) => { if (e.key === 'Enter') void saveKey('anthropic', anthropicKey) }}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAnthropic((v) => !v)}
            title={showAnthropic ? 'Hide key' : 'Show key'}
          >
            {showAnthropic ? 'Hide' : 'Show'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!anthropicKey.trim() || savingProvider === 'anthropic'}
            onClick={() => void saveKey('anthropic', anthropicKey)}
          >
            {savingProvider === 'anthropic' ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Save'}
          </Button>
        </div>
        {anthropicHas && (
          <div className="flex items-center gap-2 mt-2">
            <Button variant="ghost" size="sm" onClick={() => void testProvider('anthropic')} disabled={testing === 'anthropic'}>
              {testing === 'anthropic' ? <><Loader2 className="w-3 h-3 animate-spin" /> Testing…</> : 'Test key'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void removeKey('anthropic')}>Remove</Button>
          </div>
        )}
      </div>

      {testResult && (
        <div
          className={`rounded-small px-3 py-2 text-small ${
            testResult.ok
              ? 'text-ok border border-edge'
              : 'text-danger border border-danger'
          }`}
        >
          <strong>{testResult.provider.toUpperCase()}:</strong> {testResult.msg}
        </div>
      )}
    </div>
  )
}
