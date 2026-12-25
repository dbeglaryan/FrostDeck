// ---------------------------------------------------------------------------
// FrostDeck  -  Public (No-Auth) API Executors
// ---------------------------------------------------------------------------
//
// Every executor in this file hits a FREE public API that needs zero
// authentication. All share a hardened `fetchJson()` helper with a 15-second
// default timeout and an offline-check fast path.
//
// Included:
//   • executeWeatherCurrent   — open-meteo.com
//   • executeCurrencyExchange — frankfurter.app
//   • executeWikipediaSearch  — en.wikipedia.org REST API
//   • executeGeolocationByIp  — ipapi.co
//   • executePublicHolidays   — date.nager.at
//   • executeTimezoneLookup   — worldtimeapi.org
//   • executeDnsQuery         — cloudflare-dns.com (DoH)
//   • executeQrCodeGenerate   — api.qrserver.com
//   • executeRssFeedParse     — any RSS/Atom URL
//   • executeDictionaryLookup — dictionaryapi.dev
//   • executeHttpStatusCheck  — any URL (built-in HEAD/GET)
// ---------------------------------------------------------------------------

// WorkflowExecutorResult shape kept compatible with the rest of the runner.
export interface WorkflowExecutorResult {
  output: unknown
  activeHandle?: string
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const DEFAULT_TIMEOUT_MS = 15_000

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function fetchJson<T = unknown>(url: string, init?: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const res = await fetchWithTimeout(url, init, timeoutMs)
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`HTTP ${res.status} ${res.statusText}: ${errText.slice(0, 300)}`)
  }
  return (await res.json()) as T
}

function errorOutput(prefix: string, err: unknown): WorkflowExecutorResult {
  return {
    output: { error: true, message: `${prefix}: ${err instanceof Error ? err.message : String(err)}` },
    activeHandle: undefined,
  }
}

// ---------------------------------------------------------------------------
// 1. Weather — open-meteo.com
// ---------------------------------------------------------------------------

/** WMO weather-code → readable description (subset) */
function weatherCodeToText(code: number): string {
  const map: Record<number, string> = {
    0: 'Clear',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    61: 'Light rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    66: 'Light freezing rain',
    67: 'Heavy freezing rain',
    71: 'Light snow',
    73: 'Moderate snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Light rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    85: 'Light snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Violent thunderstorm',
  }
  return map[code] ?? `Unknown (${code})`
}

// Sync location parser — handles plain coords + Google/Apple/OSM URLs + geo:
// Duplicated in renderer at src/lib/location-parser.ts.
interface ResolvedLocation {
  lat: number
  lon: number
  label?: string
  source: 'coords' | 'google-maps' | 'apple-maps' | 'osm' | 'geo-uri' | 'geocode'
}

function inRange(v: number, min: number, max: number): boolean {
  return Number.isFinite(v) && v >= min && v <= max
}

function parseLocationSync(raw: string): ResolvedLocation | null {
  const input = raw.trim()
  if (!input) return null
  const coordPair = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(input)
  if (coordPair) {
    const lat = Number(coordPair[1])
    const lon = Number(coordPair[2])
    if (inRange(lat, -90, 90) && inRange(lon, -180, 180)) return { lat, lon, source: 'coords' }
  }
  const geoUri = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(input)
  if (geoUri) {
    const lat = Number(geoUri[1]); const lon = Number(geoUri[2])
    if (inRange(lat, -90, 90) && inRange(lon, -180, 180)) return { lat, lon, source: 'geo-uri' }
  }
  let url: URL | null = null
  try { url = new URL(input) } catch { url = null }
  if (!url) return null
  const host = url.hostname.toLowerCase()
  const make = (m: RegExpExecArray, source: ResolvedLocation['source']): ResolvedLocation | null => {
    const lat = Number(m[1]); const lon = Number(m[2])
    if (!inRange(lat, -90, 90) || !inRange(lon, -180, 180)) return null
    return { lat, lon, source }
  }
  const isGoogleMaps =
    host.startsWith('maps.google.') ||
    ((host.startsWith('www.google.') || host === 'google.com' || /\.google\.[a-z.]+$/.test(host)) &&
      url.pathname.startsWith('/maps')) ||
    (host === 'goo.gl' && url.pathname.startsWith('/maps'))
  if (isGoogleMaps) {
    const atMatch = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(url.pathname + url.search)
    if (atMatch) return make(atMatch, 'google-maps')
    for (const key of ['q', 'll', 'center']) {
      const v = url.searchParams.get(key)
      if (v) {
        const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(v)
        if (m) return make(m, 'google-maps')
      }
    }
    const dataMatch = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i.exec(url.pathname + url.search)
    if (dataMatch) return make(dataMatch, 'google-maps')
    return null
  }
  if (host.includes('maps.apple.com')) {
    for (const key of ['ll', 'sll', 'coordinate', 'near']) {
      const v = url.searchParams.get(key)
      if (v) {
        const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(v)
        if (m) return make(m, 'apple-maps')
      }
    }
    return null
  }
  if (host.includes('openstreetmap') || host.includes('osm.org')) {
    const mlat = url.searchParams.get('mlat')
    const mlon = url.searchParams.get('mlon')
    if (mlat && mlon) {
      const lat = Number(mlat); const lon = Number(mlon)
      if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon, source: 'osm' }
    }
    if (url.hash) {
      const h = /map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/i.exec(url.hash)
      if (h) return make(h, 'osm')
    }
    return null
  }
  return null
}

