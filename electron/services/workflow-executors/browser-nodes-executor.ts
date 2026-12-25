// ---------------------------------------------------------------------------
// FrostDeck  -  Browser Nodes Executor
// ---------------------------------------------------------------------------
// 5 new browser nodes: open-url-in (specific browser), browser-bookmarks
// (read-only), tab-control (hotkey-driven), url-title-lookup, get-active-url.
// ---------------------------------------------------------------------------

import { shell } from 'electron'
import { promises as fs } from 'fs'
import * as path from 'path'
import * as os from 'os'
import { sendKeys } from '../input-simulator'
import { loadWinput } from '../../utils/winput'
import { assertSafeWorkflowUrl } from '../workflow-execution-guards'
import { startProgram } from '../../utils/start-program'

export interface WorkflowExecutorResult {
  output: unknown
  activeHandle?: string
}

function createResult(output: unknown, activeHandle?: string): WorkflowExecutorResult {
  return { output, activeHandle }
}

// ---------------------------------------------------------------------------
// Browser path lookup
// ---------------------------------------------------------------------------

interface BrowserSpec {
  paths: string[]
  incognitoFlag?: string
  profileFlag?: string
}

function resolveBrowserCandidates(browser: string): BrowserSpec | null {
  const plat = process.platform
  const b = browser.toLowerCase()

  const PROGRAM_FILES = process.env['ProgramFiles'] ?? 'C:\\Program Files'
  const PROGRAM_FILES_X86 = process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)'
  const LOCAL_APPDATA = process.env['LOCALAPPDATA'] ?? `${os.homedir()}\\AppData\\Local`

  if (b === 'default') return null

  if (plat === 'win32') {
    if (b === 'chrome') return {
      paths: [
        `${PROGRAM_FILES}\\Google\\Chrome\\Application\\chrome.exe`,
        `${PROGRAM_FILES_X86}\\Google\\Chrome\\Application\\chrome.exe`,
        `${LOCAL_APPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
      ],
      incognitoFlag: '--incognito',
      profileFlag: '--profile-directory=',
    }
    if (b === 'edge') return {
      paths: [
        `${PROGRAM_FILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
        `${PROGRAM_FILES_X86}\\Microsoft\\Edge\\Application\\msedge.exe`,
      ],
      incognitoFlag: '--inprivate',
      profileFlag: '--profile-directory=',
    }
    if (b === 'firefox') return {
      paths: [
        `${PROGRAM_FILES}\\Mozilla Firefox\\firefox.exe`,
        `${PROGRAM_FILES_X86}\\Mozilla Firefox\\firefox.exe`,
      ],
      incognitoFlag: '-private-window',
      profileFlag: '-P ',
    }
    if (b === 'brave') return {
      paths: [
        `${PROGRAM_FILES}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
        `${LOCAL_APPDATA}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
      ],
      incognitoFlag: '--incognito',
      profileFlag: '--profile-directory=',
    }
  }

  if (plat === 'darwin') {
    if (b === 'chrome') return {
      paths: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
      incognitoFlag: '--incognito', profileFlag: '--profile-directory=',
    }
    if (b === 'edge') return {
      paths: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
      incognitoFlag: '--inprivate', profileFlag: '--profile-directory=',
    }
    if (b === 'firefox') return {
      paths: ['/Applications/Firefox.app/Contents/MacOS/firefox'],
      incognitoFlag: '-private-window', profileFlag: '-P ',
    }
    if (b === 'safari') return { paths: ['/Applications/Safari.app/Contents/MacOS/Safari'] }
    if (b === 'brave') return {
      paths: ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'],
      incognitoFlag: '--incognito', profileFlag: '--profile-directory=',
    }
  }

  // Linux
  if (b === 'chrome') return { paths: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'], incognitoFlag: '--incognito', profileFlag: '--profile-directory=' }
  if (b === 'firefox') return { paths: ['/usr/bin/firefox'], incognitoFlag: '-private-window', profileFlag: '-P ' }
  if (b === 'brave') return { paths: ['/usr/bin/brave', '/usr/bin/brave-browser'], incognitoFlag: '--incognito' }
  if (b === 'edge') return { paths: ['/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'], incognitoFlag: '--inprivate' }

  return null
}

async function firstExisting(paths: string[]): Promise<string | null> {
  for (const p of paths) {
    try { await fs.access(p); return p } catch { /* try next */ }
  }
  return null
}

// ---------------------------------------------------------------------------
// open-url-in — launch a specific browser with optional incognito/profile
// ---------------------------------------------------------------------------

export async function executeOpenUrlIn(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = assertSafeWorkflowUrl(String(config.url ?? '').trim(), 'Open URL in browser', ['http:', 'https:'])
  const browser = String(config.browser ?? 'default').toLowerCase()
  const incognito = config.incognito === true
  const profile = String(config.profile ?? '').trim()

  // A normal window instead of a private one would be a nasty surprise.
  const noPrivateWindow = () => new Error(`Open URL: no private window, because "${browser}" was not found. Choose Chrome, Edge, Firefox or Brave.`)

  if (browser === 'default') {
    if (incognito) throw noPrivateWindow()
    await shell.openExternal(url)
    return createResult({ url, browser: 'default', opened: true })
  }

  const spec = resolveBrowserCandidates(browser)
  if (!spec) {
    // Unknown browser name — fall back to default browser
    if (incognito) throw noPrivateWindow()
    await shell.openExternal(url)
    return createResult({ url, browser: 'default', fallback: true, opened: true })
  }
  const exe = await firstExisting(spec.paths)
  if (!exe) {
    if (incognito) throw noPrivateWindow()
    await shell.openExternal(url)
    return createResult({ url, browser, fallback: true, reason: 'not-installed', opened: true })
  }
  const args: string[] = []
  if (incognito && spec.incognitoFlag) args.push(spec.incognitoFlag)
  if (profile && spec.profileFlag) {
    // Firefox uses `-P Profile` (space), Chromium uses `--profile-directory=Profile`
    if (spec.profileFlag.endsWith(' ')) {
      args.push(spec.profileFlag.trim(), profile)
    } else {
      args.push(`${spec.profileFlag}${profile}`)
    }
  }
  args.push(url)
  try {
    await startProgram(exe, args)
    return createResult({ url, browser, incognito, profile: profile || null, opened: true })
  } catch (err) {
    if (incognito) throw err
    await shell.openExternal(url)
    return createResult({ url, browser, fallback: true, error: err instanceof Error ? err.message : String(err) })
  }
}

// ---------------------------------------------------------------------------
// browser-bookmarks — read-only list / search
// ---------------------------------------------------------------------------

interface BookmarkEntry {
  title: string
  url: string
  folder?: string
  browser: string
}

async function readChromiumBookmarks(browser: string, profile = 'Default'): Promise<BookmarkEntry[]> {
  const plat = process.platform
  const home = os.homedir()
  let file = ''
  if (browser === 'chrome') {
    file = plat === 'win32'
      ? path.join(home, 'AppData', 'Local', 'Google', 'Chrome', 'User Data', profile, 'Bookmarks')
      : plat === 'darwin'
      ? path.join(home, 'Library', 'Application Support', 'Google', 'Chrome', profile, 'Bookmarks')
      : path.join(home, '.config', 'google-chrome', profile, 'Bookmarks')
  } else if (browser === 'edge') {
    file = plat === 'win32'
      ? path.join(home, 'AppData', 'Local', 'Microsoft', 'Edge', 'User Data', profile, 'Bookmarks')
      : plat === 'darwin'
      ? path.join(home, 'Library', 'Application Support', 'Microsoft Edge', profile, 'Bookmarks')
      : path.join(home, '.config', 'microsoft-edge', profile, 'Bookmarks')
  } else if (browser === 'brave') {
    file = plat === 'win32'
      ? path.join(home, 'AppData', 'Local', 'BraveSoftware', 'Brave-Browser', 'User Data', profile, 'Bookmarks')
      : plat === 'darwin'
      ? path.join(home, 'Library', 'Application Support', 'BraveSoftware', 'Brave-Browser', profile, 'Bookmarks')
      : path.join(home, '.config', 'BraveSoftware', 'Brave-Browser', profile, 'Bookmarks')
  }
  if (!file) return []
  let raw: string
  try { raw = await fs.readFile(file, 'utf-8') } catch { return [] }
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { return [] }
  const out: BookmarkEntry[] = []
  function walk(node: unknown, folder: string): void {
    if (!node || typeof node !== 'object') return
    const n = node as Record<string, unknown>
    const type = String(n.type ?? '')
    if (type === 'url') {
      out.push({ title: String(n.name ?? ''), url: String(n.url ?? ''), folder, browser })
    } else if (type === 'folder' && Array.isArray(n.children)) {
      const childFolder = folder ? `${folder}/${String(n.name ?? '')}` : String(n.name ?? '')
      for (const c of n.children as unknown[]) walk(c, childFolder)
    }
  }
  const roots = (parsed as { roots?: Record<string, unknown> }).roots ?? {}
  for (const root of Object.values(roots)) walk(root, '')
  return out
}

export async function executeBrowserBookmarks(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const browser = String(config.browser ?? 'chrome').toLowerCase()
  const action = String(config.action ?? 'list').toLowerCase()
  const query = String(config.query ?? '').trim().toLowerCase()
  const profile = String(config.profile ?? 'Default').trim() || 'Default'

  if (!['chrome', 'edge', 'brave'].includes(browser)) {
    throw new Error(`browser-bookmarks: ${browser} is not yet supported (supports: chrome, edge, brave)`)
  }

  let bookmarks = await readChromiumBookmarks(browser, profile)

  if (action === 'search' && query) {
    bookmarks = bookmarks.filter((b) =>
      b.title.toLowerCase().includes(query) || b.url.toLowerCase().includes(query),
    )
  }

  return createResult({ browser, count: bookmarks.length, bookmarks })
}

// ---------------------------------------------------------------------------
// tab-control — send the browser-native hotkey via the winput addon
// ---------------------------------------------------------------------------

export async function executeTabControl(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const action = String(config.action ?? 'new').toLowerCase()

  const isMac = process.platform === 'darwin'
  const mod = isMac ? 'cmd' : 'ctrl'
  const map: Record<string, string> = {
    new: `${mod}+t`,
    close: `${mod}+w`,
    duplicate: isMac ? 'cmd+shift+k' : 'alt+shift+d',
    reload: `${mod}+r`,
    'hard-reload': `${mod}+shift+r`,
    next: `${mod}+Tab`,
    prev: `${mod}+shift+Tab`,
    last: isMac ? 'cmd+9' : 'ctrl+9',
    reopen: `${mod}+shift+t`,
    devtools: isMac ? 'cmd+alt+i' : 'ctrl+shift+i',
  }
  const combo = map[action]
  if (!combo) {
    throw new Error(`tab-control: unknown action "${action}"`)
  }

  await sendKeys(combo)
  return createResult({ action, combo })
}

// ---------------------------------------------------------------------------
// url-title-lookup — fetch a URL and parse its <title>
// ---------------------------------------------------------------------------

export async function executeUrlTitleLookup(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = assertSafeWorkflowUrl(String(config.url ?? '').trim(), 'URL title lookup', ['http:', 'https:'])
  const timeout = Math.max(500, Math.min(60000, Number(config.timeout ?? 5000)))
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeout)
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'FrostDeck/1.0 (+workflow-engine)' },
    })
    const text = (await res.text()).slice(0, 200_000)
    const match = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    const title = match ? match[1].replace(/\s+/g, ' ').trim() : ''
    return createResult({ url, status: res.status, title })
  } finally {
    clearTimeout(timer)
  }
}

