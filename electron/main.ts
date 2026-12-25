// MUST stay first: in --cli mode this routes stray console output to stderr so
// the CLI's stdout stays clean JSON (see cli/stdout-guard.ts).
import './cli/stdout-guard'
import { app, shell, BrowserWindow, ipcMain, globalShortcut, protocol, net, dialog, session } from 'electron'
import { join, resolve, extname, sep } from 'path'
import { readFile, writeFile } from 'fs/promises'
import { homedir } from 'os'
import { pathToFileURL } from 'url'
import log from 'electron-log/main'
// `electron-updater` is lazy-loaded ~5s after boot — see "Auto-update" block
// below. Importing it eagerly costs ~30-60 ms on cold start (large dep tree).
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initDatabase, closeDatabase } from './db/database'
import { setupAllIPC } from './ipc'
import { registerScreenIPC } from './services/screen-picker'
import { registerRecorderIPC } from './ipc/recorder.ipc'
import { createTrayManager, showMinimizeToTrayBalloon, destroyTray } from './services/tray-manager'
import { registerSecretsIPC } from './services/secrets-vault'
import { registerSchedulerIPC, startSchedulerDaemon, stopSchedulerDaemon } from './services/scheduler-daemon'
import { registerGlobalHotkeys, reregisterHotkeys, unregisterAllHotkeys } from './services/hotkey-manager'
import { powershellHost } from './services/powershell-host'
import { initClipboardTriggerDispatcher, shutdownClipboardTriggerDispatcher, refreshClipboardSubscriptions } from './services/clipboard-trigger-dispatcher'
import * as settingsRepo from './db/repositories/settings.repo'
import { isTrustedSender } from './utils/ipc-validation'
import { guardedFetch } from './utils/guarded-fetch'
import { installLogRedactor } from './services/log-redactor'
import { migrateLegacyUserData } from './utils/userdata-migration'
import { resourcePath } from './utils/resource-path'
import tokens from '../src/frost/tokens.json'

// ---------------------------------------------------------------------------
// Legacy userData migration (LaunchDeck → FrostDeck)
// ---------------------------------------------------------------------------
// This MUST run before `log.initialize()` and `initDatabase()` — both touch
// userData and would race the rename otherwise. See userdata-migration.ts
// for the safe-on-rerun semantics.
const _userDataMigration = migrateLegacyUserData()

// The closed window stays in the tray, so a second start is common. It must only show
// the first one again: two of them would run every schedule twice.
const isCli = process.argv.includes('--cli')
const isFirst = isCli || app.requestSingleInstanceLock()
if (!isFirst) app.exit(0)
app.on('second-instance', () => {
  if (mainWindow?.isMinimized()) mainWindow.restore()
  mainWindow?.show()
  mainWindow?.focus()
})

// ---------------------------------------------------------------------------
// Persistent logging (crash logs survive app restarts)
// ---------------------------------------------------------------------------
log.initialize()
log.transports.file.level = 'info'
log.transports.file.maxSize = 5 * 1024 * 1024 // 5 MB per file, auto-rotates
log.transports.console.level = is.dev ? 'debug' : 'info'
// Headless CLI mode (--cli): keep stdout clean for machine-readable output by
// silencing all app console logging; the file transport still records to disk.
if (isCli) log.transports.console.level = false
// Scrub secrets from log output before anything is written to disk or console.
installLogRedactor(log as unknown as Parameters<typeof installLogRedactor>[0])
// Logs land at: <userData>/logs/main.log — visible via "Open Log Folder" menu.
console.log = log.log.bind(log)
console.error = log.error.bind(log)
console.warn = log.warn.bind(log)
console.info = log.info.bind(log)

// Report the userData migration outcome now that logging is wired up.
if (_userDataMigration.migrated) {
  log.info(`[FrostDeck] Migrated legacy userData: ${_userDataMigration.from} -> ${_userDataMigration.to}`)
} else if (_userDataMigration.reason && _userDataMigration.from) {
  log.warn(`[FrostDeck] userData migration skipped: ${_userDataMigration.reason}`)
}

let mainWindow: BrowserWindow | null = null

// Track whether the app is truly quitting (Quit from tray / Cmd+Q) vs.
// the user just clicking the window X button.
let isQuitting = false

// ---------------------------------------------------------------------------
// Global error handlers
// ---------------------------------------------------------------------------

