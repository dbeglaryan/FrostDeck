import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { z } from 'zod'
import type { FrostDeckAPI } from '@shared/preload-api'
import {
  groupedTilesSchema,
  historyEntrySchema,
  networkFetchOptionsSchema,
  networkFetchResultSchema,
  pageSchema,
  parseIpcData,
  partialAppSettingsSchema,
  scheduledTaskSchema,
  schedulerStatusEntrySchema,
  screenCoordinateSchema,
  screenDisplaySchema,
  snippetSchema,
  systemInfoSchema,
  terminalDataEventSchema,
  terminalErrorEventSchema,
  terminalExitEventSchema,
  terminalSessionSchema,
  tileSchema,
  tileExecutionResultSchema,
  variableSchema,
  webhookSchema,
  workflowExecutionCompleteEventSchema,
  workflowExecutionSchema,
  workflowNodeStatusEventSchema,
  workflowSchema,
  workflowTestResultSchema,
  workflowVersionFullSchema,
  workflowVersionSummarySchema,
} from '@shared/ipc-schemas'

function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  return ipcRenderer.invoke(channel, ...args) as Promise<T>
}

function invokeVoid(channel: string, ...args: unknown[]): Promise<void> {
  return invoke<void>(channel, ...args)
}

async function invokeParsed<T>(
  channel: string,
  schema: z.ZodType<T>,
  ...args: unknown[]
): Promise<T> {
  const result = await ipcRenderer.invoke(channel, ...args)
  return parseIpcData(channel, schema, result)
}

function validateInput<T>(label: string, schema: z.ZodType<T>, value: unknown): T {
  return parseIpcData(label, schema, value)
}

