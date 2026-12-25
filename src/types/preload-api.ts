import type {
  AppSettings,
  HistoryEntry,
  Page,
  ScheduledTask,
  Snippet,
  Tile,
  Variable,
  Webhook,
  WorkflowExecution,
} from './index'
import type {
  Workflow,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeStatus,
  WorkflowVariable,
} from './workflow.types'

export interface GroupedTiles {
  [pageId: string]: Tile[]
}

export interface ScreenCoordinate {
  x: number
  y: number
}

export interface ScreenBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface ScreenDisplay {
  id: number
  bounds: ScreenBounds
  workArea: ScreenBounds
  scaleFactor: number
  size: { width: number; height: number }
  isPrimary: boolean
}

export interface TileExecutionResult {
  success: boolean
  output?: string
  error?: string
}

export interface WorkflowTestResult {
  output: unknown
  duration: number
  error: string | null
}

export interface WorkflowNodeStatusEvent {
  workflowId?: string
  nodeId: string
  status: WorkflowNodeStatus
  duration: number
  output?: string
  error?: string
}

export interface WorkflowExecutionCompleteEvent {
  workflowId?: string
  status: 'success' | 'error' | 'cancelled'
  duration: number
  error?: string
}

export interface WorkflowVersionSummary {
  id: string
  workflowId: string
  versionNumber: number
  savedAt: string
  description: string
  nodeCount: number
  edgeCount: number
  variableCount: number
}

export interface WorkflowVersionFull {
  id: string
  workflowId: string
  versionNumber: number
  savedAt: string
  description: string
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  variables: WorkflowVariable[]
}

export interface RecorderEvent {
  type: string
  data: Record<string, unknown>
}

export interface RecorderStopResult {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  rawEvents?: RecorderEvent[]
}

export interface TerminalSession {
  id: string
}

export interface TerminalDataEvent {
  id: string
  data: string
}

export interface TerminalExitEvent {
  id: string
  code: number
}

export interface TerminalErrorEvent {
  id: string
  error: string
}

export interface NetworkFetchOptions {
  url: string
  method: string
  headers?: Record<string, string>
  body?: string
}

export interface NetworkFetchResult {
  status: number
  statusText: string
  headers: Record<string, string>
  body: string
  time: number
  size: number
}

export interface SystemInfo {
  cpuUsage: number
  totalMem: number
  freeMem: number
  usedMem: number
}

export interface WindowListEntry {
  id: number
  title: string
  processName: string
  bounds: { x: number; y: number; width: number; height: number }
  pid: number
  iconDataUri?: string
}

export interface ProcessListEntry {
  pid: number
  name: string
  cpu?: number
  memory?: number
}

export interface PixelSampleResult {
  hex: string
  r: number
  g: number
  b: number
}

export interface SchedulerStatusEntry {
  id: string
  name: string
  cronExpression: string
  nextRunAt?: string
  lastRunAt?: string
  enabled: boolean
}

export interface BootstrapPayload {
  pages: Page[]
  tiles: GroupedTiles
  settings: Partial<AppSettings>
  snippets: Snippet[]
  variables: Variable[]
  webhooks: Webhook[]
  scheduledTasks: ScheduledTask[]
  secretKeys: string[]
}

