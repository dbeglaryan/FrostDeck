// ---------------------------------------------------------------------------
// FrostDeck  -  NotionDatabasePicker
// ---------------------------------------------------------------------------
// API-backed dropdown of the user's Notion databases. Selecting one fires
// onChange(databaseId).
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Database, RefreshCw, ChevronDown, X, AlertCircle } from 'lucide-react'

interface NotionDatabaseEntry {
  id: string
  title: string
  lastEditedAt: string
}

interface NotionDatabasePickerProps {
  token: string
  onChange: (databaseId: string, title?: string) => void
}

const cache = new Map<string, { at: number; value: NotionDatabaseEntry[] }>()
const CACHE_TTL_MS = 60_000

function isExpression(s: string): boolean {
  return /\{\{[^}]+\}\}/.test(s)
}

export function NotionDatabasePicker({ token, onChange }: NotionDatabasePickerProps) {
  const [open, setOpen] = useState(false)
  const [dbs, setDbs] = useState<NotionDatabaseEntry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const popoverRef = useRef<HTMLDivElement>(null)

  const cacheKey = token.trim() || '__none__'

  const fetchDbs = useCallback(async (force = false) => {
    if (isExpression(token)) {
      setError('Resolve the token expression to enable live DB lookup.')
      setDbs([])
      return
    }
    if (!token.trim()) {
      setError('Add your Notion token first to list databases.')
      setDbs([])
      return
    }
    const cached = cache.get(cacheKey)
    if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
      setDbs(cached.value)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const api = (window as unknown as {
        api?: { providers?: { notion?: { listDatabases?: (t: string) => Promise<NotionDatabaseEntry[] | { error: string }> } } }
      }).api
      const result = await api?.providers?.notion?.listDatabases?.(token)
      if (!result) {
        setError('Notion picker not available in this build.')
      } else if ('error' in result) {
        setError(result.error)
      } else {
        setDbs(result)
        cache.set(cacheKey, { at: Date.now(), value: result })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [token, cacheKey])

  useEffect(() => {
    if (open && dbs === null && !loading) void fetchDbs()
  }, [open, dbs, loading, fetchDbs])

  useEffect(() => {
    if (!open) return
    const handleClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) setOpen(false)
    }
    const handleEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('mousedown', handleClick)
    window.addEventListener('keydown', handleEsc)
    return () => {
      window.removeEventListener('mousedown', handleClick)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  const filtered = useMemo(() => {
    if (!dbs) return []
    const q = search.trim().toLowerCase()
    if (!q) return dbs
    return dbs.filter((d) => d.title.toLowerCase().includes(q) || d.id.toLowerCase().includes(q))
  }, [dbs, search])

  return (
    <div className="inline-block relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 rounded-small border border-edge bg-frost px-2.5 py-1.5 text-small font-medium text-text-2 hover:bg-hover transition-colors"
        title="Pick a database from your Notion workspace"
      >
        <Database className="w-3 h-3" />
        Choose DB…
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1 w-[340px] max-h-[420px] z-50 rounded-control border border-edge bg-clear shadow-over flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 px-2 py-1.5 border-b border-line">
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search databases…" className="flex-1 bg-transparent text-small text-text focus:outline-none" />
            <button type="button" onClick={() => fetchDbs(true)} title="Refresh" className="text-text-3 hover:text-text">
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-text-3 hover:text-text">
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading && <div className="p-3 text-small text-text-3">Loading databases…</div>}
            {error && (
              <div className="p-3 flex gap-2 items-start text-small text-danger">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {!loading && !error && filtered.length === 0 && (
              <div className="p-3 text-small text-text-3">No databases match.</div>
            )}
            {!loading && !error && filtered.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  onChange(d.id, d.title)
                  setOpen(false)
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-small hover:bg-hover border-b border-line"
              >
                <Database className="w-3 h-3 opacity-60" />
                <span className="flex-1 truncate">{d.title}</span>
                <span className="text-small text-text-3 font-mono truncate max-w-[100px]">{d.id.slice(0, 8)}…</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
