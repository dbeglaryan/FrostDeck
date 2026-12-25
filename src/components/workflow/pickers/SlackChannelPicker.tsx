// ---------------------------------------------------------------------------
// FrostDeck  -  SlackChannelPicker
// ---------------------------------------------------------------------------
//
// API-backed dropdown of the user's Slack channels. Falls back to raw text
// input when no token is configured or the API is unreachable — the parent
// field stays editable so `{{expressions}}` still work.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Hash, Lock, RefreshCw, ChevronDown, X, AlertCircle } from 'lucide-react'

interface SlackChannelEntry {
  id: string
  name: string
  isPrivate: boolean
  memberCount: number
}

interface SlackChannelPickerProps {
  value: string
  onChange: (channelId: string) => void
  token: string
  placeholder?: string
}

// Simple 60-second cache keyed on token
const cache = new Map<string, { at: number; value: SlackChannelEntry[] }>()
const CACHE_TTL_MS = 60_000

function isExpression(s: string): boolean {
  return /\{\{[^}]+\}\}/.test(s)
}

export function SlackChannelPicker({
  value,
  onChange,
  token,
  placeholder = 'C01234ABCDE or #general',
}: SlackChannelPickerProps) {
  const [open, setOpen] = useState(false)
  const [channels, setChannels] = useState<SlackChannelEntry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const popoverRef = useRef<HTMLDivElement>(null)

  const cacheKey = token.trim() || '__none__'

  const fetchChannels = useCallback(async (force = false) => {
    // If the token is an expression, we can't pre-resolve it from the renderer.
    if (isExpression(token)) {
      setError('Resolve the token expression to enable live channel lookup.')
      setChannels([])
      return
    }
    if (!token.trim()) {
      setError('Add your Slack token first to list channels.')
      setChannels([])
      return
    }
    // Cache hit
    const cached = cache.get(cacheKey)
    if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
      setChannels(cached.value)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const api = (window as unknown as {
        api?: { providers?: { slack?: { listChannels?: (t: string) => Promise<SlackChannelEntry[] | { error: string }> } } }
      }).api
      const result = await api?.providers?.slack?.listChannels?.(token)
      if (!result) {
        setError('Slack picker not available in this build.')
      } else if ('error' in result) {
        setError(result.error)
      } else {
        setChannels(result)
        cache.set(cacheKey, { at: Date.now(), value: result })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [token, cacheKey])

  // Fetch on open
  useEffect(() => {
    if (open && channels === null && !loading) {
      void fetchChannels()
    }
  }, [open, channels, loading, fetchChannels])

  // Close on outside click
  useEffect(() => {
    if (!open) return
    const handleClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', handleClick)
    window.addEventListener('keydown', handleEsc)
    return () => {
      window.removeEventListener('mousedown', handleClick)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  const filtered = useMemo(() => {
    if (!channels) return []
    const q = search.trim().toLowerCase()
    if (!q) return channels
    return channels.filter((c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
  }, [channels, search])

  return (
    <div className="flex gap-1.5 items-end relative" ref={popoverRef}>
      <div className="flex-1">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-small border border-control bg-clear px-2 py-1.5 text-small text-text font-mono"
        />
      </div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="shrink-0 flex items-center gap-1 rounded-small border border-edge bg-frost px-2.5 py-1.5 text-small font-medium text-text-2 hover:bg-hover transition-colors"
        title="Pick a channel from your Slack workspace"
      >
        <Hash className="w-3 h-3" />
        Choose…
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1 w-[320px] max-h-[380px] z-50 rounded-control border border-edge bg-clear shadow-over flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 px-2 py-1.5 border-b border-line">
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search channels…"
              className="flex-1 bg-transparent text-small text-text focus:outline-none"
            />
            <button
              type="button"
              onClick={() => fetchChannels(true)}
              title="Refresh"
              className="text-text-3 hover:text-text"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-text-3 hover:text-text"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading && (
              <div className="p-3 text-small text-text-3">Loading channels…</div>
            )}
            {error && (
              <div className="p-3 flex gap-2 items-start text-small text-danger">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {!loading && !error && filtered.length === 0 && (
              <div className="p-3 text-small text-text-3">No channels match.</div>
            )}
            {!loading && !error && filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onChange(c.id)
                  setOpen(false)
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-small hover:bg-hover border-b border-line"
              >
                {c.isPrivate ? <Lock className="w-3 h-3 opacity-60" /> : <Hash className="w-3 h-3 opacity-60" />}
                <span className="flex-1 truncate">{c.name}</span>
                <span className="text-small text-text-3 font-mono">{c.id}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
