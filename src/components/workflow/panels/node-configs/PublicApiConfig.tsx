// ---------------------------------------------------------------------------
// FrostDeck  -  Public-API Node Config Components
// ---------------------------------------------------------------------------
// weather-current | currency-exchange | wikipedia-search | geolocation-by-ip |
// public-holidays | timezone-lookup | dns-query | qr-code-generate |
// rss-feed-parse | dictionary-lookup | http-status-check
//
// Every config panel is plain inputs — all referenced APIs need no auth.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef, useState } from 'react'
import { Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui'
import { PathInput } from '@/components/workflow/PathInput'
import { parseLocationSync, geocodeLocation, type ParsedLocation } from '@/lib/location-parser'
import { ColorInput } from '@/components/workflow/pickers/ColorInput'
import { parseWikipediaUrl, stripToDomain } from '@/lib/url-parsers'

type ConfigProps = {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

function Field({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-1">{children}</div>
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-small font-medium text-text-2">
      {children}
    </label>
  )
}

function Help({ children }: { children: React.ReactNode }) {
  return <p className="text-small text-text-3">{children}</p>
}

// Detect unresolved expressions so we don't try to pre-fetch with placeholder
// text still in the input.
function hasExpression(s: string): boolean {
  return /\{\{[^}]+\}\}/.test(s)
}

// Small "info" chip used as a compact live-preview readout in several sections.
function Chip({
  tone = 'default',
  children,
}: {
  tone?: 'default' | 'success' | 'error'
  children: React.ReactNode
}) {
  const base =
    'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-check text-small border'
  const toneCls =
    tone === 'success'
      ? 'text-ok border-edge'
      : tone === 'error'
        ? 'text-danger border-danger'
        : 'text-text-3 border-edge'
  return <span className={`${base} ${toneCls}`}>{children}</span>
}

// ---------------------------------------------------------------------------
// weather-current
// ---------------------------------------------------------------------------

export function WeatherCurrentConfig({ config, onChange }: ConfigProps) {
  const location = String(config.location ?? '')
  const [showAdvanced, setShowAdvanced] = useState(
    () =>
      !location && (config.latitude !== undefined && config.latitude !== '' ||
        config.longitude !== undefined && config.longitude !== ''),
  )

  // Live resolution preview — sync parse on every edit; debounced geocode
  // for free-form place names (so users see "Paris, France → 48.85,2.35").
  const syncResolved = useMemo<ParsedLocation | null>(
    () => (location ? parseLocationSync(location) : null),
    [location],
  )
  const [asyncResolved, setAsyncResolved] = useState<ParsedLocation | null>(null)
  const [resolving, setResolving] = useState(false)
  const [resolveError, setResolveError] = useState<string | null>(null)

  useEffect(() => {
    if (!location || syncResolved) {
      setAsyncResolved(null)
      setResolveError(null)
      return
    }
    // Skip geocoding when the input contains unresolved expressions — we
    // can't evaluate {{variables}} client-side reliably.
    if (hasExpression(location)) {
      setAsyncResolved(null)
      return
    }
    let cancelled = false
    setResolving(true)
    setResolveError(null)
    const timer = setTimeout(() => {
      geocodeLocation(location)
        .then((r) => {
          if (cancelled) return
          if (r) setAsyncResolved(r)
          else setResolveError('Not found. Try a more specific name, or paste coordinates.')
        })
        .catch(() => {
          if (!cancelled) setResolveError('Geocoder unreachable, check your internet.')
        })
        .finally(() => {
          if (!cancelled) setResolving(false)
        })
    }, 500)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [location, syncResolved])

  const resolved = syncResolved ?? asyncResolved

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Location</Label>
        <Input
          value={location}
          onChange={(e) => onChange('location', e.target.value)}
          placeholder="San Francisco  •  Paris, France  •  34.15, -118.21  •  Google / Apple Maps URL"
        />
        {/* Resolution preview */}
        {resolving && (
          <div className="text-small text-text-3">Resolving…</div>
        )}
        {resolved && !resolving && (
          <div className="flex items-center gap-2 text-small text-text-3">
            <span className="text-ok">✓</span>
            <span>
              {resolved.label ?? 'Coordinates'}
              <span className="font-mono ml-1">
                ({resolved.lat.toFixed(4)}, {resolved.lon.toFixed(4)})
              </span>
              <span className="ml-1 text-text-3">· via {resolved.source}</span>
            </span>
          </div>
        )}
        {resolveError && (
          <div className="text-small text-danger">{resolveError}</div>
        )}
        <Help>
          Accepts a city name, "City, Country", raw coordinates, or a link copied from Google / Apple / OpenStreetMap.
        </Help>
      </Field>

      <button
        type="button"
        onClick={() => setShowAdvanced((v) => !v)}
        className="text-small text-left text-text-3 hover:text-text-2 transition-colors"
      >
        {showAdvanced ? '− Hide manual latitude/longitude' : '+ Set latitude/longitude manually (advanced)'}
      </button>

      {showAdvanced && (
        <div className="grid grid-cols-2 gap-2 p-2 rounded-small bg-frost border border-edge">
          <Field>
            <Label>Latitude</Label>
            <Input
              type="number"
              step="any"
              value={String(config.latitude ?? '')}
              onChange={(e) => onChange('latitude', e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="37.7749"
            />
          </Field>
          <Field>
            <Label>Longitude</Label>
            <Input
              type="number"
              step="any"
              value={String(config.longitude ?? '')}
              onChange={(e) => onChange('longitude', e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="-122.4194"
            />
          </Field>
          <div className="col-span-2">
            <Help>
              Used only when <code className="font-mono">Location</code> is blank.
            </Help>
          </div>
        </div>
      )}

      <Field>
        <Label>Units</Label>
        <div className="flex gap-2">
          {(['celsius', 'fahrenheit'] as const).map((u) => {
            const active = (config.units ?? 'celsius') === u
            return (
              <button
                key={u}
                type="button"
                onClick={() => onChange('units', u)}
                className={`flex-1 py-1.5 rounded-control text-small font-medium border transition-colors ${
                  active
                    ? 'bg-clear border-control text-accent'
                    : 'border-edge text-text-3 hover:border-control'
                }`}
              >
                {u === 'celsius' ? '°C' : '°F'}
              </button>
            )
          })}
        </div>
      </Field>
      <Field>
        <Label>Timezone (IANA)</Label>
        <Input
          value={String(config.timezone ?? 'auto')}
          onChange={(e) => onChange('timezone', e.target.value)}
          placeholder="auto, or e.g. America/Los_Angeles"
        />
      </Field>
      <Help>Powered by open-meteo.com, free, no API key required.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// currency-exchange
// ---------------------------------------------------------------------------

// Common ISO 4217 codes — the order below is the dropdown display order.
const COMMON_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY', 'HKD',
  'SGD', 'INR', 'SEK', 'NOK', 'DKK', 'MXN', 'BRL', 'ZAR', 'KRW',
] as const

export function CurrencyExchangeConfig({ config, onChange }: ConfigProps) {
  const base = String(config.base ?? 'USD')
  const symbols = String(config.symbols ?? '')
  const amount = config.amount

  const [rates, setRates] = useState<Record<string, number> | null>(null)
  const [ratesErr, setRatesErr] = useState<string | null>(null)

  // Include any hand-typed/existing values so nothing breaks.
  const baseOptions = useMemo(() => {
    const all = new Set<string>(COMMON_CURRENCIES as unknown as string[])
    if (base && /^[A-Z]{3}$/.test(base)) all.add(base)
    return Array.from(all)
  }, [base])

  // Live rate preview — only when base + at least one symbol are set, and
  // neither field contains unresolved expressions.
  useEffect(() => {
    const trimmedSymbols = symbols.trim()
    if (!base || !trimmedSymbols) {
      setRates(null); setRatesErr(null); return
    }
    if (hasExpression(base) || hasExpression(trimmedSymbols)) {
      setRates(null); setRatesErr(null); return
    }
    if (!/^[A-Z]{3}$/.test(base)) { setRates(null); setRatesErr(null); return }
    let cancelled = false
    const timer = setTimeout(() => {
      const url = `https://api.frankfurter.app/latest?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(trimmedSymbols)}`
      fetch(url)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((body: { rates?: Record<string, number> }) => {
          if (cancelled) return
          setRates(body.rates ?? null)
          setRatesErr(null)
        })
        .catch((e) => {
          if (!cancelled) { setRates(null); setRatesErr(e instanceof Error ? e.message : 'Fetch failed') }
        })
    }, 500)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [base, symbols])

  const ratePreview = useMemo(() => {
    if (!rates) return null
    const entries = Object.entries(rates)
    if (!entries.length) return null
    return entries.map(([k, v]) => `${v} ${k}`).join(' · ')
  }, [rates])

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Base currency (ISO 4217)</Label>
        <div className="flex gap-2">
          <select
            value={baseOptions.includes(base) ? base : '__custom__'}
            onChange={(e) => {
              if (e.target.value !== '__custom__') onChange('base', e.target.value)
            }}
            className="h-8 rounded-small px-2 text-small bg-clear border border-control text-text focus:border-accent"
          >
            {baseOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
            <option value="__custom__">Other…</option>
          </select>
          <Input
            value={base}
            onChange={(e) => onChange('base', e.target.value.toUpperCase())}
            maxLength={3}
            placeholder="USD"
            className="flex-1"
          />
        </div>
      </Field>
      <Field>
        <Label>Target symbols (comma-separated)</Label>
        <Input
          value={symbols}
          onChange={(e) => onChange('symbols', e.target.value.toUpperCase())}
          placeholder="EUR,GBP,JPY"
        />
        <div className="flex flex-wrap gap-1 pt-1">
          {COMMON_CURRENCIES.filter((c) => c !== base).slice(0, 10).map((c) => {
            const parts = symbols.split(',').map((s) => s.trim()).filter(Boolean)
            const active = parts.includes(c)
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  const next = active ? parts.filter((p) => p !== c) : [...parts, c]
                  onChange('symbols', next.join(','))
                }}
                className={`px-1.5 py-0.5 rounded-check text-small font-medium border transition-colors ${
                  active
                    ? 'bg-clear border-control text-accent'
                    : 'border-edge text-text-3 hover:border-control'
                }`}
              >
                {c}
              </button>
            )
          })}
        </div>
        <Help>Click a chip to toggle, or type codes directly. Leave blank for all available currencies.</Help>
      </Field>
      <Field>
        <Label>Amount (optional, multiplies by each rate)</Label>
        <Input
          type="number"
          step="any"
          value={String(amount ?? '')}
          onChange={(e) => onChange('amount', e.target.value === '' ? '' : Number(e.target.value))}
          placeholder="100"
        />
      </Field>
      {ratePreview && (
        <div className="text-small text-text-3">
          <span className="font-mono">1 {base} = {ratePreview}</span>
        </div>
      )}
      {ratesErr && (
        <div className="text-small text-danger">{ratesErr}</div>
      )}
      <Help>Rates from frankfurter.app (European Central Bank daily rates).</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// wikipedia-search
// ---------------------------------------------------------------------------

interface WikiSummary {
  title: string
  extract: string
  thumbnail: string | null
}

export function WikipediaSearchConfig({ config, onChange }: ConfigProps) {
  const query = String(config.query ?? '')
  const language = String(config.language ?? 'en')

  const [urlPaste, setUrlPaste] = useState('')
  const [summary, setSummary] = useState<WikiSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [summaryErr, setSummaryErr] = useState<string | null>(null)

  // Auto-split a pasted Wikipedia URL into language + title.
  useEffect(() => {
    if (!urlPaste.trim()) return
    const parts = parseWikipediaUrl(urlPaste.trim())
    if (parts) {
      onChange('language', parts.language)
      onChange('query', parts.title)
      setUrlPaste('')
    }

  }, [urlPaste])

  // Debounced live summary fetch. Wikipedia REST API sends permissive CORS
  // headers so we can hit it directly from the renderer without IPC.
  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed || hasExpression(trimmed)) {
      setSummary(null); setSummaryErr(null); setLoading(false); return
    }
    const lang = (language || 'en').replace(/[^a-z-]/gi, '') || 'en'
    let cancelled = false
    setLoading(true)
    setSummaryErr(null)
    const timer = setTimeout(() => {
      const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(trimmed)}?redirect=true`
      fetch(url)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((body: { title?: string; extract?: string; thumbnail?: { source?: string } }) => {
          if (cancelled) return
          setSummary({
            title: body.title ?? trimmed,
            extract: body.extract ?? '',
            thumbnail: body.thumbnail?.source ?? null,
          })
        })
        .catch((e) => {
          if (!cancelled) { setSummary(null); setSummaryErr(e instanceof Error ? e.message : 'Fetch failed') }
        })
        .finally(() => { if (!cancelled) setLoading(false) })
    }, 600)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [query, language])

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Paste Wikipedia URL (auto-fills language + title)</Label>
        <Input
          value={urlPaste}
          onChange={(e) => setUrlPaste(e.target.value)}
          placeholder="https://en.wikipedia.org/wiki/Serendipity"
        />
      </Field>
      <Field>
        <Label>Query</Label>
        <Input
          value={query}
          onChange={(e) => onChange('query', e.target.value)}
          placeholder="Article title or topic"
        />
      </Field>
      <Field>
        <Label>Language code</Label>
        <Input
          value={language}
          onChange={(e) => onChange('language', e.target.value)}
          placeholder="en"
          maxLength={10}
        />
      </Field>
      {loading && (
        <div className="text-small text-text-3">Fetching summary…</div>
      )}
      {summary && !loading && (
        <div className="flex flex-col gap-1 p-2 rounded-small bg-frost border border-edge">
          <div className="flex gap-2 items-start">
            {summary.thumbnail && (
              <img
                src={summary.thumbnail}
                alt={summary.title}
                className="w-12 h-12 rounded-check object-cover flex-shrink-0"
              />
            )}
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="text-small font-semibold text-text truncate">{summary.title}</div>
              <div className="text-small text-text-3 line-clamp-3">{summary.extract}</div>
            </div>
          </div>
        </div>
      )}
      {summaryErr && !loading && (
        <div className="text-small text-danger">{summaryErr}</div>
      )}
      <Help>Returns the article summary (first paragraph) + thumbnail URL.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// geolocation-by-ip
// ---------------------------------------------------------------------------

interface GeoResult {
  ip: string | null
  city: string | null
  region: string | null
  country: string | null
}

export function GeolocationByIpConfig({ config, onChange }: ConfigProps) {
  const ip = String(config.ip ?? '')
  const [preview, setPreview] = useState<GeoResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [previewErr, setPreviewErr] = useState<string | null>(null)

  const lookup = async (ipArg: string): Promise<GeoResult | null> => {
    const path = ipArg ? `/${encodeURIComponent(ipArg)}/json/` : '/json/'
    const res = await fetch(`https://ipapi.co${path}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = (await res.json()) as {
      ip?: string; city?: string; region?: string; country_name?: string; error?: boolean; reason?: string
    }
    if (body.error) throw new Error(body.reason ?? 'Lookup failed')
    return {
      ip: body.ip ?? null,
      city: body.city ?? null,
      region: body.region ?? null,
      country: body.country_name ?? null,
    }
  }

  // Auto-preview when `ip` is set (non-expression). Debounced.
  useEffect(() => {
    const trimmed = ip.trim()
    if (!trimmed || hasExpression(trimmed)) {
      setPreview(null); setPreviewErr(null); return
    }
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(() => {
      lookup(trimmed)
        .then((r) => { if (!cancelled) { setPreview(r); setPreviewErr(null) } })
        .catch((e) => { if (!cancelled) { setPreview(null); setPreviewErr(e instanceof Error ? e.message : 'Fetch failed') } })
        .finally(() => { if (!cancelled) setLoading(false) })
    }, 500)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [ip])

  const useMyIp = async (): Promise<void> => {
    setLoading(true); setPreviewErr(null)
    try {
      const r = await lookup('')
      if (r?.ip) onChange('ip', r.ip)
      setPreview(r)
    } catch (e) {
      setPreview(null)
      setPreviewErr(e instanceof Error ? e.message : 'Lookup failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>IP address (optional)</Label>
        <div className="flex gap-2">
          <Input
            value={ip}
            onChange={(e) => onChange('ip', e.target.value)}
            placeholder="Leave blank to use your own public IP"
            className="flex-1"
          />
          <button
            type="button"
            onClick={useMyIp}
            disabled={loading}
            className="px-2 py-1 rounded-small text-small font-medium border border-edge text-text-2 hover:bg-hover transition-colors disabled:opacity-50"
          >
            Use my IP
          </button>
        </div>
      </Field>
      {loading && (
        <div className="text-small text-text-3">Looking up…</div>
      )}
      {preview && !loading && (
        <Chip tone="success">
          ✓ {[preview.city, preview.region, preview.country].filter(Boolean).join(', ') || (preview.ip ?? '')}
        </Chip>
      )}
      {previewErr && !loading && (
        <div className="text-small text-danger">{previewErr}</div>
      )}
      <Help>Powered by ipapi.co, free tier allows ~1000 lookups/day.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// public-holidays
// ---------------------------------------------------------------------------

// Hand-rolled ISO 3166-1 alpha-2 country list. Full name shown next to the
// code in the dropdown. User can type any other code via the fallback input.
const COMMON_COUNTRIES: Array<[string, string]> = [
  ['US', 'United States'], ['GB', 'United Kingdom'], ['DE', 'Germany'],
  ['FR', 'France'], ['CA', 'Canada'], ['AU', 'Australia'],
  ['JP', 'Japan'], ['CN', 'China'], ['KR', 'South Korea'],
  ['IN', 'India'], ['BR', 'Brazil'], ['MX', 'Mexico'],
  ['ES', 'Spain'], ['IT', 'Italy'], ['NL', 'Netherlands'],
  ['SE', 'Sweden'], ['NO', 'Norway'], ['DK', 'Denmark'],
  ['FI', 'Finland'], ['PL', 'Poland'], ['CH', 'Switzerland'],
  ['AT', 'Austria'], ['BE', 'Belgium'], ['IE', 'Ireland'],
  ['NZ', 'New Zealand'], ['SG', 'Singapore'], ['HK', 'Hong Kong'],
  ['AR', 'Argentina'], ['CL', 'Chile'], ['ZA', 'South Africa'],
]

export function PublicHolidaysConfig({ config, onChange }: ConfigProps) {
  const countryCode = String(config.countryCode ?? 'US').toUpperCase()
  const year = Number(config.year ?? new Date().getFullYear())
  const thisYear = new Date().getFullYear()

  const knownCodes = COMMON_COUNTRIES.map(([c]) => c)
  const isKnown = knownCodes.includes(countryCode)

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <Label>Year</Label>
          <Input
            type="number"
            min={1900}
            max={2100}
            value={String(year)}
            onChange={(e) => onChange('year', Number(e.target.value))}
          />
          <div className="flex gap-1 pt-1">
            {[
              { label: 'Previous', val: thisYear - 1 },
              { label: 'This year', val: thisYear },
              { label: 'Next', val: thisYear + 1 },
            ].map(({ label, val }) => {
              const active = year === val
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChange('year', val)}
                  className={`flex-1 px-1.5 py-0.5 rounded-check text-small font-medium border transition-colors ${
                    active
                      ? 'bg-clear border-control text-accent'
                      : 'border-edge text-text-3 hover:border-control'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </Field>
        <Field>
          <Label>Country code (ISO-3166-1 alpha-2)</Label>
          <select
            value={isKnown ? countryCode : '__custom__'}
            onChange={(e) => {
              if (e.target.value !== '__custom__') onChange('countryCode', e.target.value)
            }}
            className="h-8 rounded-small px-2 text-small bg-clear border border-control text-text focus:border-accent"
          >
            {COMMON_COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>{code}, {name}</option>
            ))}
            <option value="__custom__">Other…</option>
          </select>
          {!isKnown && (
            <Input
              value={countryCode}
              onChange={(e) => onChange('countryCode', e.target.value.toUpperCase())}
              maxLength={2}
              placeholder="e.g. PT"
            />
          )}
        </Field>
      </div>
      <Help>
        Source: date.nager.at. Returns every public holiday for the year, plus{' '}
        <code className="font-mono">nextHoliday</code> + <code className="font-mono">isHolidayToday</code>.
      </Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// timezone-lookup
// ---------------------------------------------------------------------------

// Lazy-resolve the IANA zone list once per session. Chromium supports
// Intl.supportedValuesOf('timeZone') (ES2022). Fall back to a short list.
function getTimezoneList(): string[] {
  try {
    const anyIntl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] }
    if (typeof anyIntl.supportedValuesOf === 'function') {
      return anyIntl.supportedValuesOf('timeZone')
    }
  } catch { /* noop */ }
  return [
    'UTC', 'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York',
    'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Europe/Moscow',
    'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Kolkata', 'Australia/Sydney',
  ]
}

export function TimezoneLookupConfig({ config, onChange }: ConfigProps) {
  const timezone = String(config.timezone ?? 'America/Los_Angeles')
  const zones = useMemo(() => getTimezoneList(), [])
  const listId = useRef(`tz-list-${Math.random().toString(36).slice(2, 8)}`).current

  // Local-time tick — updates once per second when a zone is set.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  const preview = useMemo(() => {
    if (!timezone || hasExpression(timezone)) return null
    try {
      const time = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hour12: false,
      }).format(now)
      // Abbreviation + offset via formatToParts
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        timeZoneName: 'short',
      }).formatToParts(now)
      const tzName = parts.find((p) => p.type === 'timeZoneName')?.value ?? ''
      const offsetParts = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        timeZoneName: 'longOffset',
      }).formatToParts(now)
      const offset = offsetParts.find((p) => p.type === 'timeZoneName')?.value ?? ''
      return { time, tzName, offset }
    } catch {
      return null
    }
  }, [timezone, now])

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>IANA timezone</Label>
        <Input
          value={timezone}
          onChange={(e) => onChange('timezone', e.target.value)}
          placeholder="America/Los_Angeles"
          list={listId}
        />
        <datalist id={listId}>
          {zones.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
      </Field>
      {preview && (
        <div className="text-small text-text-3">
          <span>Current time in <span className="font-mono">{timezone}</span>: </span>
          <span className="font-mono text-text">{preview.time}</span>
          {preview.tzName && <span className="font-mono"> {preview.tzName}</span>}
          {preview.offset && <span className="font-mono"> · {preview.offset}</span>}
        </div>
      )}
      <Help>Source: worldtimeapi.org. Returns current local time + offset + DST state.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// dns-query
// ---------------------------------------------------------------------------

export function DnsQueryConfig({ config, onChange }: ConfigProps) {
  const types = ['A', 'AAAA', 'MX', 'TXT', 'CNAME', 'NS', 'SOA', 'SRV'] as const
  const domain = String(config.domain ?? '')

  // If the user pastes a URL, strip it back to the hostname (once).
  // Skip while an expression is pending.
  useEffect(() => {
    if (!domain || hasExpression(domain)) return
    if (!/[:/?#]/.test(domain)) return // plain hostname already
    const stripped = stripToDomain(domain)
    if (stripped && stripped !== domain) onChange('domain', stripped)

  }, [domain])

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Domain</Label>
        <Input
          value={domain}
          onChange={(e) => onChange('domain', e.target.value)}
          placeholder="example.com  •  https://example.com/path (URL is auto-stripped)"
        />
        {domain && !hasExpression(domain) && (
          <Chip tone="success">✓ Resolved to: {domain}</Chip>
        )}
      </Field>
      <Field>
        <Label>Record type</Label>
        <div className="flex flex-wrap gap-1">
          {types.map((t) => {
            const active = (config.type ?? 'A') === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => onChange('type', t)}
                className={`px-2 py-1 rounded-check text-small font-medium border transition-colors ${
                  active
                    ? 'bg-clear border-control text-accent'
                    : 'border-edge text-text-3 hover:border-control'
                }`}
              >
                {t}
              </button>
            )
          })}
        </div>
      </Field>
      <Help>Queries Cloudflare's DNS-over-HTTPS endpoint (1.1.1.1).</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// qr-code-generate
// ---------------------------------------------------------------------------

function buildQrUrl(data: string, size: number, format: 'png' | 'svg', margin: number, color: string, bgColor: string): string {
  const cleanColor = color.replace(/^#/, '').replace(/[^a-fA-F0-9]/g, '') || '000000'
  const cleanBg = bgColor.replace(/^#/, '').replace(/[^a-fA-F0-9]/g, '') || 'ffffff'
  return (
    `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}` +
    `&data=${encodeURIComponent(data)}` +
    `&format=${format}` +
    `&margin=${margin}` +
    `&color=${cleanColor}` +
    `&bgcolor=${cleanBg}`
  )
}

export function QrCodeGenerateConfig({ config, onChange }: ConfigProps) {
  const data = String(config.data ?? '')
  const size = Number(config.size ?? 256)
  const format = (String(config.format ?? 'png') === 'svg' ? 'svg' : 'png') as 'png' | 'svg'
  const margin = Number(config.margin ?? 1)
  const color = String(config.color ?? '#000000')
  const bgColor = String(config.bgColor ?? '#ffffff')

  const [showAdvanced, setShowAdvanced] = useState(
    () => Boolean(config.margin !== undefined || config.saveToPath),
  )

  const previewUrl = useMemo(() => {
    if (!data || hasExpression(data)) return null
    return buildQrUrl(data, Math.max(64, Math.min(512, size || 256)), format, margin, color, bgColor)
  }, [data, size, format, margin, color, bgColor])

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Data</Label>
        <Input
          value={data}
          onChange={(e) => onChange('data', e.target.value)}
          placeholder="URL, text, WiFi:..., etc."
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <Label>Size (px)</Label>
          <Input
            type="number"
            min={32}
            max={2048}
            value={String(size)}
            onChange={(e) => onChange('size', Number(e.target.value))}
          />
        </Field>
        <Field>
          <Label>Format</Label>
          <div className="flex gap-2">
            {(['png', 'svg'] as const).map((f) => {
              const active = format === f
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => onChange('format', f)}
                  className={`flex-1 py-1.5 rounded-control text-small font-medium border transition-colors ${
                    active
                      ? 'bg-clear border-control text-accent'
                      : 'border-edge text-text-3 hover:border-control'
                  }`}
                >
                  {f.toUpperCase()}
                </button>
              )
            })}
          </div>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <Label>Foreground</Label>
          <ColorInput value={color} onChange={(v) => onChange('color', v)} />
        </Field>
        <Field>
          <Label>Background</Label>
          <ColorInput value={bgColor} onChange={(v) => onChange('bgColor', v)} />
        </Field>
      </div>
      {previewUrl && (
        <div className="flex justify-center p-2 rounded-small bg-frost border border-edge">
          <img
            src={previewUrl}
            alt="QR code preview"
            className="max-w-[160px] max-h-[160px]"
          />
        </div>
      )}
      <details
        open={showAdvanced}
        onToggle={(e) => setShowAdvanced((e.target as HTMLDetailsElement).open)}
      >
        <summary className="text-small text-text-3 cursor-pointer hover:text-text-2 transition-colors list-none">
          Advanced
        </summary>
        <div className="flex flex-col gap-2 pt-2">
          <Field>
            <Label>Margin (0–50)</Label>
            <Input
              type="number"
              min={0}
              max={50}
              value={String(margin)}
              onChange={(e) => onChange('margin', Number(e.target.value))}
            />
          </Field>
          <PathInput
            label="Save to path (optional, downloads image bytes when set)"
            mode="save-file"
            value={String(config.saveToPath ?? '')}
            onChange={(v) => onChange('saveToPath', v)}
            placeholder="{{_desktop}}/qr.png"
            dialogTitle="Save QR code to…"
            filters={[{ name: 'Images', extensions: ['png', 'svg', 'jpg'] }]}
          />
        </div>
      </details>
      <Help>
        Powered by api.qrserver.com, returns a ready-to-embed image URL. Leave path blank and pipe{' '}
        <code className="font-mono">{'{{nodeOutputs.qrNodeId.imageUrl}}'}</code> into a{' '}
        <strong>Download file</strong> node to save it to any location later.
      </Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// rss-feed-parse
// ---------------------------------------------------------------------------

interface FeedPreview {
  items: Array<{ title: string; link: string; pubDate: string }>
}

function extractTagText(src: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i')
  const m = re.exec(src)
  if (!m) return ''
  const raw = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim()
  return raw
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
}

function extractAttr(src: string, tag: string, attr: string): string {
  const re = new RegExp(`<${tag}[^>]*\\b${attr}="([^"]+)"[^>]*>`, 'i')
  const m = re.exec(src)
  return m ? m[1] : ''
}

function parseFeedPreview(xml: string): FeedPreview {
  const itemRe = /<(item|entry)\b[\s\S]*?<\/\1>/gi
  const items: Array<{ title: string; link: string; pubDate: string }> = []
  let count = 0
  for (const m of xml.matchAll(itemRe)) {
    if (count >= 3) break
    const raw = m[0]
    const title = extractTagText(raw, 'title')
    const link = extractAttr(raw, 'link', 'href') || extractTagText(raw, 'link') || extractTagText(raw, 'guid')
    const pubDate = extractTagText(raw, 'pubDate') || extractTagText(raw, 'published') || extractTagText(raw, 'updated')
    items.push({ title, link, pubDate })
    count++
  }
  return { items }
}

function discoverFeedUrl(html: string, baseUrl: string): string | null {
  // Look for <link rel="alternate" type="application/rss+xml|atom+xml" href="...">
  const linkRe = /<link\b[^>]*\brel\s*=\s*["']alternate["'][^>]*>/gi
  for (const m of html.matchAll(linkRe)) {
    const tag = m[0]
    const typeMatch = /\btype\s*=\s*["']([^"']+)["']/i.exec(tag)
    if (!typeMatch) continue
    const t = typeMatch[1].toLowerCase()
    if (!/rss\+xml|atom\+xml/.test(t)) continue
    const hrefMatch = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)
    if (!hrefMatch) continue
    try {
      return new URL(hrefMatch[1], baseUrl).toString()
    } catch {
      return hrefMatch[1]
    }
  }
  return null
}

export function RssFeedParseConfig({ config, onChange }: ConfigProps) {
  const url = String(config.url ?? '')

  const [feedPreview, setFeedPreview] = useState<FeedPreview | null>(null)
  const [discovered, setDiscovered] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [previewErr, setPreviewErr] = useState<string | null>(null)

  useEffect(() => {
    const trimmed = url.trim()
    if (!trimmed || hasExpression(trimmed)) {
      setFeedPreview(null); setDiscovered(null); setPreviewErr(null); return
    }
    let cancelled = false
    setLoading(true)
    setPreviewErr(null)
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(trimmed, {
          headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, */*;q=0.1' },
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const contentType = (res.headers.get('content-type') ?? '').toLowerCase()
        const body = await res.text()
        if (cancelled) return

        const looksLikeFeed =
          /xml|rss|atom/.test(contentType) ||
          /<rss\b|<feed\b/i.test(body.slice(0, 2000))

        if (looksLikeFeed) {
          const parsed = parseFeedPreview(body)
          setFeedPreview(parsed)
          setDiscovered(null)
        } else {
          // Try to auto-discover a feed link in the HTML.
          const found = discoverFeedUrl(body, trimmed)
          if (found) {
            setDiscovered(found)
            setFeedPreview(null)
          } else {
            setPreviewErr('No RSS/Atom feed found at this URL.')
            setFeedPreview(null)
            setDiscovered(null)
          }
        }
      } catch (e) {
        if (cancelled) return
        setPreviewErr(e instanceof Error ? e.message : 'Fetch failed')
        setFeedPreview(null)
        setDiscovered(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 800)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [url])

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Feed URL</Label>
        <Input
          value={url}
          onChange={(e) => onChange('url', e.target.value)}
          placeholder="https://news.ycombinator.com/rss"
        />
        {discovered && (
          <div className="flex items-center gap-2 pt-1">
            <Chip>Discovered: {discovered}</Chip>
            <button
              type="button"
              onClick={() => onChange('url', discovered)}
              className="px-2 py-0.5 rounded-check text-small font-medium border border-control bg-clear text-accent"
            >
              Use this feed
            </button>
          </div>
        )}
      </Field>
      {loading && (
        <div className="text-small text-text-3">Fetching feed…</div>
      )}
      {feedPreview && !loading && feedPreview.items.length > 0 && (
        <div className="flex flex-col gap-1 p-2 rounded-small bg-frost border border-edge">
          {feedPreview.items.map((it, i) => (
            <div key={i} className="flex flex-col gap-0.5 border-b last:border-b-0 border-line pb-1 last:pb-0">
              <div className="text-small font-medium text-text truncate">{it.title}</div>
              <div className="flex gap-2 text-small text-text-3">
                {it.pubDate && <span>{it.pubDate}</span>}
                {it.link && <span className="font-mono truncate">{it.link}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
      {previewErr && !loading && (
        <div className="text-small text-danger">{previewErr}</div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <Label>Limit</Label>
          <Input
            type="number"
            min={1}
            max={500}
            value={String(config.limit ?? 20)}
            onChange={(e) => onChange('limit', Number(e.target.value))}
          />
        </Field>
        <Field>
          <Label>Include content?</Label>
          <div className="flex gap-2">
            {[false, true].map((v) => {
              const active = !!config.includeContent === v
              return (
                <button
                  key={String(v)}
                  type="button"
                  onClick={() => onChange('includeContent', v)}
                  className={`flex-1 py-1.5 rounded-control text-small font-medium border transition-colors ${
                    active
                      ? 'bg-clear border-control text-accent'
                      : 'border-edge text-text-3 hover:border-control'
                  }`}
                >
                  {v ? 'Yes' : 'No'}
                </button>
              )
            })}
          </div>
        </Field>
      </div>
      <Help>Supports both RSS 2.0 and Atom 1.0 feeds. Paste a page URL to auto-discover its feed.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// dictionary-lookup
// ---------------------------------------------------------------------------

interface DictionaryPreview {
  word: string
  phonetic: string | null
  definitions: Array<{ partOfSpeech: string; definition: string }>
}

export function DictionaryLookupConfig({ config, onChange }: ConfigProps) {
  const word = String(config.word ?? '')
  const language = String(config.language ?? 'en')

  const [preview, setPreview] = useState<DictionaryPreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [previewErr, setPreviewErr] = useState<string | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(language !== 'en')

  useEffect(() => {
    const trimmed = word.trim()
    if (!trimmed || hasExpression(trimmed)) {
      setPreview(null); setPreviewErr(null); return
    }
    const lang = (language || 'en').replace(/[^a-z_-]/gi, '') || 'en'
    let cancelled = false
    setLoading(true)
    setPreviewErr(null)
    const timer = setTimeout(() => {
      const url = `https://api.dictionaryapi.dev/api/v2/entries/${lang}/${encodeURIComponent(trimmed)}`
      fetch(url)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((body: Array<{
          word?: string
          phonetic?: string
          phonetics?: Array<{ text?: string }>
          meanings?: Array<{ partOfSpeech?: string; definitions?: Array<{ definition?: string }> }>
        }>) => {
          if (cancelled) return
          const first = body[0]
          if (!first) { setPreview(null); setPreviewErr('No entry found.'); return }
          const phonetic = first.phonetic ?? first.phonetics?.find((p) => !!p.text)?.text ?? null
          const defs: Array<{ partOfSpeech: string; definition: string }> = []
          for (const m of first.meanings ?? []) {
            for (const d of m.definitions ?? []) {
              if (d.definition) defs.push({ partOfSpeech: m.partOfSpeech ?? '', definition: d.definition })
              if (defs.length >= 3) break
            }
            if (defs.length >= 3) break
          }
          setPreview({ word: first.word ?? trimmed, phonetic, definitions: defs })
        })
        .catch((e) => { if (!cancelled) { setPreview(null); setPreviewErr(e instanceof Error ? e.message : 'Fetch failed') } })
        .finally(() => { if (!cancelled) setLoading(false) })
    }, 500)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [word, language])

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Word</Label>
        <Input
          value={word}
          onChange={(e) => onChange('word', e.target.value)}
          placeholder="serendipity"
        />
      </Field>
      {loading && (
        <div className="text-small text-text-3">Looking up…</div>
      )}
      {preview && !loading && (
        <div className="flex flex-col gap-1 p-2 rounded-small bg-frost border border-edge">
          <div className="flex items-baseline gap-2">
            <span className="text-small font-semibold text-text">{preview.word}</span>
            {preview.phonetic && (
              <span className="text-small font-mono text-text-3">{preview.phonetic}</span>
            )}
          </div>
          {preview.definitions.map((d, i) => (
            <div key={i} className="text-small">
              {d.partOfSpeech && (
                <span className="italic text-text-3 mr-1">{d.partOfSpeech}.</span>
              )}
              <span className="text-text-2">{d.definition}</span>
            </div>
          ))}
        </div>
      )}
      {previewErr && !loading && (
        <div className="text-small text-danger">{previewErr}</div>
      )}
      <details
        open={showAdvanced}
        onToggle={(e) => setShowAdvanced((e.target as HTMLDetailsElement).open)}
      >
        <summary className="text-small text-text-3 cursor-pointer hover:text-text-2 transition-colors list-none">
          Advanced
        </summary>
        <div className="pt-2">
          <Field>
            <Label>Language</Label>
            <Input
              value={language}
              onChange={(e) => onChange('language', e.target.value)}
              placeholder="en"
            />
          </Field>
        </div>
      </details>
      <Help>Source: dictionaryapi.dev. Includes phonetics + audio URL when available.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// http-status-check
// ---------------------------------------------------------------------------

type StatusPresetKey = 'any-2xx' | '200' | '201' | '204' | 'any-3xx' | 'any-4xx' | '401' | '403' | '404' | 'any-5xx' | 'custom'

interface StatusPreset {
  key: StatusPresetKey
  label: string
  group: 'Success' | 'Redirect' | 'Client Error' | 'Server Error' | 'Custom'
  /** Value written to config.expectedStatus. '' = any 2xx / undefined. */
  value: '' | number | 'any-3xx' | 'any-4xx' | 'any-5xx' | 'custom'
}

const STATUS_PRESETS: StatusPreset[] = [
  { key: 'any-2xx', label: 'Any 2xx (accept any success)', group: 'Success', value: '' },
  { key: '200', label: '200 OK (most common success)', group: 'Success', value: 200 },
  { key: '201', label: '201 Created', group: 'Success', value: 201 },
  { key: '204', label: '204 No Content', group: 'Success', value: 204 },
  { key: 'any-3xx', label: 'Any 3xx (redirects)', group: 'Redirect', value: 'any-3xx' },
  { key: 'any-4xx', label: 'Any 4xx (client errors)', group: 'Client Error', value: 'any-4xx' },
  { key: '401', label: '401 Unauthorized', group: 'Client Error', value: 401 },
  { key: '403', label: '403 Forbidden', group: 'Client Error', value: 403 },
  { key: '404', label: '404 Not Found', group: 'Client Error', value: 404 },
  { key: 'any-5xx', label: 'Any 5xx (server errors)', group: 'Server Error', value: 'any-5xx' },
  { key: 'custom', label: 'Custom…', group: 'Custom', value: 'custom' },
]

function detectStatusPreset(raw: unknown): StatusPresetKey {
  if (raw === undefined || raw === '' || raw === null) return 'any-2xx'
  if (raw === 'any-3xx' || raw === 'any-4xx' || raw === 'any-5xx') return raw
  if (typeof raw === 'number') {
    const n = raw
    const match = STATUS_PRESETS.find((p) => typeof p.value === 'number' && p.value === n)
    if (match) return match.key
    return 'custom'
  }
  return 'custom'
}

export function HttpStatusCheckConfig({ config, onChange }: ConfigProps) {
  const expectedStatus = config.expectedStatus as unknown
  const [presetKey, setPresetKey] = useState<StatusPresetKey>(() => detectStatusPreset(expectedStatus))

  // Keep the dropdown in sync when config.expectedStatus changes from outside.
  useEffect(() => {
    setPresetKey(detectStatusPreset(expectedStatus))
  }, [expectedStatus])

  const handlePresetChange = (key: StatusPresetKey): void => {
    setPresetKey(key)
    const preset = STATUS_PRESETS.find((p) => p.key === key)
    if (!preset) return
    if (preset.value === 'custom') {
      // Keep whatever the current value is; user types a custom number below.
      if (typeof expectedStatus !== 'number') onChange('expectedStatus', '')
      return
    }
    onChange('expectedStatus', preset.value)
  }

  // Group options for rendering.
  const grouped = useMemo(() => {
    const groups: Record<string, StatusPreset[]> = {}
    for (const p of STATUS_PRESETS) {
      if (!groups[p.group]) groups[p.group] = []
      groups[p.group].push(p)
    }
    return groups
  }, [])

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>URL</Label>
        <Input
          value={String(config.url ?? '')}
          onChange={(e) => onChange('url', e.target.value)}
          placeholder="https://example.com"
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <Label>Method</Label>
          <div className="flex gap-2">
            {(['HEAD', 'GET'] as const).map((m) => {
              const active = (config.method ?? 'HEAD') === m
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChange('method', m)}
                  className={`flex-1 py-1.5 rounded-control text-small font-medium border transition-colors ${
                    active
                      ? 'bg-clear border-control text-accent'
                      : 'border-edge text-text-3 hover:border-control'
                  }`}
                >
                  {m}
                </button>
              )
            })}
          </div>
        </Field>
        <Field>
          <Label>Timeout (ms)</Label>
          <Input
            type="number"
            min={100}
            max={60000}
            value={String(config.timeoutMs ?? 10000)}
            onChange={(e) => onChange('timeoutMs', Number(e.target.value))}
          />
        </Field>
      </div>
      <Field>
        <Label>Expected status</Label>
        <select
          value={presetKey}
          onChange={(e) => handlePresetChange(e.target.value as StatusPresetKey)}
          className="h-8 rounded-small px-2 text-small bg-clear border border-control text-text focus:border-accent"
        >
          {Object.entries(grouped).map(([group, items]) => (
            <optgroup key={group} label={group}>
              {items.map((p) => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
        {presetKey === 'custom' && (
          <Input
            type="number"
            value={typeof expectedStatus === 'number' ? String(expectedStatus) : ''}
            onChange={(e) => onChange('expectedStatus', e.target.value === '' ? '' : Number(e.target.value))}
            placeholder="e.g. 418"
          />
        )}
        <Help>
          {presetKey === 'any-2xx'
            ? 'Any 2xx response is considered ok.'
            : presetKey === 'any-3xx' || presetKey === 'any-4xx' || presetKey === 'any-5xx'
              ? 'Any response in this class is considered ok.'
              : 'Only this exact status is considered ok.'}
        </Help>
      </Field>
    </div>
  )
}

// ---------------------------------------------------------------------------
// weather-forecast (7-day)
// ---------------------------------------------------------------------------

export function WeatherForecastConfig({ config, onChange }: ConfigProps) {
  const location = String(config.location ?? '')
  const days = Number(config.days ?? 7)
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Location</Label>
        <Input
          value={location}
          onChange={(e) => onChange('location', e.target.value)}
          placeholder="City name, coords, or Google/Apple Maps URL"
        />
        <Help>
          Accepts a city name, "lat, lon" coordinates, or a Google/Apple/OSM Maps link.
        </Help>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <Label>Days (1-16)</Label>
          <Input
            type="number"
            min={1}
            max={16}
            value={String(days)}
            onChange={(e) => onChange('days', Number(e.target.value))}
          />
        </Field>
        <Field>
          <Label>Units</Label>
          <div className="flex gap-2">
            {(['celsius', 'fahrenheit'] as const).map((u) => {
              const active = (config.units ?? 'celsius') === u
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => onChange('units', u)}
                  className={`flex-1 py-1.5 rounded-small text-small font-medium border transition-colors ${
                    active
                      ? 'bg-clear border-control text-accent'
                      : 'border-edge text-text-3'
                  }`}
                >
                  {u === 'celsius' ? '°C' : '°F'}
                </button>
              )
            })}
          </div>
        </Field>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// weather-hourly
// ---------------------------------------------------------------------------

export function WeatherHourlyConfig({ config, onChange }: ConfigProps) {
  const location = String(config.location ?? '')
  const hours = Number(config.hours ?? 24)
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Location</Label>
        <Input
          value={location}
          onChange={(e) => onChange('location', e.target.value)}
          placeholder="City name, coords, or Google/Apple Maps URL"
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <Label>Hours (1-48)</Label>
          <Input
            type="number"
            min={1}
            max={48}
            value={String(hours)}
            onChange={(e) => onChange('hours', Number(e.target.value))}
          />
        </Field>
        <Field>
          <Label>Units</Label>
          <div className="flex gap-2">
            {(['celsius', 'fahrenheit'] as const).map((u) => {
              const active = (config.units ?? 'celsius') === u
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => onChange('units', u)}
                  className={`flex-1 py-1.5 rounded-small text-small font-medium border transition-colors ${
                    active
                      ? 'bg-clear border-control text-accent'
                      : 'border-edge text-text-3'
                  }`}
                >
                  {u === 'celsius' ? '°C' : '°F'}
                </button>
              )
            })}
          </div>
        </Field>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// thesaurus-lookup
// ---------------------------------------------------------------------------

export function ThesaurusLookupConfig({ config, onChange }: ConfigProps) {
  const type = String(config.type ?? 'synonyms')
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Word</Label>
        <Input
          value={String(config.word ?? '')}
          onChange={(e) => onChange('word', e.target.value)}
          placeholder="e.g. happy"
        />
      </Field>
      <Field>
        <Label>Type</Label>
        <div className="grid grid-cols-4 gap-1">
          {(['synonyms', 'antonyms', 'related', 'rhymes'] as const).map((t) => {
            const active = type === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => onChange('type', t)}
                className={`py-1.5 rounded-small text-small font-medium border transition-colors capitalize ${
                  active
                    ? 'bg-clear border-control text-accent'
                    : 'border-edge text-text-3'
                }`}
              >
                {t}
              </button>
            )
          })}
        </div>
      </Field>
      <Field>
        <Label>Max results</Label>
        <Input
          type="number"
          min={1}
          max={1000}
          value={String(config.max ?? 20)}
          onChange={(e) => onChange('max', Number(e.target.value))}
        />
      </Field>
      <Help>Powered by datamuse.com, free, no key required.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// translate
// ---------------------------------------------------------------------------

/** Common language codes + labels for the Translate node's dropdown.
 *  User-requested inclusions: English, Russian, Armenian. Custom option at
 *  the end lets users type any BCP-47 / ISO 639-1 code LibreTranslate
 *  supports (e.g. `nb`, `fa`, `sw`). */
const TRANSLATE_LANGUAGES: Array<{ value: string; label: string }> = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'it', label: 'Italian' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'ru', label: 'Russian' },
  { value: 'hy', label: 'Armenian' },
  { value: 'uk', label: 'Ukrainian' },
  { value: 'pl', label: 'Polish' },
  { value: 'nl', label: 'Dutch' },
  { value: 'sv', label: 'Swedish' },
  { value: 'tr', label: 'Turkish' },
  { value: 'ar', label: 'Arabic' },
  { value: 'he', label: 'Hebrew' },
  { value: 'hi', label: 'Hindi' },
  { value: 'ja', label: 'Japanese' },
  { value: 'ko', label: 'Korean' },
  { value: 'zh', label: 'Chinese' },
  { value: 'vi', label: 'Vietnamese' },
  { value: 'th', label: 'Thai' },
  { value: 'id', label: 'Indonesian' },
  { value: 'el', label: 'Greek' },
  { value: 'ro', label: 'Romanian' },
  { value: 'fa', label: 'Persian' },
]

/** Small subcomponent: a Select of popular languages + a "Custom…" option
 *  that reveals a text input for arbitrary codes. Works for both source
 *  (offers "auto") and target fields. */
function LanguageField({
  label,
  value,
  onValueChange,
  allowAuto,
}: {
  label: string
  value: string
  onValueChange: (next: string) => void
  allowAuto: boolean
}) {
  const knownCodes = new Set([
    ...(allowAuto ? ['auto'] : []),
    ...TRANSLATE_LANGUAGES.map((l) => l.value),
  ])
  const isCustom = value.trim().length > 0 && !knownCodes.has(value)
  const selectValue = isCustom ? '__custom__' : (value || (allowAuto ? 'auto' : 'en'))

  return (
    <Field>
      <Label>{label}</Label>
      <Select
        value={selectValue}
        onValueChange={(next) => {
          if (next === '__custom__') {
            if (!isCustom) onValueChange('')
          } else {
            onValueChange(next)
          }
        }}
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {allowAuto && <SelectItem value="auto">Auto-detect</SelectItem>}
          {TRANSLATE_LANGUAGES.map((l) => (
            <SelectItem key={l.value} value={l.value}>
              {l.label} ({l.value})
            </SelectItem>
          ))}
          <SelectItem value="__custom__">Custom…</SelectItem>
        </SelectContent>
      </Select>
      {(isCustom || selectValue === '__custom__') && (
        <Input
          value={isCustom ? value : ''}
          onChange={(e) => onValueChange(e.target.value.trim())}
          placeholder="ISO 639-1 code, e.g. nb, sw, fa"
          autoFocus
        />
      )}
    </Field>
  )
}

export function TranslateConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Text to translate</Label>
        <textarea
          value={String(config.text ?? '')}
          onChange={(e) => onChange('text', e.target.value)}
          placeholder="Hello, world!"
          rows={3}
          className="w-full rounded-small border border-control bg-clear px-2 py-1.5 text-small text-text font-mono"
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <LanguageField
          label="Source language"
          value={String(config.source ?? 'auto')}
          onValueChange={(v) => onChange('source', v)}
          allowAuto
        />
        <LanguageField
          label="Target language"
          value={String(config.target ?? 'en')}
          onValueChange={(v) => onChange('target', v)}
          allowAuto={false}
        />
      </div>
      <Field>
        <Label>Format</Label>
        <div className="flex gap-2">
          {(['text', 'html'] as const).map((f) => {
            const active = (config.format ?? 'text') === f
            return (
              <button
                key={f}
                type="button"
                onClick={() => onChange('format', f)}
                className={`flex-1 py-1.5 rounded-small text-small font-medium border transition-colors ${
                  active
                    ? 'bg-clear border-control text-accent'
                    : 'border-edge text-text-3'
                }`}
              >
                {f.toUpperCase()}
              </button>
            )
          })}
        </div>
      </Field>
      <details>
        <summary className="cursor-pointer text-small text-text-3 select-none">
          Advanced
        </summary>
        <div className="mt-2 flex flex-col gap-2">
          <Field>
            <Label>API key (optional)</Label>
            <Input
              value={String(config.apiKey ?? '')}
              onChange={(e) => onChange('apiKey', e.target.value)}
              placeholder="Only needed for rate-limited deployments"
            />
          </Field>
          <Field>
            <Label>Custom endpoint</Label>
            <Input
              value={String(config.endpoint ?? '')}
              onChange={(e) => onChange('endpoint', e.target.value)}
              placeholder="https://libretranslate.com/translate"
            />
          </Field>
        </div>
      </details>
    </div>
  )
}

// ---------------------------------------------------------------------------
// url-shorten
// ---------------------------------------------------------------------------

export function UrlShortenConfig({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>URL to shorten</Label>
        <Input
          value={String(config.url ?? '')}
          onChange={(e) => onChange('url', e.target.value)}
          placeholder="https://very.long.example.com/path?with=params"
        />
      </Field>
      <Field>
        <Label>Custom alias (optional)</Label>
        <Input
          value={String(config.customAlias ?? '')}
          onChange={(e) => onChange('customAlias', e.target.value)}
          placeholder="my-link (leave blank for auto-generated)"
        />
      </Field>
      <Help>Powered by is.gd, free, no key required.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// lorem-ipsum
// ---------------------------------------------------------------------------

export function LoremIpsumConfig({ config, onChange }: ConfigProps) {
  const unit = String(config.unit ?? 'sentences')
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Unit</Label>
        <div className="grid grid-cols-3 gap-1">
          {(['words', 'sentences', 'paragraphs'] as const).map((u) => {
            const active = unit === u
            return (
              <button
                key={u}
                type="button"
                onClick={() => onChange('unit', u)}
                className={`py-1.5 rounded-small text-small font-medium border transition-colors capitalize ${
                  active
                    ? 'bg-clear border-control text-accent'
                    : 'border-edge text-text-3'
                }`}
              >
                {u}
              </button>
            )
          })}
        </div>
      </Field>
      <Field>
        <Label>Count</Label>
        <Input
          type="number"
          min={1}
          max={500}
          value={String(config.count ?? 5)}
          onChange={(e) => onChange('count', Number(e.target.value))}
        />
      </Field>
      <Help>Runs entirely on your machine, no network call.</Help>
    </div>
  )
}

// ---------------------------------------------------------------------------
// fake-data-generator
// ---------------------------------------------------------------------------

export function FakeDataGeneratorConfig({ config, onChange }: ConfigProps) {
  const fieldType = String(config.fieldType ?? 'name')
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <Label>Field type</Label>
        <div className="grid grid-cols-4 gap-1">
          {(['name', 'email', 'phone', 'address', 'sentence', 'uuid', 'username', 'company'] as const).map((t) => {
            const active = fieldType === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => onChange('fieldType', t)}
                className={`py-1.5 rounded-small text-small font-medium border transition-colors capitalize ${
                  active
                    ? 'bg-clear border-control text-accent'
                    : 'border-edge text-text-3'
                }`}
              >
                {t}
              </button>
            )
          })}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <Label>Count</Label>
          <Input
            type="number"
            min={1}
            max={1000}
            value={String(config.count ?? 1)}
            onChange={(e) => onChange('count', Number(e.target.value))}
          />
        </Field>
        <Field>
          <Label>Seed (optional)</Label>
          <Input
            value={String(config.seed ?? '')}
            onChange={(e) => onChange('seed', e.target.value)}
            placeholder="Set for reproducible output"
          />
        </Field>
      </div>
      <Help>Runs entirely locally, no network call.</Help>
    </div>
  )
}