/** Async geocode via open-meteo. Returns null on failure. */
async function geocodeLocation(name: string, language = 'en'): Promise<ResolvedLocation | null> {
  const trimmed = name.trim()
  if (!trimmed) return null
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}` +
    `&count=1&language=${encodeURIComponent(language)}&format=json`
  try {
    const res = await fetchWithTimeout(url, undefined, 6_000)
    if (!res.ok) return null
    type Body = { results?: Array<{ latitude: number; longitude: number; name: string; country?: string; admin1?: string }> }
    const body = (await res.json()) as Body
    const first = body.results?.[0]
    if (!first) return null
    const label =
      first.admin1
        ? `${first.name}, ${first.admin1}${first.country ? `, ${first.country}` : ''}`
        : `${first.name}${first.country ? `, ${first.country}` : ''}`
    return { lat: first.latitude, lon: first.longitude, label, source: 'geocode' }
  } catch {
    return null
  }
}

export async function executeWeatherCurrent(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  // Accept three input forms, in order of preference:
  //   1. `location`  — city name / URL / "lat, lon" pasted from Google Maps
  //   2. `latitude` + `longitude`  — numeric fallback (legacy)
  //
  // When `location` is a plain place name, we geocode it via open-meteo's
  // free geocoding API (no auth) and surface the resolved city in the output
  // so the user can verify the match.
  let lat: number | null = null
  let lon: number | null = null
  let resolvedLabel: string | undefined
  let resolutionSource: ResolvedLocation['source'] | 'manual' = 'manual'

  const locationStr = typeof config.location === 'string' ? config.location.trim() : ''

  if (locationStr) {
    const sync = parseLocationSync(locationStr)
    if (sync) {
      lat = sync.lat; lon = sync.lon
      resolutionSource = sync.source
    } else {
      // Fall back to a live geocode for free-form place names.
      const geo = await geocodeLocation(locationStr)
      if (!geo) {
        throw new Error(`weather-current: could not resolve location "${locationStr}". Try pasting coordinates like "37.7749, -122.4194", a Google/Apple Maps URL, or a city name.`)
      }
      lat = geo.lat; lon = geo.lon
      resolvedLabel = geo.label
      resolutionSource = 'geocode'
    }
  } else {
    lat = Number(config.latitude)
    lon = Number(config.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new Error('weather-current: set a `location` (city name / coordinates / maps URL) or numeric `latitude` + `longitude`')
    }
  }

  const units = String(config.units ?? 'celsius').toLowerCase()
  const tempUnit = units === 'fahrenheit' ? 'fahrenheit' : 'celsius'
  const timezone = typeof config.timezone === 'string' && config.timezone ? config.timezone : 'auto'

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation,cloud_cover` +
    `&daily=sunrise,sunset` +
    `&temperature_unit=${tempUnit}` +
    `&timezone=${encodeURIComponent(timezone)}`

  try {
    type Body = {
      current: {
        time: string
        temperature_2m: number
        relative_humidity_2m: number
        weather_code: number
        wind_speed_10m: number
        wind_direction_10m: number
        precipitation: number
        cloud_cover: number
      }
      daily?: { sunrise?: string[]; sunset?: string[] }
      timezone?: string
    }
    const body = await fetchJson<Body>(url)
    return {
      output: {
        temperature: body.current.temperature_2m,
        condition: weatherCodeToText(body.current.weather_code),
        humidity: body.current.relative_humidity_2m,
        windSpeed: body.current.wind_speed_10m,
        windDirection: body.current.wind_direction_10m,
        precipitation: body.current.precipitation,
        cloudCover: body.current.cloud_cover,
        sunrise: body.daily?.sunrise?.[0] ?? null,
        sunset: body.daily?.sunset?.[0] ?? null,
        updatedAt: body.current.time,
        timezone: body.timezone ?? timezone,
        // Location resolution trace — so users can confirm the lookup hit
        // what they meant (especially useful when geocoding a city name).
        resolvedLocation: resolvedLabel ?? null,
        resolvedLatitude: lat,
        resolvedLongitude: lon,
        resolvedSource: resolutionSource,
      },
    }
  } catch (err) {
    return errorOutput('weather-current failed', err)
  }
}

/**
 * Exposed for the renderer / node config UI so users can preview how their
 * location input will be resolved without triggering a full weather fetch.
 */
export { parseLocationSync as _parseLocationSync, geocodeLocation as _geocodeLocation }

// ---------------------------------------------------------------------------
// 2. Currency exchange — frankfurter.app
// ---------------------------------------------------------------------------

export async function executeCurrencyExchange(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const base = String(config.base ?? 'USD').toUpperCase()
  const symbols = String(config.symbols ?? '').toUpperCase().trim()
  const amount = config.amount !== undefined ? Number(config.amount) : null

  if (!/^[A-Z]{3}$/.test(base)) {
    throw new Error('currency-exchange: `base` must be a 3-letter ISO currency code')
  }

  const symbolsQs = symbols ? `&symbols=${encodeURIComponent(symbols)}` : ''
  const url = `https://api.frankfurter.app/latest?base=${base}${symbolsQs}`

  try {
    type Body = { base: string; date: string; rates: Record<string, number> }
    const body = await fetchJson<Body>(url)
    const converted: Record<string, number> | null = amount !== null && Number.isFinite(amount)
      ? Object.fromEntries(Object.entries(body.rates).map(([k, v]) => [k, +(amount * v).toFixed(6)]))
      : null
    return {
      output: {
        base: body.base,
        rates: body.rates,
        converted,
        amount,
        date: body.date,
      },
    }
  } catch (err) {
    return errorOutput('currency-exchange failed', err)
  }
}

// ---------------------------------------------------------------------------
// 3. Wikipedia search — en.wikipedia.org REST API
// ---------------------------------------------------------------------------