process.on('uncaughtException', (error) => {
  log.error('[FrostDeck] Uncaught exception:', error)
  try {
    dialog.showErrorBox(
      'FrostDeck, Unexpected Error',
      `${error.message}\n\nA full log is saved at:\n${log.transports.file.getFile().path}`,
    )
  } catch {
    // dialog may not be available before app is ready
  }
})

process.on('unhandledRejection', (reason) => {
  log.error('[FrostDeck] Unhandled promise rejection:', reason)
})

function openInBrowser({ url }: { url: string }): { action: 'deny' } {
  if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
  return { action: 'deny' }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: tokens.color.clear.dark,
    icon: resourcePath('icon.ico'),
    ...(process.platform === 'win32'
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: {
            color: tokens.color.shell.dark,
            symbolColor: tokens.color['text-2'].dark,
            height: 55
          }
        }
      : {
          frame: false,
          titleBarStyle: 'hidden'
        }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: true,
      spellcheck: false,
      // Enable the <webview> tag so the Webpage widget can embed sites that
      // refuse iframes via X-Frame-Options / CSP frame-ancestors. webview
      // runs in its own process and bypasses those restrictions.
      webviewTag: true,
    }
  })

  mainWindow.on('ready-to-show', () => {
    // If startWithOS + openAsHidden, keep hidden; otherwise show normally
    const startHidden = (settingsRepo.getSetting('startWithOS') as boolean | undefined) === true
    if (!startHidden || !app.getLoginItemSettings().wasOpenedAsHidden) {
      mainWindow?.show()
    }
    if (is.dev) {
      mainWindow?.webContents.openDevTools({ mode: 'detach' })
    }
  })

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[FrostDeck] Render process gone:', details.reason)
    if (details.reason === 'crashed' || details.reason === 'oom') {
      // Auto-reload on crash
      mainWindow?.webContents.reload()
    }
  })

  mainWindow.webContents.setWindowOpenHandler(openInBrowser)

  // This page can use everything FrostDeck can do. So nothing else may load in its place,
  // for example a file that somebody drops on the window.
  mainWindow.webContents.on('will-navigate', (event) => {
    const here = mainWindow?.webContents.getURL().split('#')[0]
    if (event.url.split('#')[0] !== here) event.preventDefault()
  })

  // Close-to-tray behaviour (configurable)
  mainWindow.on('close', (event) => {
    if (isQuitting) return // Let it close for real

    const minimizeToTray =
      (settingsRepo.getSetting('minimizeToTray') as boolean | undefined) ?? true

    if (minimizeToTray) {
      event.preventDefault()
      mainWindow?.hide()
      showMinimizeToTrayBalloon()
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Register safe-file protocol for loading local images in the renderer
function registerFileProtocol(): void {
  const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.bmp'])

  protocol.handle('safe-file', (request) => {
    // safe-file:///C:/path/to/image.png → file:///C:/path/to/image.png
    const filePath = decodeURIComponent(request.url.replace('safe-file:///', '').replace('safe-file://', ''))
    const normalized = resolve(filePath)

    // Validate file extension — only allow known image types
    const ext = extname(normalized).toLowerCase()
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      return new Response('Forbidden: only image files are allowed via safe-file', { status: 403 })
    }

    // Block system-critical paths
    const blocked = ['\\Windows\\System32', '\\Windows\\SysWOW64', '/etc/', '/usr/', '/bin/', '/sbin/']
    if (blocked.some(b => normalized.includes(b))) {
      return new Response('Access denied: system path', { status: 403 })
    }

    // Must be under userData or user home directory
    const userDataDir = app.getPath('userData')
    const home = resolve(homedir())
    if (!normalized.startsWith(userDataDir + sep) && !normalized.startsWith(home + sep)) {
      return new Response('Access denied: path outside allowed directories', { status: 403 })
    }

    return net.fetch(pathToFileURL(normalized).href)
  })
}

// ---------------------------------------------------------------------------
// IPC Handlers
// ---------------------------------------------------------------------------

// Files the person picked in a dialog of this program. The page may read and write
// these, and its own data folder, and nothing else.
const pickedFiles = new Set<string>()

function mayUseFile(path: string): boolean {
  return pickedFiles.has(path) || path.startsWith(app.getPath('userData') + sep)
}

function setupIPC(): void {
  ipcMain.handle('window:minimize', () => mainWindow?.minimize())
  ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow?.maximize()
    }
  })
  ipcMain.handle('window:close', () => mainWindow?.hide())
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized())
  ipcMain.handle('window:set-always-on-top', (_event, flag: boolean) => {
    mainWindow?.setAlwaysOnTop(!!flag)
  })

  ipcMain.handle('app:get-version', () => app.getVersion())

  // ---------------------------------------------------------------------------
  // Auto-launch (Start with OS)
  // ---------------------------------------------------------------------------

  ipcMain.handle('app:set-auto-launch', (_event, enabled: boolean) => {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      openAsHidden: true // start minimized to tray
    })
    settingsRepo.setSetting('startWithOS', enabled)
  })

  ipcMain.handle('app:get-auto-launch', () => {
    return app.getLoginItemSettings().openAtLogin
  })

  // ---------------------------------------------------------------------------
  // Database path (for the About / Data section in settings)
  // ---------------------------------------------------------------------------

  ipcMain.handle('app:get-db-path', () => {
    return join(app.getPath('userData'), 'frostdeck.db')
  })

  // ---------------------------------------------------------------------------
  // Re-register global hotkeys at runtime
  // ---------------------------------------------------------------------------

  ipcMain.handle('app:reregister-hotkeys', () => {
    reregisterHotkeys()
  })

  // NOTE: tile:execute is registered in ipc/launcher.ipc.ts via setupAllIPC()

  ipcMain.handle('dialog:save-file', async (_event, options?: { defaultPath?: string; filters?: { name: string; extensions: string[] }[]; title?: string }) => {
    if (!mainWindow) return null
    const result = await dialog.showSaveDialog(mainWindow, {
      title: options?.title ?? 'Save file',
      defaultPath: options?.defaultPath,
      filters: options?.filters ?? [{ name: 'FrostDeck', extensions: ['frostdeck'] }],
    })
    if (result.canceled || !result.filePath) return null
    pickedFiles.add(resolve(result.filePath))
    return result.filePath
  })

  ipcMain.handle('fs:read-file', async (event, filePath: string) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    const normalized = resolve(filePath)
    if (!mayUseFile(normalized)) {
      console.warn(`[FrostDeck] fs:read-file blocked a path the person did not pick: ${normalized}`)
      throw new Error('Access denied: pick the file in the dialog first')
    }
    return await readFile(normalized, 'utf-8')
  })

  ipcMain.handle('fs:write-file', async (event, filePath: string, content: string) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    const normalized = resolve(filePath)
    if (!mayUseFile(normalized)) {
      console.warn(`[FrostDeck] fs:write-file blocked a path the person did not pick: ${normalized}`)
      throw new Error('Access denied: pick the file in the dialog first')
    }
    await writeFile(normalized, content, 'utf-8')
  })

  ipcMain.handle('dialog:open-file', async (_event, options?: { filters?: { name: string; extensions: string[] }[]; title?: string }) => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options?.title ?? 'Select a file',
      filters: options?.filters ?? [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico'] },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['openFile'],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    pickedFiles.add(resolve(result.filePaths[0]))
    return result.filePaths[0]
  })

  ipcMain.handle('dialog:open-directory', async (_event, options?: { title?: string; defaultPath?: string }) => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options?.title ?? 'Select a folder',
      defaultPath: options?.defaultPath,
      properties: ['openDirectory'],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.frostdeck.app')

  // ── Headless CLI mode ────────────────────────────────────────────────────
  // `frostdeck <cmd>` (via bin/frostdeck.mjs) spawns the app with `--cli`. We
  // initialise the database (workflow CRUD/run need it) but create NO window,
  // register NO IPC, run the command, and exit with its status code.
  if (isCli) {
    let code = 1
    try {
      // The dispatcher initialises the database lazily, only for commands that
      // touch it — discovery commands (nodes/schema/validate) stay DB-free.
      const { runCli } = await import('./cli/dispatch')
      code = await runCli(process.argv)
    } catch (err) {
      process.stderr.write(`frostdeck: ${err instanceof Error ? err.message : String(err)}\n`)
    }
    app.exit(code)
    return
  }

  app.on('browser-window-created', (_, window) => {
    // Ctrl and plus, minus or 0 make everything larger or smaller. Each page has its
    // own address, and the size belongs to the address, so it moves along here.
    optimizer.watchWindowShortcuts(window, { zoom: true })
    let zoom = 0
    window.webContents.on('did-start-navigation', () => { zoom = window.webContents.getZoomLevel() })
    window.webContents.on('did-navigate-in-page', () => window.webContents.setZoomLevel(zoom))
  })

  // ── Content-Security-Policy ──────────────────────────────────────────────
  // Strict CSP in production — blocks arbitrary remote scripts. In dev we
  // have to allow Vite's inline React-Refresh preamble + eval (both are
  // injected by @vitejs/plugin-react for HMR). The bundled prod build has
  // no inline scripts, so the strict policy works cleanly there.
  //
  // The Webpage widget uses Electron's <webview> tag to embed external
  // sites. The renderer's CSP gates what the webview is allowed to load,
  // so `frame-src` / `child-src` must include http: and https:.
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const devSrc = is.dev ? " http://localhost:* ws://localhost:*" : ''
    // Dev-only: React Refresh uses `new Function(...)` and an inline boot
    // script. We relax script-src to 'unsafe-inline' + 'unsafe-eval' in dev
    // and keep them OFF in prod.
    const scriptSrc = is.dev
      ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'" + devSrc
      : "script-src 'self' 'wasm-unsafe-eval'"
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          [
            "default-src 'self'" + devSrc,
            scriptSrc,
            "style-src 'self' 'unsafe-inline'" + devSrc,
            "font-src 'self' data:",
            "img-src 'self' data: blob: safe-file: https: http:",
            "connect-src 'self' https: wss:" + devSrc,
            "media-src 'self' data: blob: https:",
            // Allow <webview> / <iframe> to load external pages (Webpage widget)
            "frame-src 'self' https: http:" + devSrc,
            "child-src 'self' https: http:" + devSrc,
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
          ].join('; '),
        ],
      },
    })
  })

  // Initialise database BEFORE creating the window so data is ready
  initDatabase()

  // Apply auto-launch setting from DB on startup
  const startWithOS = (settingsRepo.getSetting('startWithOS') as boolean | undefined) ?? false
  app.setLoginItemSettings({
    openAtLogin: startWithOS,
    openAsHidden: true
  })

  // Pages in the web page tile are strangers: no camera, no microphone, no place, no new windows.
  const widgetPages = session.fromPartition('persist:frostdeck-widgets')
  widgetPages.setPermissionRequestHandler((_contents, _permission, answer) => answer(false))
  widgetPages.setPermissionCheckHandler(() => false)
  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() === 'webview') contents.setWindowOpenHandler(openInBrowser)
  })

  registerFileProtocol()
  setupIPC()
  setupAllIPC()
  registerScreenIPC()
  registerRecorderIPC()
  registerSecretsIPC()
  registerSchedulerIPC()
  createWindow()

  // Register network:fetch IPC for API Builder (CORS-free requests).
  // The SSRF guard, rate limit and size cap live in the shared guardedFetch so
  // the webhook test path (webhooks:test) reuses the exact same guard + budget.
  ipcMain.handle('network:fetch', async (event, options: { url: string; method: string; headers?: Record<string, string>; body?: string }) => {
    // Trusted sender check
    if (!isTrustedSender(event)) {
      return { status: 0, statusText: 'Untrusted sender', headers: {}, body: '', time: 0, size: 0 }
    }
    return guardedFetch(options)
  })

  // ── LLM IPC handlers ──────────────────────────────────────────────────
  // Everything that needs AI (workflow node, tile builder, workflow builder)
  // goes through these two handlers. Keys stay in the main process.
  const llm = await import('./services/llm-client')

  ipcMain.handle('llm:complete', async (event, req: Parameters<typeof llm.complete>[0]) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    try {
      return { ok: true as const, ...(await llm.complete(req)) }
    } catch (err) {
      const code = err instanceof llm.LlmError ? err.code : 'error'
      return { ok: false as const, error: err instanceof Error ? err.message : String(err), code }
    }
  })

  ipcMain.handle('llm:complete-structured', async (event, req: Parameters<typeof llm.completeStructured>[0]) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    try {
      return { ok: true as const, ...(await llm.completeStructured(req)) }
    } catch (err) {
      const code = err instanceof llm.LlmError ? err.code : 'error'
      return { ok: false as const, error: err instanceof Error ? err.message : String(err), code }
    }
  })

  ipcMain.handle('llm:availability', async (event, baseUrl?: string) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    return llm.providerAvailability(baseUrl)
  })

  ipcMain.handle('llm:ollama-models', async (event, baseUrl?: string) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    return llm.ollamaListModels(baseUrl)
  })

  // Initialise tray
  if (mainWindow) {
    createTrayManager(mainWindow)
  }

  // Register global hotkeys from settings
  if (mainWindow) {
    registerGlobalHotkeys(mainWindow)
  }

  // Start scheduler daemon
  try {
    startSchedulerDaemon()
    console.log('[FrostDeck] Scheduler daemon started')
  } catch (err) {
    console.error('[FrostDeck] Failed to start scheduler:', err)
  }

  // Init clipboard-change trigger dispatcher (only polls when subscribed)
  if (mainWindow) {
    try {
      initClipboardTriggerDispatcher(mainWindow)
      console.log('[FrostDeck] Clipboard trigger dispatcher ready')
    } catch (err) {
      console.error('[FrostDeck] Clipboard dispatcher init failed:', err)
    }
  }

  // IPC for renderer to refresh clipboard subscriptions after
  // workflow create / update / delete (called from workflow.ipc).
  ipcMain.handle('triggers:refresh-clipboard', () => {
    try { refreshClipboardSubscriptions() } catch { /* ignore */ }
  })

  // ── Auto-update ────────────────────────────────────────────────────────
  // Checks for updates on startup (prod only) and every 6 hours afterward.
  // Silent check — dialog surfaces only when a download is ready.
  //
  // The `electron-updater` module is dynamically imported here, NOT at the
  // top of the file. It pulls in a sizeable dep tree (got, semver, …) that
  // we do not want to pay for on cold start. The first check is delayed
  // 5 s anyway, so deferring the import has no functional impact.
  if (!is.dev) {
    type AutoUpdaterModule = typeof import('electron-updater')
    let autoUpdaterPromise: Promise<AutoUpdaterModule['autoUpdater']> | null = null
    const getAutoUpdater = (): Promise<AutoUpdaterModule['autoUpdater']> => {
      if (!autoUpdaterPromise) {
        autoUpdaterPromise = import('electron-updater').then((mod) => {
          // electron-updater is CommonJS, so its exports can sit under `default`.
          const updater = mod.autoUpdater ?? (mod as unknown as { default: AutoUpdaterModule }).default.autoUpdater
          updater.logger = log
          updater.autoDownload = true
          updater.autoInstallOnAppQuit = true
          updater.on('update-available', (info: { version: string }) => {
            log.info('[FrostDeck] Update available:', info.version)
            mainWindow?.webContents.send('app:update-available', { version: info.version })
          })
          updater.on('update-downloaded', (info: { version: string }) => {
            log.info('[FrostDeck] Update downloaded:', info.version)
            mainWindow?.webContents.send('app:update-downloaded', { version: info.version })
          })
          updater.on('error', (err: Error) => {
            log.warn('[FrostDeck] Auto-updater error (non-fatal):', err.message)
          })
          return updater
        })
      }
      return autoUpdaterPromise
    }

    // First check shortly after boot — also the trigger that loads the module.
    setTimeout(() => {
      getAutoUpdater()
        .then((u) => u.checkForUpdates())
        .catch((err) => log.warn('[FrostDeck] Update check failed:', err))
    }, 10_000)
    // Then every 6 hours
    setInterval(() => {
      getAutoUpdater()
        .then((u) => u.checkForUpdates())
        .catch((err) => log.warn('[FrostDeck] Update check failed:', err))
    }, 6 * 60 * 60 * 1000)

    // Renderer-triggered update commands — also lazy-load on demand.
    ipcMain.handle('app:check-for-updates', async () => {
      try {
        const updater = await getAutoUpdater()
        const result = await updater.checkForUpdates()
        return { success: true, version: result?.updateInfo.version }
      } catch (err) {
        return { success: false, error: err instanceof Error ? err.message : String(err) }
      }
    })
    ipcMain.handle('app:quit-and-install', async () => {
      const updater = await getAutoUpdater()
      updater.quitAndInstall()
    })
  }

  // ── Renderer-facing log accessor ───────────────────────────────────────
  ipcMain.handle('app:get-log-path', () => log.transports.file.getFile().path)
  ipcMain.handle('app:open-log-folder', () => {
    const logPath = log.transports.file.getFile().path
    shell.showItemInFolder(logPath)
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  isQuitting = true
  closeDatabase()
})

app.on('will-quit', () => {
  unregisterAllHotkeys()
  globalShortcut.unregisterAll()
  destroyTray()
  try { stopSchedulerDaemon() } catch { /* ignore */ }
  try { shutdownClipboardTriggerDispatcher() } catch { /* ignore */ }
  try { powershellHost.shutdown() } catch { /* ignore */ }
  // Dynamic import keeps screen-capture (and its lazy tesseract.js loader)
  // out of the main-process import graph at startup. If OCR was never used,
  // tesseractPromise is still null and shutdownOcrWorker() is a no-op.
  void import('./services/screen-capture')
    .then((m) => m.shutdownOcrWorker())
    .catch(() => { /* ignore */ })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