// ---------------------------------------------------------------------------
// get-active-url — parse the active browser window's title to extract URL/title
// ---------------------------------------------------------------------------

export async function executeGetActiveUrl(): Promise<WorkflowExecutorResult> {
  const native = loadWinput()?.native as { getForegroundWindow?: () => unknown } | null | undefined
  if (!native?.getForegroundWindow) {
    throw new Error('get-active-url: native window helper unavailable')
  }
  const info = native.getForegroundWindow() as { title?: string; processName?: string } | null
  if (!info) return createResult({ url: '', title: '', browser: '' })
  const process = String(info.processName ?? '').toLowerCase()
  const title = String(info.title ?? '')
  // Most Chromium browsers follow "Page Title — Browser Name" in titles; URLs
  // aren't exposed in window titles unless the user has the full-URL setting.
  // We return the best guess — the title minus a trailing " - Browser" tail.
  let browser = ''
  if (process.includes('chrome')) browser = 'chrome'
  else if (process.includes('msedge') || process.includes('edge')) browser = 'edge'
  else if (process.includes('firefox')) browser = 'firefox'
  else if (process.includes('brave')) browser = 'brave'
  else if (process.includes('safari')) browser = 'safari'

  let pageTitle = title
  // Trim trailing " — Browser Name" suffix
  const sepMatch = title.match(/^(.*?)(?:\s[—\-–]\s[^—\-–]+)$/)
  if (sepMatch) pageTitle = sepMatch[1].trim()

  // Try to extract a URL from the title if present (rare but some browsers show it)
  const urlMatch = title.match(/(https?:\/\/\S+)/)
  return createResult({
    url: urlMatch ? urlMatch[1] : '',
    title: pageTitle,
    fullTitle: title,
    browser,
    processName: info.processName ?? '',
  })
}