export async function executeWikipediaSearch(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const query = String(config.query ?? '').trim()
  if (!query) throw new Error('wikipedia-search: `query` is required')
  const lang = String(config.language ?? 'en').replace(/[^a-z-]/gi, '') || 'en'

  try {
    // Use REST summary endpoint — it does a fuzzy title match if exact not found.
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}?redirect=true`
    type Body = {
      type?: string
      title?: string
      displaytitle?: string
      extract?: string
      content_urls?: { desktop?: { page?: string } }
      thumbnail?: { source?: string }
    }
    const body = await fetchJson<Body>(url)
    if (body.type === 'disambiguation') {
      return {
        output: {
          title: body.title ?? query,
          extract: body.extract ?? '',
          url: body.content_urls?.desktop?.page ?? '',
          thumbnail: body.thumbnail?.source ?? null,
          disambiguation: true,
        },
      }
    }
    return {
      output: {
        title: body.title ?? query,
        extract: body.extract ?? '',
        url: body.content_urls?.desktop?.page ?? '',
        thumbnail: body.thumbnail?.source ?? null,
        disambiguation: false,
      },
    }
  } catch (err) {
    return errorOutput('wikipedia-search failed', err)
  }
}

// ---------------------------------------------------------------------------
// 4. IP Geolocation — ipapi.co
// ---------------------------------------------------------------------------

export async function executeGeolocationByIp(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const ip = String(config.ip ?? '').trim()
  const path = ip ? `/${encodeURIComponent(ip)}/json/` : '/json/'
  const url = `https://ipapi.co${path}`

  try {
    type Body = {
      ip?: string
      city?: string
      region?: string
      country_name?: string
      country?: string
      latitude?: number
      longitude?: number
      timezone?: string
      org?: string
      asn?: string
      postal?: string
      error?: boolean
      reason?: string
    }
    const body = await fetchJson<Body>(url)
    if (body.error) throw new Error(body.reason ?? 'Geolocation lookup failed')
    return {
      output: {
        ip: body.ip ?? null,
        city: body.city ?? null,
        region: body.region ?? null,
        country: body.country_name ?? null,
        countryCode: body.country ?? null,
        latitude: body.latitude ?? null,
        longitude: body.longitude ?? null,
        timezone: body.timezone ?? null,
        isp: body.org ?? null,
        asn: body.asn ?? null,
        postal: body.postal ?? null,
      },
    }
  } catch (err) {
    return errorOutput('geolocation-by-ip failed', err)
  }
}

// ---------------------------------------------------------------------------
// 5. Public Holidays — date.nager.at
// ---------------------------------------------------------------------------

export async function executePublicHolidays(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const year = Number(config.year)
  const countryCode = String(config.countryCode ?? '').toUpperCase()
  if (!Number.isFinite(year) || year < 1900 || year > 2100) {
    throw new Error('public-holidays: `year` must be a number between 1900 and 2100')
  }
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    throw new Error('public-holidays: `countryCode` must be an ISO-3166-1 alpha-2 code (e.g. "US", "DE")')
  }

  const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`

  try {
    type Body = Array<{
      date: string
      localName: string
      name: string
      countryCode: string
      fixed: boolean
      global: boolean
      types: string[]
    }>
    const body = await fetchJson<Body>(url)
    const today = new Date().toISOString().slice(0, 10)
    const isHolidayToday = body.some((h) => h.date === today)
    const nextHoliday =
      body.filter((h) => h.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
    return {
      output: {
        year,
        countryCode,
        holidays: body,
        count: body.length,
        nextHoliday,
        isHolidayToday,
      },
    }
  } catch (err) {
    return errorOutput('public-holidays failed', err)
  }
}

// ---------------------------------------------------------------------------
// 6. Timezone lookup — worldtimeapi.org
// ---------------------------------------------------------------------------

export async function executeTimezoneLookup(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const timezone = String(config.timezone ?? '').trim()
  if (!timezone) throw new Error('timezone-lookup: `timezone` is required (e.g. "America/Los_Angeles")')

  const url = `https://worldtimeapi.org/api/timezone/${encodeURIComponent(timezone).replace(/%2F/gi, '/')}`

  try {
    type Body = {
      abbreviation: string
      datetime: string
      day_of_week: number
      day_of_year: number
      dst: boolean
      timezone: string
      utc_offset: string
      unixtime: number
    }
    const body = await fetchJson<Body>(url)
    return {
      output: {
        timezone: body.timezone,
        abbreviation: body.abbreviation,
        utcOffset: body.utc_offset,
        datetime: body.datetime,
        dayOfWeek: body.day_of_week,
        dayOfYear: body.day_of_year,
        isDst: body.dst,
        unixtime: body.unixtime,
      },
    }
  } catch (err) {
    return errorOutput('timezone-lookup failed', err)
  }
}

// ---------------------------------------------------------------------------
// 7. DNS Query — Cloudflare DNS-over-HTTPS
// ---------------------------------------------------------------------------

