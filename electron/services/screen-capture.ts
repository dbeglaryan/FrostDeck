// ---------------------------------------------------------------------------
// FrostDeck  -  Screen Capture Service
// Screenshots, pixel colors, finding a picture on the screen, and OCR.
// ---------------------------------------------------------------------------

import { desktopCapturer, screen } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomBytes } from 'crypto'
import { findImageAnchor } from './image-anchor'
import { loadWinput } from '../utils/winput'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ScreenshotOptions {
  region: 'full' | 'window' | 'custom'
  x?: number
  y?: number
  width?: number
  height?: number
  savePath?: string
  /**
   * 0-based display index. When omitted, uses the primary display. When set,
   * `x`/`y` are interpreted as coordinates within THAT display's origin-0
   * local space, and the final crop is taken from that display's source.
   */
  displayIndex?: number
  /**
   * Match a window by title or process name (case-insensitive substring).
   * When set, the window's screen bounds are used as the capture region
   * (overrides x/y/width/height). Requires the native winput addon.
   */
  windowMatch?: string
}

export interface DisplayInfo {
  index: number
  id: number
  primary: boolean
  label: string
  bounds: { x: number; y: number; width: number; height: number }
  workArea: { x: number; y: number; width: number; height: number }
  scaleFactor: number
  rotation: number
  internal: boolean
}

export interface ScreenshotResult {
  filePath: string
  width: number
  height: number
}

export interface PixelColorResult {
  x: number
  y: number
  hex: string
  r: number
  g: number
  b: number
}

// ---------------------------------------------------------------------------
// listDisplays — enumerate every monitor with bounds, scale, primary flag.
// Used by OCR/screenshot config panels (dropdown) and by the list-displays
// workflow node.
// ---------------------------------------------------------------------------

export function listDisplays(): DisplayInfo[] {
  const displays = screen.getAllDisplays()
  const primaryId = screen.getPrimaryDisplay().id
  return displays.map((d, i) => ({
    index: i,
    id: d.id,
    primary: d.id === primaryId,
    label: d.label || `Display ${i + 1}`,
    bounds: { ...d.bounds },
    workArea: { ...d.workArea },
    scaleFactor: d.scaleFactor,
    rotation: d.rotation,
    internal: d.internal,
  }))
}

/**
 * Resolve the screen bounds of a window whose title or process name matches
 * `query` (case-insensitive substring). Uses the native winput addon.
 * Returns null when no match or the addon is unavailable.
 */
export function findWindowBounds(query: string): {
  x: number; y: number; width: number; height: number;
  title: string; processName: string;
} | null {
  if (!query) return null
  try {
    const native = loadWinput()?.native
    if (!native) return null
    const findFn = (native as Record<string, unknown>).findWindow as
      | ((processName: string, title: string) => { rect?: { x: number; y: number; w: number; h: number }; title?: string; processName?: string } | null)
      | undefined
    if (!findFn) return null
    const info = findFn(query, '') ?? findFn('', query)
    if (!info || !info.rect) return null
    return {
      x: info.rect.x,
      y: info.rect.y,
      width: info.rect.w,
      height: info.rect.h,
      title: info.title ?? '',
      processName: info.processName ?? '',
    }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// takeScreenshot
// ---------------------------------------------------------------------------

export async function takeScreenshot(options: ScreenshotOptions): Promise<ScreenshotResult> {
  let { region, x = 0, y = 0, width = 1920, height = 1080 } = options
  const { savePath, displayIndex, windowMatch } = options

  // If windowMatch is provided, resolve the window's bounds and use those as
  // the capture region (overriding any x/y/width/height the caller set).
  if (windowMatch) {
    const bounds = findWindowBounds(windowMatch)
    if (!bounds) throw new Error(`No window found matching "${windowMatch}"`)
    region = 'custom'
    x = bounds.x
    y = bounds.y
    width = bounds.width
    height = bounds.height
  }

  // Determine which display to capture. displayIndex when set, otherwise the
  // display that contains (x, y) if custom, otherwise the primary display.
  const displays = screen.getAllDisplays()
  const primary = screen.getPrimaryDisplay()
  let targetDisplay = primary
  if (typeof displayIndex === 'number' && displays[displayIndex]) {
    targetDisplay = displays[displayIndex]
  } else if (region === 'custom') {
    const found = displays.find((d) =>
      x >= d.bounds.x && x < d.bounds.x + d.bounds.width &&
      y >= d.bounds.y && y < d.bounds.y + d.bounds.height,
    )
    if (found) targetDisplay = found
  }

  const { width: screenWidth, height: screenHeight } = targetDisplay.size
  const scaleFactor = targetDisplay.scaleFactor

  // Capture all screen sources — desktopCapturer returns one per display. We
  // match by display_id (the source's display_id is a stringified Electron
  // Display.id) so we pick the right one on multi-monitor setups.
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(screenWidth * scaleFactor),
      height: Math.round(screenHeight * scaleFactor),
    },
  })

  if (sources.length === 0) {
    throw new Error('No screen sources available for capture')
  }

  const source = sources.find((s) => String(s.display_id) === String(targetDisplay.id)) ?? sources[0]
  const image = source.thumbnail

  let finalImage = image

  // Crop to the custom region. Coordinates are SCREEN-GLOBAL (multi-monitor
  // layout origin). Translate into the target display's local origin before
  // cropping the thumbnail.
  if (region === 'custom') {
    const localX = x - targetDisplay.bounds.x
    const localY = y - targetDisplay.bounds.y
    const cropRect = {
      x: Math.round(localX * scaleFactor),
      y: Math.round(localY * scaleFactor),
      width: Math.round(width * scaleFactor),
      height: Math.round(height * scaleFactor),
    }
    finalImage = image.crop(cropRect)
  }

  // Determine save path
  const fileName = `screenshot-${randomBytes(4).toString('hex')}.png`
  const filePath = savePath || join(tmpdir(), 'frostdeck', fileName)

  // Ensure directory exists
  const dir = filePath.substring(0, filePath.lastIndexOf(/[/\\]/.test(filePath) ? (filePath.includes('\\') ? '\\' : '/') : '/'))
  const { mkdir } = await import('fs/promises')
  await mkdir(dir || join(tmpdir(), 'frostdeck'), { recursive: true })

  // Write the PNG to disk
  const pngBuffer = finalImage.toPNG()
  await writeFile(filePath, pngBuffer)

  const size = finalImage.getSize()

  return {
    filePath,
    width: size.width,
    height: size.height,
  }
}

