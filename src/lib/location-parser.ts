// ---------------------------------------------------------------------------
// FrostDeck  -  Location parsing & geocoding
// ---------------------------------------------------------------------------
//
// Accepts any of the following and resolves to `{ lat, lon }`:
//   • Plain coordinates          "34.15, -118.21"  /  "34.15,-118.21"
//   • Google Maps URL            https://www.google.com/maps/.../@37.77,-122.41,15z
//   • Google Maps short URL      https://maps.app.goo.gl/...  (unresolvable sync)
//   • Apple Maps URL             https://maps.apple.com/?ll=37.77,-122.41
//                                https://maps.apple.com/?sll=...  /  ?coordinate=...
//   • OpenStreetMap URL          https://www.openstreetmap.org/?mlat=37.77&mlon=-122.41
//   • geo: URI                   geo:37.77,-122.41
//   • Plain place name (async)   "San Francisco"  /  "Paris, France"
//
// The sync parser handles URLs + coordinates with zero network calls.
// For plain place names, use `geocodeLocation()` which hits open-meteo's
// free geocoding endpoint (no auth, no rate-limit headaches at hobby scale).
// ---------------------------------------------------------------------------

export interface ParsedLocation {
  lat: number
  lon: number
  /** Optional human-readable label (filled by the async geocoder). */
  label?: string
  /** Country code if the geocoder returned one. */
  country?: string
  /** Source that produced these coordinates — "coords", "google-maps",
   *  "apple-maps", "osm", "geo-uri", or "geocode". */
  source: 'coords' | 'google-maps' | 'apple-maps' | 'osm' | 'geo-uri' | 'geocode'
}

/**
 * Parse coordinates / URLs synchronously. Returns null if the input needs a
 * remote geocode (plain place name) or doesn't parse at all.
 */
export function parseLocationSync(raw: string): ParsedLocation | null {
  const input = raw.trim()
  if (!input) return null

  // ── Plain coordinate pair ──────────────────────────────────────────────
  // "34.154688528226345, -118.21174230749506"
  // "34.154,-118.211"  (no space)
  // Accepts integer-only for completeness.
  const coordPair = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(input)
  if (coordPair) {
    const lat = Number(coordPair[1])
    const lon = Number(coordPair[2])
    if (inRange(lat, -90, 90) && inRange(lon, -180, 180)) {
      return { lat, lon, source: 'coords' }
    }
  }

  // ── geo: URI (RFC 5870) ────────────────────────────────────────────────
  // "geo:37.77,-122.41"
  const geoUri = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(input)
  if (geoUri) {
    const lat = Number(geoUri[1])
    const lon = Number(geoUri[2])
    if (inRange(lat, -90, 90) && inRange(lon, -180, 180)) {
      return { lat, lon, source: 'geo-uri' }
    }
  }

  // ── URL-based parsing ──────────────────────────────────────────────────
  // Only attempt if it starts with http(s):// or looks like a recognized host.
  let url: URL | null = null
  try { url = new URL(input) } catch { url = null }
  if (!url) return null

  const host = url.hostname.toLowerCase()

  // Google Maps  — "@lat,lon,zoom"  or  "?q=lat,lon"  or  "?ll=lat,lon"
  //                "/place/.../data=!3d<lat>!4d<lon>"
  // Host form: either the dedicated `maps.google.com` or `google.<tld>` with
  // a path starting in `/maps`. Also matches short links (`goo.gl/maps`).
  const isGoogleMaps =
    host.startsWith('maps.google.') ||
    ((host.startsWith('www.google.') || host === 'google.com' || /\.google\.[a-z.]+$/.test(host)) &&
      url.pathname.startsWith('/maps')) ||
    host === 'goo.gl' && url.pathname.startsWith('/maps')
  if (isGoogleMaps) {
    // Primary: "@lat,lon" in the path
    const atMatch = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(url.pathname + url.search)
    if (atMatch) return toResult(atMatch, 'google-maps')
    // Fallback: q=lat,lon or ll=lat,lon
    for (const key of ['q', 'll', 'center']) {
      const v = url.searchParams.get(key)
      if (v) {
        const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(v)
        if (m) return toResult(m, 'google-maps')
      }
    }
    // !3d<lat>!4d<lon> data-blob pattern
    const dataMatch = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i.exec(url.pathname + url.search)
    if (dataMatch) return toResult(dataMatch, 'google-maps')
    return null
  }

  // Apple Maps  — "?ll=lat,lon"  "?sll=lat,lon"  "?coordinate=lat,lon"
  if (host.includes('maps.apple.com') || host === 'maps.apple.com') {
    for (const key of ['ll', 'sll', 'coordinate', 'near']) {
      const v = url.searchParams.get(key)
      if (v) {
        const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(v)
        if (m) return toResult(m, 'apple-maps')
      }
    }
    return null
  }

  // OpenStreetMap  — "?mlat=..&mlon=.."  or  "#map=<zoom>/<lat>/<lon>"
  if (host.includes('openstreetmap') || host.includes('osm.org')) {
    const mlat = url.searchParams.get('mlat')
    const mlon = url.searchParams.get('mlon')
    if (mlat && mlon) {
      const lat = Number(mlat)
      const lon = Number(mlon)
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return { lat, lon, source: 'osm' }
      }
    }
    // Hash form: #map=14/37.7749/-122.4194
    if (url.hash) {
      const h = /map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/i.exec(url.hash)
      if (h) return toResult(h, 'osm')
    }
    return null
  }

  return null
}

function toResult(
  m: RegExpExecArray,
  source: ParsedLocation['source'],
): ParsedLocation | null {
  const lat = Number(m[1])
  const lon = Number(m[2])
  if (!inRange(lat, -90, 90) || !inRange(lon, -180, 180)) return null
  return { lat, lon, source }
}

function inRange(v: number, min: number, max: number): boolean {
  return Number.isFinite(v) && v >= min && v <= max
}

// ---------------------------------------------------------------------------
// Async geocoder — open-meteo (no auth required)
// ---------------------------------------------------------------------------

/**
 * Resolve a plain place name ("San Francisco", "Paris, France") to
 * coordinates via open-meteo's free geocoding API. Returns the best match
 * (first result) or null.
 *
 * Runs in both renderer and main contexts — uses only the global `fetch`.
 */
export async function geocodeLocation(
  name: string,
  options: { language?: string; timeoutMs?: number } = {},
): Promise<ParsedLocation | null> {
  const trimmed = name.trim()
  if (!trimmed) return null
  const { language = 'en', timeoutMs = 6_000 } = options

  const url =
    `https://geocoding-api.open-meteo.com/v1/search` +
    `?name=${encodeURIComponent(trimmed)}` +
    `&count=1&language=${encodeURIComponent(language)}&format=json`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    type Body = {
      results?: Array<{
        latitude: number
        longitude: number
        name: string
        country?: string
        country_code?: string
        admin1?: string
      }>
    }
    const body = (await res.json()) as Body
    const first = body.results?.[0]
    if (!first) return null
    const label =
      first.admin1
        ? `${first.name}, ${first.admin1}${first.country ? `, ${first.country}` : ''}`
        : `${first.name}${first.country ? `, ${first.country}` : ''}`
    return {
      lat: first.latitude,
      lon: first.longitude,
      label,
      country: first.country_code,
      source: 'geocode',
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Resolve any location input — tries sync parsing first, falls back to
 * remote geocoding only when needed.
 */
export async function resolveLocation(raw: string): Promise<ParsedLocation | null> {
  const sync = parseLocationSync(raw)
  if (sync) return sync
  return geocodeLocation(raw)
}
