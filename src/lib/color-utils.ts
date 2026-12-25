// ---------------------------------------------------------------------------
// FrostDeck  -  Color utilities
// ---------------------------------------------------------------------------
// Pure conversions used by the theme system. Kept free of any store /
// DOM dependencies so they can be tested in Node / imported anywhere.
// ---------------------------------------------------------------------------

/**
 * Convert an HSL string like "220 14% 96%" to a hex color.
 * Returns a fallback (#0d0f14) on malformed input.
 */
export function hslToHex(hsl: string): string {
  const parts = hsl.replace(/%/g, '').split(/\s+/).map(Number)
  if (parts.length < 3 || parts.some(Number.isNaN)) return '#0d0f14'
  const [h, s, l] = parts
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const color = l / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/**
 * Convert a hex color like `#3b82f6` to the `H S% L%` format that CSS
 * variables in this app expect (since colors are stored as space-separated
 * HSL components for use with `hsl(var(--color-accent))`).
 * Returns null for invalid input.
 */
export function hexToHslComponents(hex: string): string | null {
  const match = /^#?([a-f0-9]{6}|[a-f0-9]{3})$/i.exec(hex.trim())
  if (!match) return null
  const raw = match[1]
  const full = raw.length === 3
    ? raw.split('').map((c) => c + c).join('')
    : raw
  const r = parseInt(full.slice(0, 2), 16) / 255
  const g = parseInt(full.slice(2, 4), 16) / 255
  const b = parseInt(full.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)); break
      case g: h = ((b - r) / d + 2); break
      case b: h = ((r - g) / d + 4); break
    }
    h *= 60
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`
}