export interface FrostDeckAPI {
  window: {
    minimize: () => Promise<void>
    maximize: () => Promise<void>
    close: () => Promise<void>
    isMaximized: () => Promise<boolean>
    setAlwaysOnTop: (flag: boolean) => Promise<void>
    onMaximizeChange: (callback: (maximized: boolean) => void) => () => void
  }
  app: {
    getVersion: () => Promise<string>
    setAutoLaunch: (enabled: boolean) => Promise<void>
    getAutoLaunch: () => Promise<boolean>
    getDbPath: () => Promise<string>
    reregisterHotkeys: () => Promise<void>
    onNavigate: (callback: (route: string) => void) => () => void
    onHotkeyCommandPalette: (callback: () => void) => () => void
    onHotkeyQuickRecord: (callback: () => void) => () => void
    openLogFolder: () => Promise<void>
    getLogPath: () => Promise<string>
    bootstrap: () => Promise<BootstrapPayload>
    llm: {
      complete: (req: {
        provider: 'openai' | 'anthropic' | 'ollama'
        model: string
        messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
        temperature?: number
        maxTokens?: number
        apiKey?: string
        /** Only used for provider 'ollama'. Default http://localhost:11434 */
        baseUrl?: string
        timeoutMs?: number
      }) => Promise<
        | { ok: true; content: string; provider: string; model: string; usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number } }
        | { ok: false; error: string; code: string }
      >
      completeStructured: (req: {
        provider: 'openai' | 'anthropic' | 'ollama'
        model: string
        messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
        schema: unknown
        schemaName?: string
        temperature?: number
        maxTokens?: number
        apiKey?: string
        baseUrl?: string
        timeoutMs?: number
      }) => Promise<
        | { ok: true; data: unknown; content: string; provider: string; model: string }
        | { ok: false; error: string; code: string }
      >
      availability: (baseUrl?: string) => Promise<{ openai: boolean; anthropic: boolean; ollama: boolean }>
      /** List installed Ollama models (empty array if the daemon is unreachable). */
      ollamaModels: (baseUrl?: string) => Promise<string[]>
    }
    checkForUpdates: () => Promise<{ success: boolean; version?: string; error?: string }>
    quitAndInstall: () => Promise<void>
    onUpdateAvailable: (callback: (info: { version: string }) => void) => () => void
    onUpdateDownloaded: (callback: (info: { version: string }) => void) => () => void
  }
  tiles: {
    getAll: () => Promise<GroupedTiles>
    getByPage: (pageId: string) => Promise<Tile[]>
    create: (tile: Tile) => Promise<void>
    update: (id: string, updates: Partial<Tile>) => Promise<void>
    delete: (id: string) => Promise<void>
    reorder: (pageId: string, order: string[]) => Promise<void>
  }
  pages: {
    getAll: () => Promise<Page[]>
    create: (page: Page) => Promise<void>
    update: (id: string, updates: Partial<Page>) => Promise<void>
    delete: (id: string) => Promise<void>
    reorder: (order: string[]) => Promise<void>
  }
  workflows: {
    getAll: () => Promise<Workflow[]>
    getById: (id: string) => Promise<Workflow | null>
    create: (workflow: Workflow) => Promise<void>
    update: (id: string, updates: Partial<Workflow>) => Promise<void>
    delete: (id: string) => Promise<void>
    getVersions: (workflowId: string, limit?: number) => Promise<WorkflowVersionSummary[]>
    getVersion: (versionId: string) => Promise<WorkflowVersionFull | null>
    restoreVersion: (workflowId: string, versionId: string) => Promise<Workflow | null>
    execute: (id: string) => Promise<void>
    pause: () => Promise<void>
    resume: () => Promise<void>
    stop: () => Promise<void>
    stepOver: () => Promise<void>
    setSpeed: (speed: number) => Promise<void>
    testNode: (workflowId: string, nodeId: string, pinnedData?: Record<string, unknown>) => Promise<WorkflowTestResult>
    onNodeStatus: (callback: (data: WorkflowNodeStatusEvent) => void) => () => void
    onExecutionComplete: (callback: (data: WorkflowExecutionCompleteEvent) => void) => () => void
    exportToFile: (workflowId: string) => Promise<{ success: boolean; cancelled?: boolean; path?: string }>
    importFromFile: () => Promise<{ success: boolean; cancelled?: boolean; workflowId?: string; placeholders?: string[] }>
  }
  workflowExecutions: {
    getByWorkflow: (workflowId: string, limit?: number) => Promise<WorkflowExecution[]>
    add: (execution: WorkflowExecution) => Promise<void>
    getAll: (limit?: number) => Promise<WorkflowExecution[]>
    clear: (workflowId: string) => Promise<void>
  }
  settings: {
    get: (key: string) => Promise<unknown>
    set: (key: string, value: unknown) => Promise<void>
    getAll: () => Promise<Partial<AppSettings>>
  }
  history: {
    getAll: (filters?: { limit?: number }) => Promise<HistoryEntry[]>
    add: (entry: HistoryEntry) => Promise<void>
    clear: () => Promise<void>
  }
  snippets: {
    getAll: () => Promise<Snippet[]>
    create: (snippet: Snippet) => Promise<void>
    update: (id: string, updates: Partial<Snippet>) => Promise<void>
    delete: (id: string) => Promise<void>
  }
  variables: {
    getAll: () => Promise<Variable[]>
    create: (variable: Variable) => Promise<void>
    update: (id: string, updates: Partial<Variable>) => Promise<void>
    delete: (id: string) => Promise<void>
  }
  webhooks: {
    getAll: () => Promise<Webhook[]>
    create: (webhook: Webhook) => Promise<void>
    update: (id: string, updates: Partial<Webhook>) => Promise<void>
    delete: (id: string) => Promise<void>
    /** Fire the webhook's test request in the main process (credential stays there). */
    test: (id: string) => Promise<NetworkFetchResult>
  }
  schedules: {
    getAll: () => Promise<ScheduledTask[]>
    create: (task: ScheduledTask) => Promise<void>
    update: (id: string, updates: Partial<ScheduledTask>) => Promise<void>
    delete: (id: string) => Promise<void>
  }
  system: {
    getInfo: () => Promise<SystemInfo>
    getStats: () => Promise<{
      ramUsedGB: number
      ramTotalGB: number
      ramPct: number
      appCpuMs: number
      platform: string
    }>
    listWindows: () => Promise<WindowListEntry[]>
    listProcesses: () => Promise<ProcessListEntry[]>
    samplePixel: (x: number, y: number) => Promise<PixelSampleResult>
  }
  providers: {
    slack: {
      listChannels: (token: string) => Promise<
        | Array<{ id: string; name: string; isPrivate: boolean; memberCount: number }>
        | { error: string }
      >
    }
    github: {
      listRepos: (token: string) => Promise<
        | Array<{ fullName: string; private: boolean; stars: number; updatedAt: string }>
        | { error: string }
      >
    }
    notion: {
      listDatabases: (token: string) => Promise<
        | Array<{ id: string; title: string; lastEditedAt: string }>
        | { error: string }
      >
    }
  }
  tile: {
    execute: (tile: { type: string; config: Record<string, unknown> }) => Promise<TileExecutionResult>
  }
  screen: {
    pickCoordinate: () => Promise<ScreenCoordinate | null>
    getCursorPosition: () => Promise<ScreenCoordinate>
    getDisplays: () => Promise<ScreenDisplay[]>
  }
  recorder: {
    start: (opts?: { mode?: string; captureWindowAnchors?: boolean }) => Promise<void>
    stop: () => Promise<RecorderStopResult>
    pause: () => Promise<void>
    resume: () => Promise<void>
    getState: () => Promise<'idle' | 'recording' | 'paused'>
    showOverlay: (html: string) => Promise<void>
    closeOverlay: () => Promise<void>
    minimizeMain: () => Promise<void>
    restoreMain: () => Promise<void>
    replayEvent: (event: RecorderEvent, opts?: { useWindowAnchors?: boolean }) => Promise<void>
    onOverlayStop: (callback: () => void) => () => void
    onOverlayPause: (callback: () => void) => () => void
    onOverlayResume: (callback: () => void) => () => void
  }
  terminal: {
    create: (shell: string, cols?: number, rows?: number) => Promise<TerminalSession>
    write: (id: string, data: string) => Promise<void>
    resize: (id: string, cols: number, rows: number) => Promise<void>
    close: (id: string) => Promise<void>
    onData: (callback: (event: TerminalDataEvent) => void) => () => void
    onExit: (callback: (event: TerminalExitEvent) => void) => () => void
    onError: (callback: (event: TerminalErrorEvent) => void) => () => void
  }
  network: {
    fetch: (options: NetworkFetchOptions) => Promise<NetworkFetchResult>
  }
  secrets: {
    set: (key: string, value: string) => Promise<void>
    get: (key: string) => Promise<string | null>
    list: () => Promise<string[]>
    delete: (key: string) => Promise<void>
  }
  analytics: {
    getSummary: () => Promise<Record<string, unknown>>
    getTimeline: (days?: number) => Promise<Record<string, unknown>[]>
    getTopTiles: (limit?: number) => Promise<Record<string, unknown>[]>
    getTopWorkflows: (limit?: number) => Promise<Record<string, unknown>[]>
    getRecentErrors: (limit?: number) => Promise<Record<string, unknown>[]>
    getHourlyHeatmap: () => Promise<Record<string, unknown>[]>
  }
  macros: {
    getAll: () => Promise<unknown[]>
    getById: (id: string) => Promise<unknown>
    create: (data: unknown) => Promise<void>
    update: (id: string, data: unknown) => Promise<void>
    delete: (id: string) => Promise<void>
    abort: () => Promise<void>
    isAborted: () => Promise<boolean>
    getActiveSession: () => Promise<unknown>
    refreshHotkeys: () => Promise<void>
    captureRegion: (x: number, y: number, w: number, h: number) => Promise<{ base64: string; width: number; height: number }>
    findImageAnchor: (base64: string, threshold: number) => Promise<{ x: number; y: number; score: number } | null>
    onSessionChange: (cb: (session: unknown) => void) => () => void
  }
  hotkey: {
    onMacroPlay: (cb: (macroId: string) => void) => () => void
    onCommandPalette: (cb: () => void) => () => void
    onQuickRecord: (cb: () => void) => () => void
  }
  scheduler: {
    getStatus: () => Promise<SchedulerStatusEntry[]>
    runNow: (taskId: string) => Promise<{ success: boolean }>
  }
  dialog: {
    openFile: (options?: { filters?: { name: string; extensions: string[] }[]; title?: string }) => Promise<string | null>
    openDirectory: (options?: { title?: string; defaultPath?: string }) => Promise<string | null>
    saveFile: (options?: { defaultPath?: string; filters?: { name: string; extensions: string[] }[]; title?: string }) => Promise<string | null>
    readFile: (path: string) => Promise<string>
    writeFile: (path: string, content: string) => Promise<void>
  }
  oauth: {
    start: (provider: string, clientId: string, clientSecret: string) => Promise<{ success: boolean; error?: string }>
  }
  webhookServer: {
    /**
     * @param port     TCP port to listen on (1-65535)
     * @param options  bind:
     *   - 'localhost' (default) — only this machine can hit the server
     *   - 'lan'                 — bind 0.0.0.0 so your phone / other
     *                             devices on the same Wi-Fi can reach it
     *   authToken: shared secret required via `?token=` or `X-Auth-Token`.
     */
    start: (port: number, options?: { bind?: 'localhost' | 'lan'; authToken?: string }) => Promise<unknown>
    stop: () => Promise<{ success: boolean }>
    status: () => Promise<{ running: boolean; port: number | null; lanBound?: boolean }>
    /** URLs reachable from other devices on the LAN (empty when localhost-bound). */
    getLanUrls: () => Promise<Array<{ interface: string; url: string }>>
  }
  batch: {
    start: (workflowId: string, items: unknown[], concurrency: number) => Promise<{ success: boolean; error?: string }>
    pause: (workflowId: string) => Promise<{ success: boolean }>
    resume: (workflowId: string) => Promise<{ success: boolean }>
    abort: (workflowId: string) => Promise<{ success: boolean }>
    onProgress: (cb: (data: { completed: number; total: number; successes: number; failures: number }) => void) => void
    onComplete: (cb: (data: { total: number; successes: number; failures: number } | { error: string }) => void) => void
    offProgress: () => void
    offComplete: () => void
  }
}
