// ---------------------------------------------------------------------------
// FrostDeck  -  Tile Editor Dialog
// ---------------------------------------------------------------------------

import React, { useState, useCallback, useEffect } from 'react'
import type { Tile, TileType, TileSize, IconConfig } from '@/types'
import { useTileStore } from '@/stores/tileStore'
import { usePageStore } from '@/stores/pageStore'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
  Input,
  Textarea,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@/components/ui'
import { cn } from '@/lib/utils'
import { IconPicker } from '@/components/common/IconPicker'
import { EmojiPicker } from '@/components/common/EmojiPicker'
import { MultiActionEditor } from './MultiActionEditor'
import { TilePreviewCard } from './TilePreviewCard'
import { TileIcon } from './TileIcon'
import { TILE_TEMPLATES, TEMPLATE_CATEGORIES, type TileTemplate } from './tile-templates'
import { Sparkles } from 'lucide-react'
import { CodeEditor } from '@/components/common/CodeEditor'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TILE_TYPES: { value: TileType; label: string }[] = [
  { value: 'web-link', label: 'Web link' },
  { value: 'program', label: 'Program' },
  { value: 'script', label: 'Script' },
  { value: 'folder', label: 'Folder' },
  { value: 'file', label: 'File' },
  { value: 'system-action', label: 'System action' },
  { value: 'macro', label: 'Macro' },
  { value: 'workflow', label: 'Workflow' },
  { value: 'cli-command', label: 'CLI command' },
  { value: 'api-endpoint', label: 'API endpoint' },
  { value: 'webhook', label: 'Webhook' },
  { value: 'snippet', label: 'Snippet' },
  { value: 'group', label: 'Group' },
  { value: 'separator', label: 'Separator' },
  { value: 'multi-action', label: 'Multi action' },
  { value: 'widget-clock', label: 'Widget: Clock' },
  { value: 'widget-system', label: 'Widget: System' },
  { value: 'widget-weather', label: 'Widget: Weather' },
  { value: 'widget-notes', label: 'Widget: Notes' },
  { value: 'widget-countdown', label: 'Widget: Countdown' },
  { value: 'widget-webpage', label: 'Widget: Webpage' },
]

const SCRIPT_LANGUAGES = [
  { value: 'powershell', label: 'PowerShell' },
  { value: 'bash', label: 'Bash' },
  { value: 'python', label: 'Python' },
  { value: 'node', label: 'Node.js' },
  { value: 'cmd', label: 'CMD' },
] as const

/** Map script language value to CodeEditor language id */
function editorLanguage(lang: string): string {
  switch (lang) {
    case 'powershell': return 'powershell'
    case 'bash':       return 'shell'
    case 'python':     return 'python'
    case 'node':       return 'javascript'
    case 'cmd':        return 'bat'
    default:           return 'plaintext'
  }
}

const PRESET_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e',
  '#64748b', '#1e293b', '#0f172a', null, // null = no color / default
] as const

// ---------------------------------------------------------------------------
// Visual Size Picker
// ---------------------------------------------------------------------------

function SizePicker({ value, onChange }: { value: TileSize; onChange: (s: TileSize) => void }) {
  const sizes: { value: TileSize; cols: number; rows: number }[] = [
    { value: '1x1', cols: 1, rows: 1 },
    { value: '2x1', cols: 2, rows: 1 },
    { value: '1x2', cols: 1, rows: 2 },
    { value: '2x2', cols: 2, rows: 2 },
    { value: '3x1', cols: 3, rows: 1 },
    { value: '3x2', cols: 3, rows: 2 },
    { value: '4x1', cols: 4, rows: 1 },
  ]
  return (
    <div className="flex flex-wrap gap-2">
      {sizes.map((s) => (
        <button
          key={s.value}
          type="button"
          onClick={() => onChange(s.value)}
          className={cn(
            'border rounded-small p-1.5 transition-colors',
            value === s.value
              ? 'border-control bg-clear'
              : 'border-edge hover:border-control',
          )}
          title={s.value}
        >
          <div
            className="grid gap-0.5"
            style={{
              gridTemplateColumns: `repeat(${s.cols}, 12px)`,
              gridTemplateRows: `repeat(${s.rows}, 12px)`,
            }}
          >
            {Array.from({ length: s.cols * s.rows }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  'rounded-check',
                  value === s.value
                    ? 'bg-accent'
                    : 'bg-text-3/25',
                )}
              />
            ))}
          </div>
        </button>
      ))}
    </div>
  )
}