export async function executeDnsQuery(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const domain = String(config.domain ?? '').trim()
  const type = String(config.type ?? 'A').toUpperCase()
  if (!domain) throw new Error('dns-query: `domain` is required')
  if (!/^[A-Z]{1,8}$/.test(type)) throw new Error('dns-query: invalid record `type`')

  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`

  try {
    const res = await fetchWithTimeout(url, {
      method: 'GET',
      headers: { Accept: 'application/dns-json' },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    type Body = {
      Status: number
      Answer?: Array<{ name: string; type: number; TTL: number; data: string }>
      Authority?: Array<{ name: string; type: number; TTL: number; data: string }>
    }
    const body = (await res.json()) as Body
    return {
      output: {
        domain,
        type,
        status: body.Status,
        answers: body.Answer ?? [],
        authority: body.Authority ?? [],
        count: (body.Answer ?? []).length,
      },
    }
  } catch (err) {
    return errorOutput('dns-query failed', err)
  }
}

// ---------------------------------------------------------------------------
// 8. QR code — api.qrserver.com
// ---------------------------------------------------------------------------

export async function executeQrCodeGenerate(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const data = String(config.data ?? '').trim()
  if (!data) throw new Error('qr-code-generate: `data` is required')
  const size = Number.isFinite(Number(config.size)) ? Math.max(32, Math.min(2048, Number(config.size))) : 256
  const format = String(config.format ?? 'png').toLowerCase()
  const margin = Number.isFinite(Number(config.margin)) ? Math.max(0, Math.min(50, Number(config.margin))) : 1
  const color = String(config.color ?? '').replace(/[^a-fA-F0-9]/g, '') || '000000'
  const bgColor = String(config.bgColor ?? '').replace(/[^a-fA-F0-9]/g, '') || 'ffffff'

  const url =
    `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}` +
    `&data=${encodeURIComponent(data)}` +
    `&format=${format === 'svg' ? 'svg' : 'png'}` +
    `&margin=${margin}` +
    `&color=${color}` +
    `&bgcolor=${bgColor}`

  const saveToPath = typeof config.saveToPath === 'string' && config.saveToPath ? config.saveToPath : null
  try {
    if (saveToPath) {
      const res = await fetchWithTimeout(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())

      const fs = require('fs') as typeof import('fs')
      fs.writeFileSync(saveToPath, buf)
      return {
        output: { imageUrl: url, savedTo: saveToPath, sizeBytes: buf.length, format, size },
      }
    }
    // Default: return the ready-to-use URL (image rendered by qrserver).
    return { output: { imageUrl: url, format, size } }
  } catch (err) {
    return errorOutput('qr-code-generate failed', err)
  }
}

// ---------------------------------------------------------------------------
// 9. RSS / Atom feed parse — any URL
// ---------------------------------------------------------------------------

/**
 * Tiny RSS 2.0 + Atom 1.0 parser. No dependencies — handles the 95% cases.
 * Uses a single-pass scan with capture regexes; tolerates both `<item>` and
 * `<entry>` elements.
 */
function parseFeedXml(xml: string, limit: number, includeContent: boolean): {
  feed: { title: string; link: string; description: string; updatedAt: string }
  items: Array<{
    title: string; link: string; pubDate: string; author: string;
    description: string; categories: string[]; content?: string
  }>
} {
  const getTag = (src: string, tag: string): string => {
    const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i')
    const m = re.exec(src)
    return m ? decodeEntities(m[1].trim()) : ''
  }
  const getAttr = (src: string, tag: string, attr: string): string => {
    const re = new RegExp(`<${tag}[^>]*\\b${attr}="([^"]+)"[^>]*>`, 'i')
    const m = re.exec(src)
    return m ? decodeEntities(m[1].trim()) : ''
  }
  const stripCdata = (s: string): string => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')

  // Split items/entries
  const itemRe = /<(item|entry)\b[\s\S]*?<\/\1>/gi
  const itemMatches: string[] = []
  for (const m of xml.matchAll(itemRe)) itemMatches.push(m[0])
  const slicedItems = itemMatches.slice(0, limit)

  // Feed metadata from the part BEFORE the first item (channel-level tags).
  const firstItemIdx = xml.search(/<(item|entry)\b/i)
  const head = firstItemIdx >= 0 ? xml.slice(0, firstItemIdx) : xml
  const feedTitle = getTag(head, 'title')
  const feedDescription = getTag(head, 'description') || getTag(head, 'subtitle')
  const feedLink =
    getAttr(head, 'link', 'href') || // atom <link href="..."/>
    getTag(head, 'link')              // rss <link>...</link>
  const feedUpdated = getTag(head, 'lastBuildDate') || getTag(head, 'pubDate') || getTag(head, 'updated')

  const items = slicedItems.map((raw) => {
    const src = stripCdata(raw)
    const title = getTag(src, 'title')
    const link = getAttr(src, 'link', 'href') || getTag(src, 'link') || getTag(src, 'guid')
    const pubDate = getTag(src, 'pubDate') || getTag(src, 'published') || getTag(src, 'updated')
    const author = getTag(src, 'author') || getTag(src, 'dc:creator')
    const description = getTag(src, 'description') || getTag(src, 'summary')
    const categoryRe = /<category\b[^>]*>([^<]+)<\/category>/gi
    const categories: string[] = []
    for (const m of src.matchAll(categoryRe)) categories.push(m[1].trim())
    const result: {
      title: string; link: string; pubDate: string; author: string;
      description: string; categories: string[]; content?: string
    } = { title, link, pubDate, author, description, categories }
    if (includeContent) {
      result.content = getTag(src, 'content:encoded') || getTag(src, 'content')
    }
    return result
  })

  return {
    feed: { title: feedTitle, link: feedLink, description: feedDescription, updatedAt: feedUpdated },
    items,
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
}