// ---------------------------------------------------------------------------
// getPixelColor
// ---------------------------------------------------------------------------

export async function getPixelColor(x: number, y: number): Promise<PixelColorResult> {
  const primaryDisplay = screen.getPrimaryDisplay()
  const { width: screenWidth, height: screenHeight } = primaryDisplay.size
  const scaleFactor = primaryDisplay.scaleFactor

  // Capture a small region around the pixel
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(screenWidth * scaleFactor),
      height: Math.round(screenHeight * scaleFactor),
    },
  })

  if (sources.length === 0) {
    throw new Error('No screen sources available for pixel color reading')
  }

  const source = sources[0]
  const image = source.thumbnail

  // Crop to a 1x1 pixel at the target coordinates
  const cropRect = {
    x: Math.round(x * scaleFactor),
    y: Math.round(y * scaleFactor),
    width: 1,
    height: 1,
  }

  const pixel = image.crop(cropRect)
  const bitmap = pixel.toBitmap()

  // Bitmap is BGRA format
  const b = bitmap[0]
  const g = bitmap[1]
  const r = bitmap[2]

  const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`

  return { x, y, hex, r, g, b }
}

// ---------------------------------------------------------------------------
// findImageOnScreen
// ---------------------------------------------------------------------------

/** Look for a picture on the main screen. x and y are the middle of the match. */
export async function findImageOnScreen(
  imagePath: string,
  confidence: number,
): Promise<{ found: boolean; x: number; y: number; confidence: number }> {
  const image = await readFile(imagePath)
  const match = await findImageAnchor(image.toString('base64'), confidence)
  if (!match) return { found: false, x: 0, y: 0, confidence: 0 }
  return {
    found: true,
    x: match.x + Math.round(match.width / 2),
    y: match.y + Math.round(match.height / 2),
    confidence: match.score,
  }
}

// ---------------------------------------------------------------------------
// ocrReadRegion — Tesseract.js-backed OCR
// ---------------------------------------------------------------------------
// Lazily initializes one tesseract worker per app session (init is slow,
// ~1-3 seconds). All subsequent recognize() calls reuse the same worker.
// We capture the region from the desktop, hand the PNG buffer to tesseract,
// and return `{ success, text, confidence, lines }`.
//
// Lazy-load convention: see the `getXxx()` helpers in `workflow-runner.ts`.
// Tesseract is heavy (~3 MB module + WASM), so we
// never `import` it at module top — `getTesseract()` resolves on first OCR.
// ---------------------------------------------------------------------------

type Tesseract = typeof import('tesseract.js')
type TesseractWorker = Awaited<ReturnType<Tesseract['createWorker']>>

// Module-cached Promise — the dynamic import() runs at most once for the
// life of the process. Subsequent calls reuse the resolved module reference.
let tesseractPromise: Promise<Tesseract> | null = null
function getTesseract(): Promise<Tesseract> {
  if (!tesseractPromise) tesseractPromise = import('tesseract.js')
  return tesseractPromise
}

// Worker reuse: a single warm worker is kept for the life of the process.
// `Tesseract.createWorker()` is slow (~1-3 s, downloads `eng.traineddata`
// to its cache on first call), so a single shared worker is much faster
// than per-call construction. `worker.recognize()` is internally serialized
// by tesseract.js (it queues jobs onto its WebWorker), so concurrent
// callers are safe — they wait their turn rather than race. Language is
// fixed to 'eng' across the app, so we never need to swap traineddata.
let cachedWorker: TesseractWorker | null = null
let workerInitPromise: Promise<TesseractWorker> | null = null

async function getOcrWorker(): Promise<TesseractWorker> {
  if (cachedWorker) return cachedWorker
  if (workerInitPromise) return workerInitPromise
  workerInitPromise = (async () => {
    const tess = await getTesseract()
    const worker = await tess.createWorker('eng', 1, {
      // Silent by default — only log the major lifecycle events, not every progress tick
      logger: () => { /* noop */ },
    })
    cachedWorker = worker
    return worker
  })()
  const w = await workerInitPromise
  workerInitPromise = null
  return w
}

export interface OcrOptions {
  /** Screen-global x/y (only used when region is 'custom' and no windowMatch is set) */
  x?: number
  y?: number
  width?: number
  height?: number
  /** Match a window by title or process name — the window's rect becomes the region. */
  windowMatch?: string
  /** 0-based display index. Useful for full-display OCR without specifying coords. */
  displayIndex?: number
  /** Scope: 'region' (default, uses x/y/w/h), 'window' (uses windowMatch), 'display' (whole display). */
  scope?: 'region' | 'window' | 'display'
}

/**
 * Capture a screen region and run Tesseract OCR on it. Supports:
 *   - scope: 'region' — x/y/w/h in screen-global coords
 *   - scope: 'window' — uses windowMatch (title/process substring)
 *   - scope: 'display' — captures an entire display by displayIndex
 */
export async function ocrReadRegion(
  options: OcrOptions,
): Promise<
  | { success: true; text: string; confidence: number; lines: string[]; capturedRegion: { x: number; y: number; width: number; height: number } }
  | { success: false; message: string }
> {
  const scope = options.scope ?? (options.windowMatch ? 'window' : typeof options.displayIndex === 'number' ? 'display' : 'region')

  // Resolve the capture parameters based on scope.
  const shotOpts: ScreenshotOptions = { region: 'custom' }
  if (scope === 'window') {
    if (!options.windowMatch) return { success: false, message: 'OCR scope=window requires windowMatch' }
    const bounds = findWindowBounds(options.windowMatch)
    if (!bounds) return { success: false, message: `No window matching "${options.windowMatch}"` }
    shotOpts.x = bounds.x
    shotOpts.y = bounds.y
    shotOpts.width = bounds.width
    shotOpts.height = bounds.height
  } else if (scope === 'display') {
    const idx = options.displayIndex ?? 0
    const displays = listDisplays()
    const d = displays[idx]
    if (!d) return { success: false, message: `No display at index ${idx} (have ${displays.length})` }
    shotOpts.x = d.bounds.x
    shotOpts.y = d.bounds.y
    shotOpts.width = d.bounds.width
    shotOpts.height = d.bounds.height
    shotOpts.displayIndex = idx
  } else {
    shotOpts.x = options.x ?? 0
    shotOpts.y = options.y ?? 0
    shotOpts.width = options.width ?? 500
    shotOpts.height = options.height ?? 100
    if (typeof options.displayIndex === 'number') shotOpts.displayIndex = options.displayIndex
  }

  if (!Number.isFinite(shotOpts.width) || !Number.isFinite(shotOpts.height) || (shotOpts.width ?? 0) <= 0 || (shotOpts.height ?? 0) <= 0) {
    return { success: false, message: 'OCR region width/height must be positive integers' }
  }

  let shot: ScreenshotResult
  try {
    shot = await takeScreenshot(shotOpts)
  } catch (err) {
    return { success: false, message: `OCR capture failed: ${err instanceof Error ? err.message : String(err)}` }
  }

  try {
    const worker = await getOcrWorker()
    const { data } = await worker.recognize(shot.filePath)
    const text = (data.text ?? '').trim()
    const lines = text.split(/\r?\n/).filter(Boolean)
    const confidence = typeof data.confidence === 'number' ? Math.round(data.confidence) / 100 : 0
    return {
      success: true,
      text,
      confidence,
      lines,
      capturedRegion: {
        x: shotOpts.x ?? 0,
        y: shotOpts.y ?? 0,
        width: shotOpts.width ?? 0,
        height: shotOpts.height ?? 0,
      },
    }
  } catch (err) {
    return {
      success: false,
      message: `OCR failed: ${err instanceof Error ? err.message : String(err)}`,
    }
  }
}

/** Called by main.ts on app quit so we don't leak tesseract workers. */
export async function shutdownOcrWorker(): Promise<void> {
  if (!cachedWorker) return
  try { await cachedWorker.terminate() } catch { /* ignore */ }
  cachedWorker = null
  workerInitPromise = null
}