function onParsedEvent<T>(
  channel: string,
  schema: z.ZodType<T>,
  callback: (data: T) => void
): () => void {
  const handler = (_event: Electron.IpcRendererEvent, data: unknown) => {
    callback(parseIpcData(channel, schema, data))
  }

  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const tileUpdateSchema = tileSchema.partial()
const pageUpdateSchema = pageSchema.partial()
const workflowUpdateSchema = workflowSchema.partial()
const snippetUpdateSchema = snippetSchema.partial()
const variableUpdateSchema = variableSchema.partial()
const webhookUpdateSchema = webhookSchema.partial()
const scheduledTaskUpdateSchema = scheduledTaskSchema.partial()
const tileExecuteInputSchema = z.object({
  type: z.string(),
  config: z.record(z.unknown()),
})

const analyticsBucketSchema = z.record(z.unknown())
const analyticsSummarySchema = z.record(z.unknown())

const api: FrostDeckAPI = {
  window: {
    minimize: () => invokeVoid('window:minimize'),
    maximize: () => invokeVoid('window:maximize'),
    close: () => invokeVoid('window:close'),
    isMaximized: () => invokeParsed('window:is-maximized', z.boolean()),
    setAlwaysOnTop: (flag: boolean) => ipcRenderer.invoke('window:set-always-on-top', flag),
    onMaximizeChange: (callback) => onParsedEvent('window:maximize-change', z.boolean(), callback),
  },
  app: {
    getVersion: () => invokeParsed('app:get-version', z.string()),
    setAutoLaunch: (enabled) => invokeVoid('app:set-auto-launch', enabled),
    getAutoLaunch: () => invokeParsed('app:get-auto-launch', z.boolean()),
    getDbPath: () => invokeParsed('app:get-db-path', z.string()),
    reregisterHotkeys: () => invokeVoid('app:reregister-hotkeys'),
    onNavigate: (callback) => onParsedEvent('navigate', z.string(), callback),
    onHotkeyCommandPalette: (callback) => {
      const handler = () => callback()
      ipcRenderer.on('hotkey:command-palette', handler)
      return () => ipcRenderer.removeListener('hotkey:command-palette', handler)
    },
    onHotkeyQuickRecord: (callback) => {
      const handler = () => callback()
      ipcRenderer.on('hotkey:quick-record', handler)
      return () => ipcRenderer.removeListener('hotkey:quick-record', handler)
    },
    openLogFolder: () => invokeVoid('app:open-log-folder'),
    getLogPath: () => invokeParsed('app:get-log-path', z.string()),
    bootstrap: () => invoke<import('@shared/preload-api').BootstrapPayload>('app:bootstrap'),
    // LLM / AI — keys live in the secrets vault in the main process.
    // Supported providers: 'openai' | 'anthropic' | 'ollama' (local).
    llm: {
      complete: (req: unknown) => ipcRenderer.invoke('llm:complete', req),
      completeStructured: (req: unknown) => ipcRenderer.invoke('llm:complete-structured', req),
      availability: (baseUrl?: string) => ipcRenderer.invoke('llm:availability', baseUrl),
      ollamaModels: (baseUrl?: string) => ipcRenderer.invoke('llm:ollama-models', baseUrl),
    },
    checkForUpdates: () => ipcRenderer.invoke('app:check-for-updates'),
    quitAndInstall: () => ipcRenderer.invoke('app:quit-and-install'),
    onUpdateAvailable: (callback) => {
      const handler = (_e: unknown, info: { version: string }) => callback(info)
      ipcRenderer.on('app:update-available', handler)
      return () => ipcRenderer.removeListener('app:update-available', handler)
    },
    onUpdateDownloaded: (callback) => {
      const handler = (_e: unknown, info: { version: string }) => callback(info)
      ipcRenderer.on('app:update-downloaded', handler)
      return () => ipcRenderer.removeListener('app:update-downloaded', handler)
    },
  },
  tiles: {
    getAll: () => invokeParsed('tiles:get-all', groupedTilesSchema),
    getByPage: (pageId) => invokeParsed('tiles:get-all', z.array(tileSchema), pageId),
    create: (tile) => invokeVoid('tiles:create', validateInput('tiles:create', tileSchema, tile)),
    update: (id, updates) =>
      invokeVoid('tiles:update', id, validateInput('tiles:update', tileUpdateSchema, updates)),
    delete: (id) => invokeVoid('tiles:delete', id),
    reorder: (pageId, order) => invokeVoid('tiles:reorder', pageId, order),
  },
  pages: {
    getAll: () => invokeParsed('pages:get-all', z.array(pageSchema)),
    create: (page) => invokeVoid('pages:create', validateInput('pages:create', pageSchema, page)),
    update: (id, updates) =>
      invokeVoid('pages:update', id, validateInput('pages:update', pageUpdateSchema, updates)),
    delete: (id) => invokeVoid('pages:delete', id),
    reorder: (order) => invokeVoid('pages:reorder', order),
  },
  workflows: {
    getAll: () => invokeParsed('workflows:get-all', z.array(workflowSchema)),
    getById: (id) => invokeParsed('workflows:get-by-id', workflowSchema.nullable(), id),
    create: (workflow) =>
      invokeVoid('workflows:create', validateInput('workflows:create', workflowSchema, workflow)),
    update: (id, updates) =>
      invokeVoid(
        'workflows:update',
        id,
        validateInput('workflows:update', workflowUpdateSchema, updates)
      ),
    delete: (id) => invokeVoid('workflows:delete', id),
    getVersions: (workflowId, limit) =>
      invokeParsed(
        'workflows:get-versions',
        z.array(workflowVersionSummarySchema),
        workflowId,
        limit
      ),
    getVersion: (versionId) =>
      invokeParsed('workflows:get-version', workflowVersionFullSchema.nullable(), versionId),
    restoreVersion: (workflowId, versionId) =>
      invokeParsed('workflows:restore-version', workflowSchema.nullable(), workflowId, versionId),
    execute: (id) => invokeVoid('workflow:execute', id),
    pause: () => invokeVoid('workflow:pause'),
    resume: () => invokeVoid('workflow:resume'),
    stop: () => invokeVoid('workflow:stop'),
    stepOver: () => invokeVoid('workflow:step-over'),
    setSpeed: (speed) => invokeVoid('workflow:set-speed', speed),
    testNode: (workflowId, nodeId, pinnedData) =>
      invokeParsed(
        'workflow:test-node',
        workflowTestResultSchema,
        workflowId,
        nodeId,
        pinnedData
      ),
    onNodeStatus: (callback) =>
      onParsedEvent('workflow:node-status', workflowNodeStatusEventSchema, callback),
    onExecutionComplete: (callback) =>
      onParsedEvent(
        'workflow:execution-complete',
        workflowExecutionCompleteEventSchema,
        callback
      ),
    exportToFile: (workflowId: string) => ipcRenderer.invoke('workflows:export-file', { workflowId }),
    importFromFile: () => ipcRenderer.invoke('workflows:import-file'),
  },
  workflowExecutions: {
    getByWorkflow: (workflowId, limit) =>
      invokeParsed(
        'workflow-executions:get-by-workflow',
        z.array(workflowExecutionSchema),
        workflowId,
        limit
      ),
    add: (execution) =>
      invokeVoid(
        'workflow-executions:add',
        validateInput('workflow-executions:add', workflowExecutionSchema, execution)
      ),
    getAll: (limit) =>
      invokeParsed('workflow-executions:get-all', z.array(workflowExecutionSchema), limit),
    clear: (workflowId) => invokeVoid('workflow-executions:clear', workflowId),
  },
  settings: {
    get: (key) => invoke<unknown>('settings:get', key),
    set: (key, value) => invokeVoid('settings:set', key, value),
    getAll: () => invokeParsed('settings:get-all', partialAppSettingsSchema),
  },
  history: {
    getAll: (filters) => invokeParsed('history:get-all', z.array(historyEntrySchema), filters),
    add: (entry) =>
      invokeVoid('history:add', validateInput('history:add', historyEntrySchema, entry)),
    clear: () => invokeVoid('history:clear'),
  },
  snippets: {
    getAll: () => invokeParsed('snippets:get-all', z.array(snippetSchema)),
    create: (snippet) =>
      invokeVoid('snippets:create', validateInput('snippets:create', snippetSchema, snippet)),
    update: (id, updates) =>
      invokeVoid(
        'snippets:update',
        id,
        validateInput('snippets:update', snippetUpdateSchema, updates)
      ),
    delete: (id) => invokeVoid('snippets:delete', id),
  },
  variables: {
    getAll: () => invokeParsed('variables:get-all', z.array(variableSchema)),
    create: (variable) =>
      invokeVoid(
        'variables:create',
        validateInput('variables:create', variableSchema, variable)
      ),
    update: (id, updates) =>
      invokeVoid(
        'variables:update',
        id,
        validateInput('variables:update', variableUpdateSchema, updates)
      ),
    delete: (id) => invokeVoid('variables:delete', id),
  },
  webhooks: {
    getAll: () => invokeParsed('webhooks:get-all', z.array(webhookSchema)),
    create: (webhook) =>
      invokeVoid('webhooks:create', validateInput('webhooks:create', webhookSchema, webhook)),
    update: (id, updates) =>
      invokeVoid(
        'webhooks:update',
        id,
        validateInput('webhooks:update', webhookUpdateSchema, updates)
      ),
    delete: (id) => invokeVoid('webhooks:delete', id),
    test: (id) => invokeParsed('webhooks:test', networkFetchResultSchema, id),
  },
  schedules: {
    getAll: () => invokeParsed('schedules:get-all', z.array(scheduledTaskSchema)),
    create: (task) =>
      invokeVoid('schedules:create', validateInput('schedules:create', scheduledTaskSchema, task)),
    update: (id, updates) =>
      invokeVoid(
        'schedules:update',
        id,
        validateInput('schedules:update', scheduledTaskUpdateSchema, updates)
      ),
    delete: (id) => invokeVoid('schedules:delete', id),
  },
  system: {
    getInfo: () => invokeParsed('system:get-info', systemInfoSchema),
    getStats: () => invoke('system:get-stats'),
    listWindows: () => ipcRenderer.invoke('windows:list'),
    listProcesses: () => ipcRenderer.invoke('processes:list'),
    samplePixel: (x: number, y: number) =>
      ipcRenderer.invoke('screen:sample-pixel', { x, y }),
  },
  providers: {
    slack: {
      listChannels: (token: string) =>
        ipcRenderer.invoke('providers:slack:list-channels', token),
    },
    github: {
      listRepos: (token: string) =>
        ipcRenderer.invoke('providers:github:list-repos', token),
    },
    notion: {
      listDatabases: (token: string) =>
        ipcRenderer.invoke('providers:notion:list-databases', token),
    },
  },
  tile: {
    execute: (tile) =>
      invokeParsed(
        'tile:execute',
        tileExecutionResultSchema,
        validateInput('tile:execute', tileExecuteInputSchema, tile)
      ),
  },
  screen: {
    pickCoordinate: () =>
      invokeParsed('screen:pick-coordinate', screenCoordinateSchema.nullable()),
    getCursorPosition: () =>
      invokeParsed('screen:get-cursor-position', screenCoordinateSchema),
    getDisplays: () => invokeParsed('screen:get-displays', z.array(screenDisplaySchema)),
  },
  recorder: {
    start: (opts?: { mode?: string; captureWindowAnchors?: boolean }) =>
      invokeVoid('recorder:start', opts),
    stop: () => invoke<import('@shared/preload-api').RecorderStopResult>('recorder:stop'),
    pause: () => invokeVoid('recorder:pause'),
    resume: () => invokeVoid('recorder:resume'),
    getState: () => invokeParsed('recorder:state', z.enum(['idle', 'recording', 'paused'])),
    showOverlay: (html: string) => invokeVoid('recorder:show-overlay', html),
    closeOverlay: () => invokeVoid('recorder:close-overlay'),
    minimizeMain: () => invokeVoid('recorder:minimize-main'),
    restoreMain: () => invokeVoid('recorder:restore-main'),
    replayEvent: (event: unknown, opts?: { useWindowAnchors?: boolean }) =>
      invokeVoid('recorder:replay-event', event, opts),
    onOverlayStop: (callback: () => void) => {
      const handler = () => callback()
      ipcRenderer.on('recorder:overlay-stop', handler)
      return () => ipcRenderer.removeListener('recorder:overlay-stop', handler)
    },
    onOverlayPause: (callback: () => void) => {
      const handler = () => callback()
      ipcRenderer.on('recorder:overlay-pause', handler)
      return () => ipcRenderer.removeListener('recorder:overlay-pause', handler)
    },
    onOverlayResume: (callback: () => void) => {
      const handler = () => callback()
      ipcRenderer.on('recorder:overlay-resume', handler)
      return () => ipcRenderer.removeListener('recorder:overlay-resume', handler)
    },
  },
  hotkey: {
    onMacroPlay: (callback: (macroId: string) => void) => {
      const handler = (_e: unknown, macroId: string) => callback(macroId)
      ipcRenderer.on('hotkey:macro-play', handler)
      return () => ipcRenderer.removeListener('hotkey:macro-play', handler)
    },
    onCommandPalette: (callback: () => void) => {
      const handler = () => callback()
      ipcRenderer.on('hotkey:command-palette', handler)
      return () => ipcRenderer.removeListener('hotkey:command-palette', handler)
    },
    onQuickRecord: (callback: () => void) => {
      const handler = () => callback()
      ipcRenderer.on('hotkey:quick-record', handler)
      return () => ipcRenderer.removeListener('hotkey:quick-record', handler)
    },
  },
  terminal: {
    create: (shell, cols, rows) =>
      invokeParsed('terminal:create', terminalSessionSchema, shell, cols, rows),
    write: (id, data) => invokeVoid('terminal:write', id, data),
    resize: (id, cols, rows) => invokeVoid('terminal:resize', id, cols, rows),
    close: (id) => invokeVoid('terminal:close', id),
    onData: (callback) => onParsedEvent('terminal:data', terminalDataEventSchema, callback),
    onExit: (callback) => onParsedEvent('terminal:exit', terminalExitEventSchema, callback),
    onError: (callback) => onParsedEvent('terminal:error', terminalErrorEventSchema, callback),
  },
  network: {
    fetch: (options) =>
      invokeParsed(
        'network:fetch',
        networkFetchResultSchema,
        validateInput('network:fetch', networkFetchOptionsSchema, options)
      ),
  },
  secrets: {
    set: (key, value) => invokeVoid('secrets:set', key, value),
    get: (key) => invokeParsed('secrets:get', z.string().nullable(), key),
    list: () => invokeParsed('secrets:list', z.array(z.string())),
    delete: (key) => invokeVoid('secrets:delete', key),
  },
  analytics: {
    getSummary: () => invokeParsed('analytics:get-summary', analyticsSummarySchema),
    getTimeline: (days) =>
      invokeParsed('analytics:get-timeline', z.array(analyticsBucketSchema), days),
    getTopTiles: (limit) =>
      invokeParsed('analytics:get-top-tiles', z.array(analyticsBucketSchema), limit),
    getTopWorkflows: (limit) =>
      invokeParsed('analytics:get-top-workflows', z.array(analyticsBucketSchema), limit),
    getRecentErrors: (limit) =>
      invokeParsed('analytics:get-recent-errors', z.array(analyticsBucketSchema), limit),
    getHourlyHeatmap: () =>
      invokeParsed('analytics:get-hourly-heatmap', z.array(analyticsBucketSchema)),
  },
  macros: {
    getAll: () => invoke<unknown[]>('macros:get-all'),
    getById: (id: string) => invoke<unknown>('macros:get-by-id', id),
    create: (data: unknown) => invokeVoid('macros:create', data),
    update: (id: string, data: unknown) => invokeVoid('macros:update', id, data),
    delete: (id: string) => invokeVoid('macros:delete', id),
    abort: () => invokeVoid('macro:abort'),
    isAborted: () => invoke<boolean>('macro:is-aborted'),
    getActiveSession: () => invoke<unknown>('macro:get-active-session'),
    refreshHotkeys: () => invokeVoid('macro:refresh-hotkeys'),
    captureRegion: (x: number, y: number, w: number, h: number) =>
      invoke<{ base64: string; width: number; height: number }>('macro:capture-region', { x, y, w, h }),
    findImageAnchor: (base64: string, threshold: number) =>
      invoke<{ x: number; y: number; score: number } | null>('macro:find-image-anchor', { base64, threshold }),
    onSessionChange: (callback: (session: unknown) => void) => {
      const handler = (_e: unknown, session: unknown) => callback(session)
      ipcRenderer.on('macro:session-change', handler)
      return () => ipcRenderer.removeListener('macro:session-change', handler)
    },
  },
  scheduler: {
    getStatus: () =>
      invokeParsed('scheduler:get-status', z.array(schedulerStatusEntrySchema)),
    runNow: (taskId) =>
      invokeParsed('scheduler:run-now', z.object({ success: z.boolean() }), taskId),
  },
  dialog: {
    openFile: (options) => invokeParsed('dialog:open-file', z.string().nullable(), options),
    openDirectory: (options) =>
      invokeParsed('dialog:open-directory', z.string().nullable(), options),
    saveFile: (options) => invokeParsed('dialog:save-file', z.string().nullable(), options),
    readFile: (path) => invokeParsed('fs:read-file', z.string(), path),
    writeFile: (path, content) => invokeVoid('fs:write-file', path, content),
  },
  oauth: {
    start: (provider: string, clientId: string, clientSecret: string) =>
      invoke('oauth:start', validateInput('oauth:start', z.object({
        provider: z.string(),
        clientId: z.string(),
        clientSecret: z.string(),
      }), { provider, clientId, clientSecret })),
  },
  webhookServer: {
    start: (port: number, options?: { bind?: 'localhost' | 'lan'; authToken?: string }) =>
      ipcRenderer.invoke(
        'webhook-server:start',
        validateInput('webhook-server:start', z.number().int().min(1).max(65535), port),
        options,
      ),
    stop: () => invoke('webhook-server:stop'),
    status: () => invokeParsed(
      'webhook-server:status',
      z.object({ running: z.boolean(), port: z.number().nullable(), lanBound: z.boolean().optional() }),
    ),
    getLanUrls: () => invokeParsed(
      'webhook-server:get-lan-urls',
      z.array(z.object({ interface: z.string(), url: z.string() })),
    ),
  },
  batch: {
    start: (workflowId: string, items: unknown[], concurrency: number) =>
      invoke('batch:start', validateInput('batch:start', z.object({
        workflowId: z.string(),
        items: z.array(z.unknown()),
        concurrency: z.number().int().min(1).max(50),
      }), { workflowId, items, concurrency })),
    pause: (workflowId: string) => invoke('batch:pause', workflowId),
    resume: (workflowId: string) => invoke('batch:resume', workflowId),
    abort: (workflowId: string) => invoke('batch:abort', workflowId),
    onProgress: (cb) => {
      ipcRenderer.on('batch:progress', (_event, data) => cb(data))
    },
    onComplete: (cb) => {
      ipcRenderer.on('batch:complete', (_event, data) => cb(data))
    },
    offProgress: () => ipcRenderer.removeAllListeners('batch:progress'),
    offComplete: () => ipcRenderer.removeAllListeners('batch:complete'),
  },
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-expect-error global augmentation
  window.electron = electronAPI
  // @ts-expect-error global augmentation
  window.api = api
}