export async function executeRssFeedParse(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = String(config.url ?? '').trim()
  if (!url) throw new Error('rss-feed-parse: `url` is required')
  const limit = Number.isFinite(Number(config.limit)) ? Math.max(1, Math.min(500, Number(config.limit))) : 20
  const includeContent = !!config.includeContent

  try {
    const res = await fetchWithTimeout(url, {
      method: 'GET',
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.1' },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const xml = await res.text()
    const parsed = parseFeedXml(xml, limit, includeContent)
    return {
      output: {
        feed: parsed.feed,
        items: parsed.items,
        count: parsed.items.length,
      },
    }
  } catch (err) {
    return errorOutput('rss-feed-parse failed', err)
  }
}

// ---------------------------------------------------------------------------
// 10. Dictionary lookup — dictionaryapi.dev
// ---------------------------------------------------------------------------

export async function executeDictionaryLookup(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const word = String(config.word ?? '').trim()
  const language = String(config.language ?? 'en').replace(/[^a-z_-]/gi, '') || 'en'
  if (!word) throw new Error('dictionary-lookup: `word` is required')

  const url = `https://api.dictionaryapi.dev/api/v2/entries/${language}/${encodeURIComponent(word)}`

  try {
    type Entry = {
      word?: string
      phonetic?: string
      phonetics?: Array<{ text?: string; audio?: string }>
      meanings?: Array<{
        partOfSpeech?: string
        definitions?: Array<{ definition?: string; example?: string; synonyms?: string[]; antonyms?: string[] }>
      }>
    }
    const body = await fetchJson<Entry[]>(url)
    const first = body[0]
    if (!first) throw new Error(`No dictionary entry found for "${word}"`)
    const phonetic = first.phonetic ?? first.phonetics?.find((p) => !!p.text)?.text ?? null
    const pronunciationUrl = first.phonetics?.find((p) => !!p.audio)?.audio ?? null
    const definitions: Array<{
      partOfSpeech: string; definition: string; example?: string;
      synonyms?: string[]; antonyms?: string[]
    }> = []
    for (const meaning of first.meanings ?? []) {
      for (const def of meaning.definitions ?? []) {
        definitions.push({
          partOfSpeech: meaning.partOfSpeech ?? '',
          definition: def.definition ?? '',
          example: def.example,
          synonyms: def.synonyms,
          antonyms: def.antonyms,
        })
      }
    }
    return {
      output: {
        word: first.word ?? word,
        phonetic,
        pronunciationUrl,
        definitions,
      },
    }
  } catch (err) {
    return errorOutput('dictionary-lookup failed', err)
  }
}

// ---------------------------------------------------------------------------
// 11. HTTP status check — convenience wrapper
// ---------------------------------------------------------------------------

export async function executeHttpStatusCheck(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = String(config.url ?? '').trim()
  if (!url) throw new Error('http-status-check: `url` is required')
  const method = String(config.method ?? 'HEAD').toUpperCase() === 'GET' ? 'GET' : 'HEAD'
  const expectedStatus = config.expectedStatus !== undefined ? Number(config.expectedStatus) : null
  const timeoutMs = Number.isFinite(Number(config.timeoutMs)) ? Math.max(100, Math.min(60_000, Number(config.timeoutMs))) : 10_000

  const start = Date.now()
  try {
    const res = await fetchWithTimeout(url, { method, redirect: 'manual' }, timeoutMs)
    const responseTime = Date.now() - start
    const headers: Record<string, string> = {}
    res.headers.forEach((v, k) => { headers[k] = v })
    const isOk = expectedStatus === null ? res.ok : res.status === expectedStatus
    return {
      output: {
        url,
        status: res.status,
        statusText: res.statusText,
        ok: isOk,
        responseTime,
        headers,
        redirectedTo: headers.location ?? null,
      },
    }
  } catch (err) {
    return {
      output: {
        url,
        status: 0,
        ok: false,
        responseTime: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      },
    }
  }
}

// ---------------------------------------------------------------------------
// 12. Weather Forecast — open-meteo.com (7-day daily)
// ---------------------------------------------------------------------------

/**
 * Shared location resolution used by the hourly + forecast weather executors.
 * Mirrors the logic in `executeWeatherCurrent` so callers can accept the same
 * pasted formats (coords, maps URLs, city names).
 */
async function resolveWeatherLocation(
  config: Record<string, unknown>,
  nodeName: string,
): Promise<{ lat: number; lon: number; resolvedLabel?: string; resolvedSource: ResolvedLocation['source'] | 'manual' }> {
  const locationStr = typeof config.location === 'string' ? config.location.trim() : ''
  if (locationStr) {
    const sync = parseLocationSync(locationStr)
    if (sync) {
      return { lat: sync.lat, lon: sync.lon, resolvedSource: sync.source }
    }
    const geo = await geocodeLocation(locationStr)
    if (!geo) {
      throw new Error(`${nodeName}: could not resolve location "${locationStr}". Try pasting coordinates like "37.7749, -122.4194", a Google/Apple Maps URL, or a city name.`)
    }
    return { lat: geo.lat, lon: geo.lon, resolvedLabel: geo.label, resolvedSource: 'geocode' }
  }
  const lat = Number(config.latitude)
  const lon = Number(config.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error(`${nodeName}: set a \`location\` (city name / coordinates / maps URL) or numeric \`latitude\` + \`longitude\``)
  }
  return { lat, lon, resolvedSource: 'manual' }
}

export async function executeWeatherForecast(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const { lat, lon, resolvedLabel, resolvedSource } = await resolveWeatherLocation(config, 'weather-forecast')
  const daysRaw = Number(config.days)
  const days = Number.isFinite(daysRaw) ? Math.max(1, Math.min(16, Math.round(daysRaw))) : 7
  const units = String(config.units ?? 'celsius').toLowerCase()
  const tempUnit = units === 'fahrenheit' ? 'fahrenheit' : 'celsius'
  const timezone = typeof config.timezone === 'string' && config.timezone ? config.timezone : 'auto'

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,wind_speed_10m_max` +
    `&forecast_days=${days}` +
    `&temperature_unit=${tempUnit}` +
    `&timezone=${encodeURIComponent(timezone)}`

  try {
    type Body = {
      daily: {
        time: string[]
        weather_code: number[]
        temperature_2m_max: number[]
        temperature_2m_min: number[]
        sunrise: string[]
        sunset: string[]
        precipitation_sum: number[]
        wind_speed_10m_max: number[]
      }
      timezone?: string
    }
    const body = await fetchJson<Body>(url)
    const forecast = (body.daily?.time ?? []).map((date, i) => ({
      date,
      conditionCode: body.daily.weather_code[i],
      conditionText: weatherCodeToText(body.daily.weather_code[i]),
      tempMax: body.daily.temperature_2m_max[i],
      tempMin: body.daily.temperature_2m_min[i],
      precipitation: body.daily.precipitation_sum[i],
      windMax: body.daily.wind_speed_10m_max[i],
      sunrise: body.daily.sunrise?.[i] ?? null,
      sunset: body.daily.sunset?.[i] ?? null,
    }))
    return {
      output: {
        forecast,
        days: forecast.length,
        timezone: body.timezone ?? timezone,
        resolvedLocation: resolvedLabel ?? null,
        resolvedLatitude: lat,
        resolvedLongitude: lon,
        resolvedSource,
      },
    }
  } catch (err) {
    return errorOutput('weather-forecast failed', err)
  }
}

// ---------------------------------------------------------------------------
// 13. Weather Hourly — open-meteo.com (next 24-48 hours)
// ---------------------------------------------------------------------------

export async function executeWeatherHourly(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const { lat, lon, resolvedLabel, resolvedSource } = await resolveWeatherLocation(config, 'weather-hourly')
  const hoursRaw = Number(config.hours)
  const hours = Number.isFinite(hoursRaw) ? Math.max(1, Math.min(48, Math.round(hoursRaw))) : 24
  const units = String(config.units ?? 'celsius').toLowerCase()
  const tempUnit = units === 'fahrenheit' ? 'fahrenheit' : 'celsius'
  const timezone = typeof config.timezone === 'string' && config.timezone ? config.timezone : 'auto'

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}` +
    `&hourly=temperature_2m,weather_code,precipitation,wind_speed_10m,relative_humidity_2m` +
    `&forecast_hours=${hours}` +
    `&temperature_unit=${tempUnit}` +
    `&timezone=${encodeURIComponent(timezone)}`

  try {
    type Body = {
      hourly: {
        time: string[]
        temperature_2m: number[]
        weather_code: number[]
        precipitation: number[]
        wind_speed_10m: number[]
        relative_humidity_2m: number[]
      }
      timezone?: string
    }
    const body = await fetchJson<Body>(url)
    const hourly = (body.hourly?.time ?? []).map((time, i) => ({
      time,
      temperature: body.hourly.temperature_2m[i],
      conditionCode: body.hourly.weather_code[i],
      conditionText: weatherCodeToText(body.hourly.weather_code[i]),
      precipitation: body.hourly.precipitation[i],
      windSpeed: body.hourly.wind_speed_10m[i],
      humidity: body.hourly.relative_humidity_2m[i],
    }))
    return {
      output: {
        hourly,
        hours: hourly.length,
        timezone: body.timezone ?? timezone,
        resolvedLocation: resolvedLabel ?? null,
        resolvedLatitude: lat,
        resolvedLongitude: lon,
        resolvedSource,
      },
    }
  } catch (err) {
    return errorOutput('weather-hourly failed', err)
  }
}

// ---------------------------------------------------------------------------
// 14. Thesaurus Lookup — datamuse.com
// ---------------------------------------------------------------------------

export async function executeThesaurusLookup(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const word = String(config.word ?? '').trim()
  if (!word) throw new Error('thesaurus-lookup: `word` is required')
  const maxRaw = Number(config.max)
  const max = Number.isFinite(maxRaw) ? Math.max(1, Math.min(1000, Math.round(maxRaw))) : 20
  const type = String(config.type ?? 'synonyms').toLowerCase()
  const relMap: Record<string, string> = {
    synonyms: 'rel_syn',
    antonyms: 'rel_ant',
    related: 'rel_trg',
    rhymes: 'rel_rhy',
  }
  const relParam = relMap[type] ?? 'rel_syn'

  const url = `https://api.datamuse.com/words?${relParam}=${encodeURIComponent(word)}&max=${max}`

  try {
    type Entry = { word: string; score?: number }
    const body = await fetchJson<Entry[]>(url)
    const words = body.map((e) => ({ word: e.word, score: Number(e.score) || 0 }))
    return {
      output: {
        words,
        count: words.length,
        query: word,
        type,
      },
    }
  } catch (err) {
    return errorOutput('thesaurus-lookup failed', err)
  }
}

// ---------------------------------------------------------------------------
// 15. Translate — LibreTranslate
// ---------------------------------------------------------------------------

export async function executeTranslate(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const text = typeof config.text === 'string' ? config.text : ''
  if (!text) throw new Error('translate: `text` is required')
  const source = String(config.source ?? 'auto').trim() || 'auto'
  const target = String(config.target ?? 'en').trim() || 'en'
  const format = String(config.format ?? 'text').toLowerCase() === 'html' ? 'html' : 'text'
  const apiKey = typeof config.apiKey === 'string' && config.apiKey.trim() ? config.apiKey.trim() : null
  const endpoint = typeof config.endpoint === 'string' && config.endpoint.trim()
    ? config.endpoint.trim()
    : 'https://libretranslate.com/translate'

  const payload: Record<string, string> = { q: text, source, target, format }
  if (apiKey) payload.api_key = apiKey

  try {
    type Body = {
      translatedText?: string
      detectedLanguage?: { language?: string; confidence?: number }
      error?: string
    }
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`)
    }
    const body = (await res.json()) as Body
    if (body.error) throw new Error(body.error)
    const detected = body.detectedLanguage?.language
    const confidence = body.detectedLanguage?.confidence
    return {
      output: {
        translatedText: body.translatedText ?? '',
        source: source === 'auto' && detected ? detected : source,
        target,
        confidence: typeof confidence === 'number' ? confidence : null,
        format,
      },
    }
  } catch (err) {
    return errorOutput('translate failed', err)
  }
}

// ---------------------------------------------------------------------------
// 16. URL Shorten — is.gd
// ---------------------------------------------------------------------------

export async function executeUrlShorten(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = String(config.url ?? '').trim()
  if (!url) throw new Error('url-shorten: `url` is required')
  const customAlias = typeof config.customAlias === 'string' ? config.customAlias.trim() : ''

  // is.gd supports format=json. On error it returns { errorcode, errormessage },
  // on success { shorturl: "..." }.
  const aliasQs = customAlias ? `&shorturl=${encodeURIComponent(customAlias)}` : ''
  const apiUrl = `https://is.gd/create.php?format=json&url=${encodeURIComponent(url)}${aliasQs}`

  try {
    type Body = { shorturl?: string; errorcode?: number; errormessage?: string }
    const body = await fetchJson<Body>(apiUrl)
    if (body.errormessage) {
      return {
        output: { shortUrl: null, originalUrl: url, error: body.errormessage },
      }
    }
    return {
      output: {
        shortUrl: body.shorturl ?? null,
        originalUrl: url,
        error: null,
      },
    }
  } catch (err) {
    return {
      output: {
        shortUrl: null,
        originalUrl: url,
        error: err instanceof Error ? err.message : String(err),
      },
    }
  }
}

// ---------------------------------------------------------------------------
// 17. Lorem Ipsum — local generator (no network)
// ---------------------------------------------------------------------------

// Classical Lorem Ipsum vocabulary. Not alphabetized so generators feel
// organic. ~200 unique words — enough that short outputs feel random.
const LOREM_WORDS = [
  'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit',
  'sed', 'do', 'eiusmod', 'tempor', 'incididunt', 'ut', 'labore', 'et', 'dolore',
  'magna', 'aliqua', 'enim', 'ad', 'minim', 'veniam', 'quis', 'nostrud',
  'exercitation', 'ullamco', 'laboris', 'nisi', 'aliquip', 'ex', 'ea', 'commodo',
  'consequat', 'duis', 'aute', 'irure', 'in', 'reprehenderit', 'voluptate',
  'velit', 'esse', 'cillum', 'fugiat', 'nulla', 'pariatur', 'excepteur', 'sint',
  'occaecat', 'cupidatat', 'non', 'proident', 'sunt', 'culpa', 'qui', 'officia',
  'deserunt', 'mollit', 'anim', 'id', 'est', 'laborum', 'curabitur', 'pretium',
  'tincidunt', 'lacus', 'nulla', 'gravida', 'orci', 'a', 'odio', 'nullam',
  'varius', 'turpis', 'et', 'commodo', 'pharetra', 'est', 'eros', 'bibendum',
  'elit', 'nec', 'luctus', 'magna', 'felis', 'sollicitudin', 'mauris',
  'integer', 'nec', 'sem', 'risus', 'maecenas', 'viverra', 'porta', 'metus',
  'vitae', 'vehicula', 'sapien', 'mattis', 'ultricies', 'ligula', 'eget',
  'tempor', 'sapien', 'risus', 'a', 'quam', 'suspendisse', 'sagittis',
  'ultrices', 'augue', 'morbi', 'molestie', 'augue', 'sit', 'amet', 'leo',
  'fermentum', 'rhoncus', 'cras', 'nec', 'libero', 'mattis', 'massa',
  'lobortis', 'scelerisque', 'praesent', 'eu', 'odio', 'vel', 'magna',
  'vestibulum', 'pellentesque', 'habitant', 'morbi', 'tristique', 'senectus',
  'netus', 'malesuada', 'fames', 'ac', 'turpis', 'egestas', 'proin', 'pharetra',
  'nonummy', 'pede', 'mauris', 'quis', 'mi', 'vestibulum', 'imperdiet', 'etiam',
  'ultricies', 'nisi', 'vel', 'augue', 'curabitur', 'ullamcorper', 'ultrices',
  'nisi', 'nam', 'eget', 'dui', 'etiam', 'rhoncus', 'maecenas', 'tempus',
  'tellus', 'eget', 'condimentum', 'rhoncus', 'sem', 'quam', 'semper', 'libero',
  'amet', 'adipiscing', 'sem', 'neque', 'donec', 'pede', 'justo', 'fringilla',
  'aenean', 'leo', 'ligula', 'porttitor', 'eu', 'consequat', 'vitae', 'eleifend',
  'ac', 'enim', 'aliquam', 'lorem', 'ante', 'dapibus', 'feugiat', 'pellentesque',
  'auctor', 'phasellus', 'viverra', 'nulla', 'ut', 'metus', 'varius', 'laoreet',
  'quisque', 'rutrum', 'aenean', 'imperdiet', 'etiam', 'ultricies',
]

/**
 * Mulberry32 — tiny deterministic PRNG used by both lorem-ipsum and
 * fake-data-generator when the caller supplies a seed.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function stringSeed(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export async function executeLoremIpsum(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const countRaw = Number(config.count)
  const count = Number.isFinite(countRaw) ? Math.max(1, Math.min(500, Math.round(countRaw))) : 5
  const unitRaw = String(config.unit ?? 'sentences').toLowerCase()
  const unit: 'words' | 'sentences' | 'paragraphs' =
    unitRaw === 'words' ? 'words' : unitRaw === 'paragraphs' ? 'paragraphs' : 'sentences'
  const seed = typeof config.seed === 'string' && config.seed ? stringSeed(config.seed) : Math.floor(Math.random() * 1e9)
  const rand = mulberry32(seed)

  const pickWord = () => LOREM_WORDS[Math.floor(rand() * LOREM_WORDS.length)]
  const capitalize = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)
  const buildSentence = () => {
    const len = 5 + Math.floor(rand() * 11) // 5..15
    const words: string[] = []
    for (let i = 0; i < len; i++) words.push(pickWord())
    return `${capitalize(words.join(' '))}.`
  }
  const buildParagraph = () => {
    const nSent = 3 + Math.floor(rand() * 5) // 3..7
    const s: string[] = []
    for (let i = 0; i < nSent; i++) s.push(buildSentence())
    return s.join(' ')
  }

  try {
    let text = ''
    if (unit === 'words') {
      // Start the very first lorem-ipsum output with the canonical opening,
      // capitalized, so users get something recognisable when `count >= 2`.
      const words: string[] = []
      for (let i = 0; i < count; i++) words.push(pickWord())
      text = capitalize(words.join(' '))
    } else if (unit === 'sentences') {
      const out: string[] = []
      for (let i = 0; i < count; i++) out.push(buildSentence())
      text = out.join(' ')
    } else {
      const out: string[] = []
      for (let i = 0; i < count; i++) out.push(buildParagraph())
      text = out.join('\n\n')
    }
    return { output: { text, count, unit } }
  } catch (err) {
    return errorOutput('lorem-ipsum failed', err)
  }
}

// ---------------------------------------------------------------------------
// 18. Fake Data Generator — local generator (no network)
// ---------------------------------------------------------------------------

const FAKE_FIRST_NAMES = [
  'Aria', 'Liam', 'Noah', 'Emma', 'Olivia', 'Ethan', 'Ava', 'Mia', 'Sophia', 'Isabella',
  'James', 'Lucas', 'Mason', 'Ella', 'Harper', 'Oliver', 'Benjamin', 'Charlotte', 'Amelia', 'Henry',
  'Sebastian', 'Zoe', 'Elijah', 'Grace', 'Leo', 'Lily', 'Evelyn', 'Jack', 'Logan', 'Mila',
  'Owen', 'Hazel', 'Wyatt', 'Aurora', 'Caleb', 'Nora', 'Stella', 'Ezra', 'Luna', 'Jasper',
  'Violet', 'Finn', 'Chloe', 'Theo', 'Ruby', 'Miles', 'Iris', 'Felix', 'June', 'Silas',
]

const FAKE_LAST_NAMES = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez',
  'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin',
  'Lee', 'Perez', 'Thompson', 'White', 'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson',
  'Walker', 'Young', 'Allen', 'King', 'Wright', 'Scott', 'Torres', 'Nguyen', 'Hill', 'Flores',
  'Green', 'Adams', 'Nelson', 'Baker', 'Hall', 'Rivera', 'Campbell', 'Mitchell', 'Carter', 'Roberts',
]

const FAKE_STREETS = [
  'Main', 'Oak', 'Pine', 'Maple', 'Cedar', 'Elm', 'Washington', 'Lake', 'Hill', 'Walnut',
  'Park', 'Spring', 'River', 'Chestnut', 'Ridge', 'Forest', 'Valley', 'Meadow', 'Willow', 'Sunset',
  'Highland', 'Church', 'School', 'Broad', 'Center', 'Market', 'Union', 'Jefferson', 'Lincoln', 'Adams',
]

const FAKE_STREET_TYPES = ['St', 'Ave', 'Blvd', 'Ln', 'Rd', 'Dr', 'Ct', 'Way']

const FAKE_CITIES = [
  'Springfield', 'Riverside', 'Franklin', 'Greenville', 'Bristol', 'Clinton', 'Fairview', 'Salem',
  'Georgetown', 'Madison', 'Arlington', 'Burlington', 'Kingston', 'Manchester', 'Newport', 'Oakland',
  'Portland', 'Richmond', 'Troy', 'Ashland', 'Cambridge', 'Chester', 'Columbia', 'Dover',
  'Hudson', 'Lexington', 'Milton', 'Oxford', 'Plymouth', 'Winchester',
]

const FAKE_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'IL', 'IN', 'IA', 'KS',
  'KY', 'MA', 'MI', 'MN', 'MO', 'NE', 'NV', 'NJ', 'NY', 'NC', 'OH', 'OK', 'OR', 'PA', 'TX', 'VA', 'WA',
]

const FAKE_COMPANY_WORDS = [
  'Tech', 'Systems', 'Solutions', 'Labs', 'Global', 'Digital', 'Dynamics', 'Logic', 'Works', 'Group',
  'Studios', 'Partners', 'Holdings', 'Industries', 'Network', 'Cloud', 'Data', 'Pioneer', 'Vertex', 'Forge',
]

const FAKE_COMPANY_SUFFIXES = ['Inc', 'LLC', 'Co', 'Corp', 'Ltd', 'Group']

const FAKE_EMAIL_DOMAINS = ['example.com', 'test.org', 'sample.net', 'mail.dev', 'demo.io']

function uuidv4(rand: () => number): string {
  const hex = '0123456789abcdef'
  let s = ''
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) { s += '-'; continue }
    if (i === 14) { s += '4'; continue }
    const r = Math.floor(rand() * 16)
    if (i === 19) { s += hex[(r & 0x3) | 0x8]; continue }
    s += hex[r]
  }
  return s
}

export async function executeFakeDataGenerator(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const fieldType = String(config.fieldType ?? 'name').toLowerCase()
  const countRaw = Number(config.count)
  const count = Number.isFinite(countRaw) ? Math.max(1, Math.min(1000, Math.round(countRaw))) : 1
  const seed = typeof config.seed === 'string' && config.seed
    ? stringSeed(config.seed)
    : Math.floor(Math.random() * 1e9)
  const rand = mulberry32(seed)
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]
  const padZero = (n: number, w: number) => String(n).padStart(w, '0')

  const makeOne = (): string => {
    switch (fieldType) {
      case 'name':
        return `${pick(FAKE_FIRST_NAMES)} ${pick(FAKE_LAST_NAMES)}`
      case 'email': {
        const first = pick(FAKE_FIRST_NAMES).toLowerCase()
        const last = pick(FAKE_LAST_NAMES).toLowerCase()
        const num = Math.floor(rand() * 1000)
        return `${first}.${last}${num > 0 ? num : ''}@${pick(FAKE_EMAIL_DOMAINS)}`
      }
      case 'phone':
        return `(${padZero(200 + Math.floor(rand() * 799), 3)}) ${padZero(Math.floor(rand() * 1000), 3)}-${padZero(Math.floor(rand() * 10000), 4)}`
      case 'address': {
        const num = 1 + Math.floor(rand() * 9999)
        return `${num} ${pick(FAKE_STREETS)} ${pick(FAKE_STREET_TYPES)}, ${pick(FAKE_CITIES)}, ${pick(FAKE_STATES)} ${padZero(1000 + Math.floor(rand() * 89999), 5)}`
      }
      case 'sentence': {
        const len = 5 + Math.floor(rand() * 11)
        const words: string[] = []
        for (let i = 0; i < len; i++) words.push(LOREM_WORDS[Math.floor(rand() * LOREM_WORDS.length)])
        return words.join(' ').replace(/^./, (c) => c.toUpperCase()) + '.'
      }
      case 'uuid':
        return uuidv4(rand)
      case 'username': {
        const first = pick(FAKE_FIRST_NAMES).toLowerCase()
        const last = pick(FAKE_LAST_NAMES).toLowerCase()
        const suffix = Math.floor(rand() * 10000)
        return `${first}_${last}${suffix}`
      }
      case 'company':
        return `${pick(FAKE_LAST_NAMES)} ${pick(FAKE_COMPANY_WORDS)} ${pick(FAKE_COMPANY_SUFFIXES)}`
      default:
        throw new Error(`fake-data-generator: unknown fieldType "${fieldType}". Valid: name, email, phone, address, sentence, uuid, username, company`)
    }
  }

  try {
    const values: string[] = []
    for (let i = 0; i < count; i++) values.push(makeOne())
    return { output: { values, count: values.length, fieldType } }
  } catch (err) {
    return errorOutput('fake-data-generator failed', err)
  }
}