function getFileFilters(tileType: TileType) {
  switch (tileType) {
    case 'program':
      return [{ name: 'Programs', extensions: ['exe', 'bat', 'cmd', 'lnk', 'msi'] }]
    case 'script':
      return [{ name: 'Scripts', extensions: ['ps1', 'bat', 'cmd', 'sh', 'py', 'js', 'ts'] }]
    default:
      return undefined // no filter for file type
  }
}

function targetLabel(type: TileType): string {
  switch (type) {
    case 'web-link':
    case 'api-endpoint':
    case 'webhook':
      return 'URL'
    case 'program':
    case 'file':
    case 'folder':
      return 'Path'
    case 'script':
    case 'cli-command':
    case 'snippet':
      return 'Script / Command'
    default:
      return 'Target'
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TileEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Pass an existing tile to edit; omit for create mode */
  tile?: Tile | null
}

// ---------------------------------------------------------------------------
// Form state
// ---------------------------------------------------------------------------

interface MultiActionItem {
  id: string
  type: TileType
  target: string
  delay: number
  errorHandling: 'continue' | 'stop'
  config: Record<string, unknown>
}

interface FormState {
  name: string
  description: string
  type: TileType
  target: string
  iconType: IconConfig['type']
  iconValue: string
  size: TileSize
  color: string
  confirmBeforeRun: boolean
  runAsAdmin: boolean
  timeout: number
  tags: string
  actions: MultiActionItem[]
  notesContent: string
  // Weather widget config
  weatherApiKey: string
  weatherLocation: string
  weatherUnits: string
  // Program tile config
  args: string
  cwd: string
  waitForExit: boolean
  // Web-link config
  incognito: boolean
  // Script tile config
  scriptLanguage: string
  captureOutput: boolean
  // Webpage widget config
  showControls: boolean
  // API tile config
  method: string
  authToken: string
}

function initialFormState(tile?: Tile | null): FormState {
  if (tile) {
    return {
      name: tile.name,
      description: tile.description,
      type: tile.type,
      target: (tile.config.target as string) ?? '',
      iconType: tile.icon.type,
      iconValue: tile.icon.value,
      size: tile.size,
      color: tile.color,
      confirmBeforeRun: tile.confirmBeforeRun,
      runAsAdmin: (tile.config.runAsAdmin as boolean) ?? false,
      timeout: (tile.config.timeout as number) ?? 0,
      tags: tile.tags.join(', '),
      actions: (tile.config.actions as MultiActionItem[] | undefined) ?? [],
      notesContent: (tile.config.notesContent as string) ?? '',
      // Weather widget config
      weatherApiKey: (tile.config.weatherApiKey as string) ?? '',
      weatherLocation: (tile.config.weatherLocation as string) ?? '',
      weatherUnits: (tile.config.weatherUnits as string) ?? 'metric',
      // Program tile config
      args: (tile.config.args as string) ?? '',
      cwd: (tile.config.cwd as string) ?? '',
      waitForExit: (tile.config.waitForExit as boolean) ?? false,
      // Web-link config
      incognito: (tile.config.incognito as boolean) ?? false,
      // Script tile config
      scriptLanguage: (tile.config.language as string) ?? 'powershell',
      captureOutput: (tile.config.captureOutput as boolean) ?? false,
      // Webpage widget config
      showControls: tile.config.showControls !== false,
      // API tile config
      method: (tile.config.method as string) ?? 'GET',
      authToken: (tile.config.authToken as string) ?? '',
    }
  }
  return {
    name: '',
    description: '',
    type: 'web-link',
    target: '',
    iconType: 'lucide',
    iconValue: 'Zap',
    size: '1x1',
    color: '',
    confirmBeforeRun: false,
    runAsAdmin: false,
    timeout: 0,
    tags: '',
    actions: [],
    notesContent: '',
    // Weather widget config
    weatherApiKey: '',
    weatherLocation: '',
    weatherUnits: 'metric',
    // Program tile config
    args: '',
    cwd: '',
    waitForExit: false,
    // Web-link config
    incognito: false,
    // Script tile config
    scriptLanguage: 'powershell',
    captureOutput: false,
    showControls: true,
    method: 'GET',
    authToken: '',
  }
}

/** Extract domain from a URL string */
function extractDomain(url: string): string | null {
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`)
    return u.hostname
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TileEditor({ open, onOpenChange, tile }: TileEditorProps) {
  const isEditMode = !!tile
  const addTile = useTileStore((s) => s.addTile)
  const updateTile = useTileStore((s) => s.updateTile)
  const activePageId = usePageStore((s) => s.activePageId)

  const [form, setForm] = useState<FormState>(() => initialFormState(tile))

  // Reset form when tile changes or dialog opens
  useEffect(() => {
    if (open) {
      setForm(initialFormState(tile))
    }
  }, [open, tile])

  const [iconPickerOpen, setIconPickerOpen] = useState(false)
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false)

  const update = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }, [])

  /** Apply a starter template — overwrites name/type/target/icon/color. */
  const applyTemplate = useCallback((template: TileTemplate) => {
    setForm((prev) => ({
      ...prev,
      name: template.tile.name,
      type: template.tile.type,
      target: template.tile.target,
      iconType: template.tile.icon.type,
      iconValue: template.tile.icon.value,
      color: template.tile.color,
      description: template.tile.description ?? prev.description,
      size: template.tile.size ?? prev.size,
    }))
  }, [])

  const handleFetchFavicon = useCallback(() => {
    const domain = extractDomain(form.target)
    if (!domain) return

    // Check localStorage cache first
    const cacheKey = `favicon_${domain}`
    const cached = localStorage.getItem(cacheKey)
    if (cached) {
      setForm((prev) => ({ ...prev, iconType: 'url' as const, iconValue: cached }))
      return
    }

    const faviconUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=64`
    // Cache and set
    localStorage.setItem(cacheKey, faviconUrl)
    setForm((prev) => ({ ...prev, iconType: 'url' as const, iconValue: faviconUrl }))
  }, [form.target])

  /**
   * Auto-favicon on URL blur when the user hasn't explicitly picked an icon
   * yet. Skip if they're editing an existing tile (respect their choice)
   * or if they've already set a non-default icon.
   */
  const handleUrlBlur = useCallback(() => {
    if (form.type !== 'web-link') return
    if (isEditMode) return
    const isDefaultIcon =
      form.iconType === 'lucide' && (form.iconValue === 'Zap' || form.iconValue === 'Box' || form.iconValue === '')
    if (!isDefaultIcon) return
    handleFetchFavicon()
  }, [form.type, form.iconType, form.iconValue, isEditMode, handleFetchFavicon])

  /**
   * Auto-derive a sensible default name when the user pastes a URL and
   * hasn't typed a name yet ("github.com" → "Github", "app.slack.com" → "Slack").
   */
  const handleUrlBlurAutoName = useCallback(() => {
    if (form.type !== 'web-link' || isEditMode) return
    if (form.name.trim()) return
    const domain = extractDomain(form.target)
    if (!domain) return
    const parts = domain.split('.').filter(Boolean)
    // "app.slack.com" → "Slack"; "github.com" → "Github"; "mail.google.com" → "Google"
    const candidate = parts.length >= 2 ? parts[parts.length - 2] : parts[0]
    if (!candidate) return
    const friendly = candidate.charAt(0).toUpperCase() + candidate.slice(1)
    setForm((prev) => ({ ...prev, name: friendly }))
  }, [form.type, form.target, form.name, isEditMode])

  const handleSave = useCallback(() => {
    // Separators allow empty names; all other types require a name
    if (form.type !== 'separator' && !form.name.trim()) return

    const icon: IconConfig = form.type === 'separator'
      ? { type: 'lucide', value: 'Minus' }
      : { type: form.iconType, value: form.iconValue || 'Zap' }
    const tags = form.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    const extraConfig: Record<string, unknown> = {
      target: form.target,
      runAsAdmin: form.runAsAdmin,
      timeout: form.timeout,
    }
    if (form.type === 'program') {
      extraConfig.args = form.args
      extraConfig.cwd = form.cwd
      extraConfig.waitForExit = form.waitForExit
    }
    if (form.type === 'web-link') {
      extraConfig.incognito = form.incognito
    }
    if (form.type === 'script') {
      extraConfig.language = form.scriptLanguage
      extraConfig.captureOutput = form.captureOutput
    }
    if (form.type === 'multi-action') {
      extraConfig.actions = form.actions
    }
    if (form.type === 'widget-notes') {
      extraConfig.notesContent = form.notesContent
    }
    if (form.type === 'widget-weather') {
      extraConfig.weatherApiKey = form.weatherApiKey
      extraConfig.weatherLocation = form.weatherLocation
      extraConfig.weatherUnits = form.weatherUnits
    }
    if (form.type === 'widget-webpage') {
      extraConfig.url = form.target
      extraConfig.showControls = form.showControls
    }
    if (form.type === 'workflow' || form.type === 'macro') {
      // target is the workflow/macro ID selected from the picker
      extraConfig.workflowId = form.target
      extraConfig.macroId = form.target
    }
    if (form.type === 'api-endpoint') {
      extraConfig.method = form.method
      extraConfig.authToken = form.authToken
    }

    if (isEditMode && tile) {
      updateTile(tile.id, tile.pageId, {
        name: form.name,
        description: form.description,
        type: form.type,
        icon,
        size: form.size,
        color: form.color,
        confirmBeforeRun: form.confirmBeforeRun,
        tags,
        config: {
          ...tile.config,
          ...extraConfig,
        },
      })
    } else if (activePageId) {
      addTile(activePageId, {
        type: form.type,
        name: form.name,
        description: form.description,
        icon,
        size: form.size,
        color: form.color,
        tags,
        config: extraConfig,
      })
    }

    onOpenChange(false)
  }, [form, tile, isEditMode, activePageId, addTile, updateTile, onOpenChange])

  // Global submit on Enter — only when not inside a textarea / Monaco editor.
  const handleRootKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' || e.shiftKey) return
    const target = e.target as HTMLElement | null
    if (!target) return
    if (target.tagName === 'TEXTAREA') return
    if (target.isContentEditable) return
    if (target.closest('.cm-editor')) return
    // Don't interfere with the select popover's enter-to-select
    if (target.closest('[role="listbox"]')) return
    handleSave()
  }, [handleSave])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!w-[min(720px,calc(100vw-3rem))] !max-w-none max-h-[88vh] overflow-hidden flex flex-col gap-3" onKeyDown={handleRootKeyDown}>
        <DialogHeader className="pr-10">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 pt-0.5">
              <DialogTitle>{isEditMode ? 'Edit tile' : 'Create tile'}</DialogTitle>
              <DialogDescription>
                {isEditMode
                  ? 'Modify this tile\'s configuration.'
                  : 'Set up a new tile for your dashboard, or pick a template below.'}
              </DialogDescription>
            </div>
            {/* Live preview — compact, sits clear of the Dialog close button */}
            <div className="shrink-0 mt-1">
              <TilePreviewCard
                name={form.name}
                description={form.description}
                type={form.type}
                target={form.target}
                icon={{
                  type: form.type === 'separator' ? 'lucide' : form.iconType,
                  value: form.type === 'separator' ? 'Minus' : (form.iconValue || 'Zap'),
                }}
                size={form.size}
                color={form.color}
              />
            </div>
          </div>
        </DialogHeader>

        {/* Templates row (only shown when creating new, not editing) */}
        {!isEditMode && <TemplatesStrip applyTemplate={applyTemplate} />}

        {/* Tabs + scrollable content area */}
        <Tabs defaultValue="basic" className="w-full flex-1 min-h-0 flex flex-col">
          <TabsList className="w-full shrink-0">
            <TabsTrigger value="basic" className="flex-1">Basic</TabsTrigger>
            <TabsTrigger value="advanced" className="flex-1">Advanced</TabsTrigger>
            <TabsTrigger value="appearance" className="flex-1">Appearance</TabsTrigger>
          </TabsList>
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 mt-3">

          {/* ---- Basic Tab ---- */}
          <TabsContent value="basic">
            <div className="flex flex-col gap-4">
              <Input
                label={form.type === 'separator' ? 'Label (optional)' : 'Name'}
                placeholder={form.type === 'separator' ? 'Section label...' : 'My tile'}
                value={form.name}
                onChange={(e) => update('name', e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <label className="text-note font-medium text-text-2">
                  Type
                </label>
                <Select value={form.type} onValueChange={(v) => update('type', v as TileType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TILE_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {/* Separator only needs name and type -- hide everything else */}
              {form.type === 'separator' && (
                <p className="text-small text-text-3 italic">
                  Separators display a horizontal line across the grid. The label is optional and will appear centered on the line.
                </p>
              )}
              {form.type !== 'separator' && (
                <>
                  <Textarea
                    label="Description"
                    placeholder="Optional description..."
                    value={form.description}
                    onChange={(e) => update('description', e.target.value)}
                    rows={2}
                  />
                  <div className="flex flex-col gap-1.5">
                    <label className="text-note font-medium text-text-2">
                      {targetLabel(form.type)}
                    </label>
                    <div className="flex gap-2">
                      <Input
                        placeholder={form.type === 'web-link' ? 'https://...' : '/path/to/...'}
                        value={form.target}
                        onChange={(e) => update('target', e.target.value)}
                        onBlur={() => {
                          handleUrlBlur()
                          handleUrlBlurAutoName()
                        }}
                        className="flex-1"
                      />
                      {['program', 'file', 'folder', 'script', 'cli-command'].includes(form.type) && (
                        <Button
                          variant="secondary"
                          size="sm"
                          type="button"
                          onClick={async () => {
                            const path = form.type === 'folder' && window.api.dialog.openDirectory
                              ? await window.api.dialog.openDirectory({ title: 'Select a location' })
                              : await window.api.dialog.openFile({
                                  title: `Select ${form.type}`,
                                  filters: getFileFilters(form.type),
                                })
                            if (path) update('target', path)
                          }}
                        >
                          Browse
                        </Button>
                      )}
                    </div>
                  </div>
                  {/* Multi-action editor */}
                  {form.type === 'multi-action' && (
                    <MultiActionEditor
                      actions={form.actions}
                      onChange={(actions) => update('actions', actions)}
                    />
                  )}
                </>
              )}

              {/* ---- Program-specific config ---- */}
              {form.type === 'program' && (
                <>
                  <Input
                    label="Arguments"
                    placeholder="e.g. --port 3000 --verbose"
                    value={form.args}
                    onChange={(e) => update('args', e.target.value)}
                  />
                  <Input
                    label="Working directory"
                    placeholder="e.g. C:\Projects\MyApp"
                    value={form.cwd}
                    onChange={(e) => update('cwd', e.target.value)}
                  />
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-note font-medium text-text">
                        Run as admin
                      </p>
                      <p className="text-small text-text-3">
                        Elevate privileges when launching
                      </p>
                    </div>
                    <Switch
                      checked={form.runAsAdmin}
                      onCheckedChange={(v) => update('runAsAdmin', !!v)}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-note font-medium text-text">
                        Wait for exit
                      </p>
                      <p className="text-small text-text-3">
                        Block until program closes
                      </p>
                    </div>
                    <Switch
                      checked={form.waitForExit}
                      onCheckedChange={(v) => update('waitForExit', !!v)}
                    />
                  </div>
                </>
              )}

              {/* ---- Web-link-specific config ---- */}
              {form.type === 'web-link' && (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-note font-medium text-text">
                      Open in incognito
                    </p>
                    <p className="text-small text-text-3">
                      Open link in a private/incognito window
                    </p>
                  </div>
                  <Switch
                    checked={form.incognito}
                    onCheckedChange={(v) => update('incognito', !!v)}
                  />
                </div>
              )}

              {/* ---- Script-specific config ---- */}
              {form.type === 'script' && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-note font-medium text-text-2">
                      Language
                    </label>
                    <Select
                      value={form.scriptLanguage}
                      onValueChange={(v) => update('scriptLanguage', v)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SCRIPT_LANGUAGES.map((lang) => (
                          <SelectItem key={lang.value} value={lang.value}>
                            {lang.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-note font-medium text-text-2">
                      Script body
                    </label>
                      <CodeEditor
                        value={form.target}
                        language={editorLanguage(form.scriptLanguage)}
                        onChange={(v) => update('target', v ?? '')}
                      />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-note font-medium text-text">
                        Capture output
                      </p>
                      <p className="text-small text-text-3">
                        Capture stdout/stderr and return in result
                      </p>
                    </div>
                    <Switch
                      checked={form.captureOutput}
                      onCheckedChange={(v) => update('captureOutput', !!v)}
                    />
                  </div>
                </>
              )}

              {/* ---- Webpage widget config ---- */}
              {form.type === 'widget-webpage' && (
                <>
                  <Input
                    label="URL"
                    placeholder="https://example.com"
                    value={form.target}
                    onChange={(e) => update('target', e.target.value)}
                  />
                  <p className="text-small text-text-3 -mt-2">
                    Embeds a live webpage in the tile. Sites that block iframes will show a fallback.
                    Best with 2x2 or larger tiles.
                  </p>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-note font-medium text-text">
                        Show URL bar
                      </p>
                      <p className="text-small text-text-3">
                        Overlay the URL + Open button at the bottom
                      </p>
                    </div>
                    <Switch
                      checked={form.showControls}
                      onCheckedChange={(v) => update('showControls', v)}
                    />
                  </div>
                </>
              )}

              {/* ---- Workflow tile: pick from saved workflows ---- */}
              {form.type === 'workflow' && (
                <WorkflowMacroPicker
                  label="Workflow"
                  fetchItems={async () => {
                    try {
                      const items = await window.api.workflows.getAll() as Array<{ id: string; name: string }>
                      return items.map((w) => ({ value: w.id, label: w.name || 'Untitled' }))
                    } catch { return [] }
                  }}
                  value={form.target}
                  onChange={(v) => update('target', v)}
                  placeholder="Select a workflow..."
                />
              )}

              {/* ---- Macro tile: pick from saved macros ---- */}
              {form.type === 'macro' && (
                <WorkflowMacroPicker
                  label="Macro"
                  fetchItems={async () => {
                    try {
                      const items = (await window.api.macros.getAll()) as Array<{ id: string; name: string }>
                      return items.map((m) => ({ value: m.id, label: m.name || 'Untitled' }))
                    } catch { return [] }
                  }}
                  value={form.target}
                  onChange={(v) => update('target', v)}
                  placeholder="Select a macro..."
                />
              )}

              {/* ---- API Endpoint: method, headers, body, auth ---- */}
              {form.type === 'api-endpoint' && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-note font-medium text-text-2">
                      HTTP method
                    </label>
                    <Select value={form.method} onValueChange={(v) => update('method', v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map((m) => (
                          <SelectItem key={m} value={m}>{m}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Input
                    label="Bearer token (optional)"
                    placeholder="eyJhbGciOiJI..."
                    value={form.authToken}
                    onChange={(e) => update('authToken', e.target.value)}
                  />
                </>
              )}

              {/* ---- Weather widget config ---- */}
              {form.type === 'widget-weather' && (
                <>
                  {/* Info banner */}
                  <div className="rounded-control border border-edge px-3 py-2">
                    <p className="text-small text-text-2">
                      Works automatically, no setup needed. Optionally add a location or API key for more detail.
                    </p>
                  </div>

                  <Input
                    label="Location (optional)"
                    value={form.weatherLocation}
                    onChange={(e) => update('weatherLocation', e.target.value)}
                    placeholder="Leave empty for auto-detect, or enter city name"
                  />

                  <div className="flex flex-col gap-1.5">
                    <label className="text-note font-medium text-text-2">
                      Units
                    </label>
                    <div className="flex gap-2">
                      {[
                        { value: 'metric', label: 'Celsius (°C)' },
                        { value: 'imperial', label: 'Fahrenheit (°F)' },
                      ].map((u) => (
                        <button
                          key={u.value}
                          type="button"
                          onClick={() => update('weatherUnits', u.value)}
                          className={`flex-1 px-3 py-2 rounded-control text-note font-medium border transition-all cursor-pointer ${
                            form.weatherUnits === u.value
                              ? 'bg-clear text-accent border-control'
                              : 'text-text-3 border-edge hover:border-control'
                          }`}
                        >
                          {u.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Optional API key */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-note font-medium text-text-2">
                      API key (optional)
                    </label>
                    <Input
                      value={form.weatherApiKey}
                      onChange={(e) => update('weatherApiKey', e.target.value)}
                      placeholder="Leave empty for free mode"
                      type="password"
                    />
                    <p className="text-small text-text-3">
                      Optional: add an OpenWeatherMap key for richer data. Get one free at openweathermap.org
                    </p>
                  </div>
                </>
              )}
            </div>
          </TabsContent>

          {/* ---- Advanced Tab ---- */}
          <TabsContent value="advanced">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-note font-medium text-text">
                    Confirm before run
                  </p>
                  <p className="text-small text-text-3">
                    Show a confirmation dialog before executing
                  </p>
                </div>
                <Switch
                  checked={form.confirmBeforeRun}
                  onCheckedChange={(v) => update('confirmBeforeRun', !!v)}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-note font-medium text-text">
                    Run as administrator
                  </p>
                  <p className="text-small text-text-3">
                    Elevate privileges when executing
                  </p>
                </div>
                <Switch
                  checked={form.runAsAdmin}
                  onCheckedChange={(v) => update('runAsAdmin', !!v)}
                />
              </div>
              <Input
                label="Timeout (ms)"
                type="number"
                placeholder="0 = no timeout"
                value={form.timeout === 0 ? '' : String(form.timeout)}
                onChange={(e) => update('timeout', parseInt(e.target.value, 10) || 0)}
              />
              <Input
                label="Tags"
                placeholder="tag1, tag2, tag3"
                value={form.tags}
                onChange={(e) => update('tags', e.target.value)}
              />
            </div>
          </TabsContent>

          {/* ---- Appearance Tab ---- */}
          <TabsContent value="appearance">
            <div className="flex flex-col gap-4">
              {/* Icon picker */}
              <div className="flex flex-col gap-1.5">
                <label className="text-note font-medium text-text-2">
                  Icon type
                </label>
                <Select
                  value={form.iconType}
                  onValueChange={(v) => update('iconType', v as IconConfig['type'])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="lucide">Lucide icon</SelectItem>
                    <SelectItem value="emoji">Emoji</SelectItem>
                    <SelectItem value="image">Image path</SelectItem>
                    <SelectItem value="url">Image URL</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-note font-medium text-text-2">
                  {form.iconType === 'emoji' ? 'Emoji' : form.iconType === 'lucide' ? 'Icon Name' : 'Image Path / URL'}
                </label>
                <div className="flex gap-2">
                  <Input
                    placeholder={
                      form.iconType === 'emoji'
                        ? 'e.g. 🚀'
                        : form.iconType === 'lucide'
                          ? 'e.g. Zap, Globe, Terminal'
                          : 'https://... or C:\\path\\to\\image.png'
                    }
                    value={form.iconValue}
                    onChange={(e) => update('iconValue', e.target.value)}
                    className="flex-1"
                  />
                  {form.iconType === 'lucide' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      onClick={() => setIconPickerOpen(true)}
                    >
                      Browse icons
                    </Button>
                  )}
                  {form.iconType === 'emoji' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      onClick={() => setEmojiPickerOpen(true)}
                    >
                      Browse emoji
                    </Button>
                  )}
                  {(form.iconType === 'image' || form.iconType === 'url') && (
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      onClick={async () => {
                        const path = await window.api.dialog.openFile({
                          title: 'Select an icon image',
                          filters: [
                            { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico'] },
                          ],
                        })
                        if (path) update('iconValue', path)
                      }}
                    >
                      Browse
                    </Button>
                  )}
                </div>
              </div>
              {/* Fetch Favicon button for web-link tiles */}
              {form.type === 'web-link' && form.target && (
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={handleFetchFavicon}
                  className="w-fit"
                >
                  Fetch favicon
                </Button>
              )}

              {/* Size picker */}
              <div className="flex flex-col gap-1.5">
                <label className="text-note font-medium text-text-2">
                  Size
                </label>
                <SizePicker value={form.size} onChange={(s) => update('size', s)} />
              </div>

              {/* Color picker */}
              <div className="flex flex-col gap-1.5">
                <label className="text-note font-medium text-text-2">
                  Accent color
                </label>
                {/* Preset swatches */}
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_COLORS.map((color, i) => (
                    <button
                      key={color ?? `no-color-${i}`}
                      type="button"
                      onClick={() => update('color', color ?? '')}
                      title={color ?? 'Default'}
                      className={cn(
                        'h-6 w-6 rounded-full border-2 transition-all',
                        color === null && 'bg-rest text-text-2',
                        (color !== null ? form.color === color : form.color === '')
                          ? 'border-edge scale-110 ring-1 ring-control'
                          : 'border-transparent',
                      )}
                      style={color ? { backgroundColor: color } : undefined}
                    >
                      {color === null && (
                        <span className="flex items-center justify-center text-small text-text font-semibold">
                          D
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                {/* Custom color input */}
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) => update('color', e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded-control border border-edge bg-transparent p-0.5"
                  />
                  <Input
                    value={form.color}
                    onChange={(e) => update('color', e.target.value)}
                    placeholder="No colour"
                    className="flex-1"
                  />
                </div>
              </div>
            </div>
          </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="shrink-0 pt-3 border-t border-line">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSave}
            disabled={(() => {
              const isSeparator = form.type === 'separator'
              // Separators don't require a name (label is optional)
              if (isSeparator) return false
              const targetRequired = ['web-link', 'program', 'file', 'folder', 'script', 'cli-command', 'api-endpoint', 'webhook'].includes(form.type)
              const isMultiAction = form.type === 'multi-action'
              return !form.name.trim() || (targetRequired && !isMultiAction && !form.target.trim())
            })()}
          >
            {isEditMode ? 'Save changes' : 'Create tile'}
          </Button>
        </DialogFooter>
      </DialogContent>

      {/* Icon picker modal */}
      {iconPickerOpen && (
        <IconPicker
          open={iconPickerOpen}
          onOpenChange={setIconPickerOpen}
          currentIcon={form.iconValue}
          onSelect={(name) => {
            update('iconType', 'lucide')
            update('iconValue', name)
          }}
        />
      )}

      {/* Emoji picker modal */}
      {emojiPickerOpen && (
        <EmojiPicker
          open={emojiPickerOpen}
          onOpenChange={setEmojiPickerOpen}
          currentEmoji={form.iconValue}
          onSelect={(emoji) => {
            update('iconType', 'emoji')
            update('iconValue', emoji)
          }}
        />
      )}
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// TemplatesStrip — starter tiles the user can apply in one click
// ---------------------------------------------------------------------------

function TemplatesStrip({ applyTemplate }: { applyTemplate: (t: TileTemplate) => void }) {
  const [category, setCategory] = useState<TileTemplate['category'] | 'All'>('All')
  const [expanded, setExpanded] = useState(false)

  const filtered = TILE_TEMPLATES.filter((t) => category === 'All' || t.category === category)
  // Collapsed: just show the first 10 so the form stays short. Expanded: all.
  const visible = expanded ? filtered : filtered.slice(0, 10)

  return (
    <div className="flex flex-col gap-2 rounded-control border border-edge bg-frost p-2.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        <div className="flex items-center gap-1 text-small text-text-3 mr-1">
          <Sparkles className="w-3 h-3" />
          Templates
        </div>
        {(['All', ...TEMPLATE_CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={cn(
              'px-1.5 py-0.5 rounded-check text-small font-medium',
              category === c
                ? 'bg-clear text-accent'
                : 'text-text-3 hover:text-text',
            )}
          >
            {c}
          </button>
        ))}
        <div className="flex-1" />
        {filtered.length > 10 && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="text-[10px] text-[var(--fr-accent)] hover:underline"
          >
            {expanded ? 'Show less' : `+${filtered.length - 10} more`}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {visible.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => applyTemplate(t)}
            className={cn(
              'group flex items-center gap-1.5 px-2 py-1 rounded-small border transition-colors',
              'border-edge hover:border-control',
              'bg-over hover:bg-hover',
            )}
            title={t.tile.target}
          >
            <span
              className="flex items-center justify-center w-4 h-4 rounded-check shrink-0 text-text-2"

            >
              <TileIcon icon={t.tile.icon} size="xs" />
            </span>
            <span className="text-small font-medium text-text">
              {t.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// WorkflowMacroPicker — dropdown for workflow / macro tile types
// ---------------------------------------------------------------------------

function WorkflowMacroPicker({
  label,
  fetchItems,
  value,
  onChange,
  placeholder,
}: {
  label: string
  fetchItems: () => Promise<Array<{ value: string; label: string }>>
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  const [items, setItems] = React.useState<Array<{ value: string; label: string }>>([])
  const [loaded, setLoaded] = React.useState(false)
  React.useEffect(() => {
    if (loaded) return
    void fetchItems().then((res) => { setItems(res); setLoaded(true) })
  }, [fetchItems, loaded])

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-note font-medium text-text-2">
        {label}
      </label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder={placeholder ?? `Select ${label.toLowerCase()}...`} />
        </SelectTrigger>
        <SelectContent>
          {items.length === 0 && (
            <SelectItem value="__none" disabled>No {label.toLowerCase()}s found</SelectItem>
          )}
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!value && (
        <p className="text-small text-warn">
          Select a {label.toLowerCase()} to execute when the tile is clicked.
        </p>
      )}
    </div>
  )
}
