// ---------------------------------------------------------------------------
// FrostDeck  -  Shared TypeScript Types
// ---------------------------------------------------------------------------

export type TileType =
  | 'web-link'
  | 'program'
  | 'script'
  | 'folder'
  | 'file'
  | 'system-action'
  | 'macro'
  | 'workflow'
  | 'cli-command'
  | 'api-endpoint'
  | 'webhook'
  | 'snippet'
  | 'group'
  | 'separator'
  | 'multi-action'
  | 'widget-clock'
  | 'widget-system'
  | 'widget-weather'
  | 'widget-notes'
  | 'widget-countdown'
  | 'widget-webpage'

export type TileSize = '1x1' | '2x1' | '1x2' | '2x2' | '3x1' | '3x2' | '4x1'

export interface IconConfig {
  type: 'lucide' | 'emoji' | 'image' | 'url'
  /** Lucide icon name, emoji character, or URL / local path */
  value: string
}

export interface Tile {
  id: string
  pageId: string
  type: TileType
  name: string
  description: string
  icon: IconConfig
  size: TileSize
  /** Hex color used for the tile accent */
  color: string
  order: number
  /** Type-specific configuration blob */
  config: Record<string, unknown>
  tags: string[]
  favorite: boolean
  confirmBeforeRun: boolean
  disabled: boolean
  createdAt: string
  updatedAt: string
}

export interface Page {
  id: string
  name: string
  icon: IconConfig
  order: number
  locked: boolean
  createdAt: string
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export interface AppSettings {
  sidebarPosition: 'left' | 'right'
  sidebarCollapsed: boolean
  gridGap: number
  gridZoom: number
  /** Number of tile grid columns on the Dashboard (defaults to 6). */
  tileGridColumns: number
  showGridOverlay: boolean
  globalHotkey: string
  minimizeToTray: boolean
  startWithOS: boolean
  alwaysOnTop: boolean
  /** When true, the webhook server binds `0.0.0.0` so phones and other
   *  devices on the same Wi-Fi can reach it. Off by default for safety. */
  webhookBindLan?: boolean
  /** Optional shared secret. When set, every incoming webhook request
   *  must supply it via `?token=...` or `X-Auth-Token`. Strongly recommended
   *  when `webhookBindLan` is true. */
  webhookAuthToken?: string
  showInTaskbar: boolean
  language: string
  reduceMotion: boolean
  reduceTransparency: boolean
  highContrast: boolean
  defaultTileSize: TileSize
  confirmBeforeRun: boolean
  defaultScriptTimeout: number
  notifyOnCompletion: boolean
  hotkeyToggle: string
  hotkeyCommandPalette: string
  hotkeyQuickRecord: string
  onboardingCompleted: boolean
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

export interface HistoryEntry {
  id: string
  tileId: string
  tileName: string
  tileType: TileType
  status: 'success' | 'error' | 'cancelled'
  startedAt: string
  /** Duration in milliseconds */
  duration: number
  output?: string
  error?: string
}

// ---------------------------------------------------------------------------
// Snippets
// ---------------------------------------------------------------------------

export type SnippetLanguage =
  | 'plaintext'
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'bash'
  | 'powershell'
  | 'go'
  | 'rust'
  | 'java'
  | 'csharp'
  | 'json'
  | 'yaml'
  | 'html'
  | 'css'
  | 'sql'
  | 'markdown'
  | 'text'

export interface Snippet {
  id: string
  name: string
  language: SnippetLanguage
  content: string
  category: string
  tags: string[]
  hotkey?: string
  createdAt: string
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Variables
// ---------------------------------------------------------------------------

export type VariableType = 'string' | 'number' | 'boolean'

export interface Variable {
  id: string
  name: string
  type: VariableType
  value: string
  description: string
  createdAt: string
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
export type AuthType = 'none' | 'bearer' | 'basic' | 'api-key'

export interface Webhook {
  id: string
  name: string
  method: HttpMethod
  url: string
  headers: Record<string, string>
  body?: string
  authType: AuthType
  /**
   * Write-only. The renderer supplies this only when the user types a NEW
   * credential; the read path (getAllWebhooks) never populates it, so the
   * plaintext secret never leaves the main process. Presence of a stored
   * credential is reported via `hasAuth` instead.
   */
  authValue?: string
  /** Read-only indicator that a credential is stored (never the value). */
  hasAuth?: boolean
  lastTestedAt?: string
  lastStatus?: number
  createdAt: string
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Schedules
// ---------------------------------------------------------------------------

export interface ScheduledTask {
  id: string
  name: string
  cronExpression: string
  tileId?: string
  workflowId?: string
  enabled: boolean
  lastRunAt?: string
  nextRunAt?: string
  createdAt: string
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Workflow execution history
// ---------------------------------------------------------------------------

export interface WorkflowExecution {
  id: string
  workflowId: string
  workflowName: string
  status: 'success' | 'error' | 'cancelled'
  startedAt: string
  duration: number | null
  error: string | null
  nodeResults: string | null
  createdAt?: string
}
