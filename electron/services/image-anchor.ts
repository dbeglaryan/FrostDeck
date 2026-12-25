// ---------------------------------------------------------------------------
// FrostDeck  -  Image Anchor (template matching for click-on-image replay)
// ---------------------------------------------------------------------------
// Given a captured PNG template + an optional threshold, find the best match
// on the current screen and return the match point (top-left of template).
// Uses `sharp` for raster access and `desktopCapturer` for the screen grab.
// Strategy: downsample to 25% for coarse scan, then refine at full-res around
// the best candidate. Pure-JS normalized correlation — not the fastest
// available, but dependency-free and survives without extra native builds.
// ---------------------------------------------------------------------------

import { desktopCapturer, screen } from 'electron'
import sharp from 'sharp'

export interface TemplateMatch {
  /** Match point in absolute screen coords (top-left of template). */
  x: number
  y: number
  /** Confidence 0..1 (higher = better) */
  score: number
}

export interface ImageMatch extends TemplateMatch {
  /** Size of the template in pixels. */
  width: number
  height: number
}

/**
 * Capture the primary display as raw grayscale pixels plus dimensions.
 */
async function captureScreenGray(): Promise<{ data: Buffer; width: number; height: number }> {
  const { workAreaSize, bounds } = screen.getPrimaryDisplay()
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: bounds.width, height: bounds.height },
  })
  const primary = sources[0]
  if (!primary) throw new Error('No screen source available')

  const pngBuf = primary.thumbnail.toPNG()
  const { data, info } = await sharp(pngBuf)
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true })

  // desktopCapturer may return a slightly different size than requested —
  // take the actual returned dims.
  void workAreaSize
  return { data, width: info.width, height: info.height }
}

async function decodeTemplateGray(base64Png: string): Promise<{ data: Buffer; width: number; height: number }> {
  const raw = base64Png.startsWith('data:') ? base64Png.split(',')[1] ?? '' : base64Png
  const buf = Buffer.from(raw, 'base64')
  const { data, info } = await sharp(buf)
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

/**
 * Normalized cross-correlation at a single position. Higher is better; values
 * near 1.0 indicate a strong match. Pure-JS integer math for speed.
 */
function ncc(
  src: Buffer, sw: number,
  tpl: Buffer, tw: number, th: number,
  ox: number, oy: number,
): number {
  let srcSum = 0, srcSqSum = 0
  let tplSum = 0, tplSqSum = 0
  let dot = 0
  const count = tw * th

  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const sIdx = (oy + y) * sw + (ox + x)
      const tIdx = y * tw + x
      const sv = src[sIdx]
      const tv = tpl[tIdx]
      srcSum += sv; srcSqSum += sv * sv
      tplSum += tv; tplSqSum += tv * tv
      dot += sv * tv
    }
  }
  const srcMean = srcSum / count
  const tplMean = tplSum / count
  const numerator = dot - count * srcMean * tplMean
  const srcVar = srcSqSum - count * srcMean * srcMean
  const tplVar = tplSqSum - count * tplMean * tplMean
  const denom = Math.sqrt(srcVar * tplVar)
  if (denom <= 0) return 0
  return numerator / denom
}

/**
 * Search `src` for the best match of `tpl` using stepped normalized correlation.
 * `step` controls the stride (larger = faster but might miss sub-pixel peaks).
 */
function bestMatch(
  src: Buffer, sw: number, sh: number,
  tpl: Buffer, tw: number, th: number,
  step: number,
): TemplateMatch | null {
  if (sw < tw || sh < th) return null
  let best: TemplateMatch | null = null
  for (let y = 0; y + th <= sh; y += step) {
    for (let x = 0; x + tw <= sw; x += step) {
      const score = ncc(src, sw, tpl, tw, th, x, y)
      if (!best || score > best.score) {
        best = { x, y, score }
      }
    }
  }
  return best
}

/**
 * Find the best location of a template image on the current screen.
 * Returns null if confidence < threshold.
 */
export async function findImageAnchor(
  templateBase64: string,
  threshold: number,
): Promise<ImageMatch | null> {
  const [screen, tpl] = await Promise.all([
    captureScreenGray(),
    decodeTemplateGray(templateBase64),
  ])

  if (tpl.width > screen.width || tpl.height > screen.height) return null

  // Coarse scan at stride=4
  const coarse = bestMatch(
    screen.data, screen.width, screen.height,
    tpl.data, tpl.width, tpl.height,
    4,
  )
  if (!coarse) return null

  // Refine ±4px around coarse
  let refined: TemplateMatch | null = null
  const rx0 = Math.max(0, coarse.x - 4)
  const ry0 = Math.max(0, coarse.y - 4)
  const rx1 = Math.min(screen.width - tpl.width, coarse.x + 4)
  const ry1 = Math.min(screen.height - tpl.height, coarse.y + 4)
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      const s = ncc(screen.data, screen.width, tpl.data, tpl.width, tpl.height, x, y)
      if (!refined || s > refined.score) refined = { x, y, score: s }
    }
  }

  const best = refined ?? coarse
  if (best.score < threshold) return null
  return { ...best, width: tpl.width, height: tpl.height }
}

/**
 * Capture a region of the screen and return as a base64 PNG.
 * Used by the timeline editor when the user says "Anchor this click to image".
 */
export async function captureScreenRegion(
  x: number,
  y: number,
  w: number,
  h: number,
): Promise<{ base64: string; width: number; height: number }> {
  const { bounds } = screen.getPrimaryDisplay()
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: bounds.width, height: bounds.height },
  })
  const primary = sources[0]
  if (!primary) throw new Error('No screen source available')

  const pngBuf = primary.thumbnail.toPNG()
  // Clamp region to capture bounds
  const cx = Math.max(0, Math.min(bounds.width - 1, x))
  const cy = Math.max(0, Math.min(bounds.height - 1, y))
  const cw = Math.min(w, bounds.width - cx)
  const ch = Math.min(h, bounds.height - cy)

  const out = await sharp(pngBuf)
    .extract({ left: cx, top: cy, width: cw, height: ch })
    .png()
    .toBuffer()

  return {
    base64: out.toString('base64'),
    width: cw,
    height: ch,
  }
}
