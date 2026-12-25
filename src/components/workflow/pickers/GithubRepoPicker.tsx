// ---------------------------------------------------------------------------
// FrostDeck  -  GithubRepoPicker
// ---------------------------------------------------------------------------
// API-backed dropdown of the user's GitHub repos. Selecting a repo fires
// onChange({owner, repo}) so the config can fill both fields at once.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Lock, RefreshCw, ChevronDown, X, AlertCircle, Star } from 'lucide-react'

interface GithubRepoEntry {
  fullName: string
  private: boolean
  stars: number
  updatedAt: string
}

interface GithubRepoPickerProps {
  token: string
  onChange: (parts: { owner: string; repo: string; fullName: string }) => void
}

const cache = new Map<string, { at: number; value: GithubRepoEntry[] }>()
const CACHE_TTL_MS = 60_000

function isExpression(s: string): boolean {
  return /\{\{[^}]+\}\}/.test(s)
}

export function GithubRepoPicker({ token, onChange }: GithubRepoPickerProps) {
  const [open, setOpen] = useState(false)
  const [repos, setRepos] = useState<GithubRepoEntry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const popoverRef = useRef<HTMLDivElement>(null)

  const cacheKey = token.trim() || '__none__'

  const fetchRepos = useCallback(async (force = false) => {
    if (isExpression(token)) {
      setError('Resolve the token expression to enable live repo lookup.')
      setRepos([])
      return
    }
    if (!token.trim()) {
      setError('Add your GitHub token first to list repos.')
      setRepos([])
      return
    }
    const cached = cache.get(cacheKey)
    if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
      setRepos(cached.value)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const api = (window as unknown as {
        api?: { providers?: { github?: { listRepos?: (t: string) => Promise<GithubRepoEntry[] | { error: string }> } } }
      }).api
      const result = await api?.providers?.github?.listRepos?.(token)
      if (!result) {
        setError('GitHub picker not available in this build.')
      } else if ('error' in result) {
        setError(result.error)
      } else {
        setRepos(result)
        cache.set(cacheKey, { at: Date.now(), value: result })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [token, cacheKey])

  useEffect(() => {
    if (open && repos === null && !loading) void fetchRepos()
  }, [open, repos, loading, fetchRepos])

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
    if (!repos) return []
    const q = search.trim().toLowerCase()
    if (!q) return repos
    return repos.filter((r) => r.fullName.toLowerCase().includes(q))
  }, [repos, search])

  return (
    <div className="inline-block relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 rounded-small border border-edge bg-frost px-2.5 py-1.5 text-small font-medium text-text-2 hover:bg-hover transition-colors"
        title="Pick a repo from your GitHub account"
      >
        <BookOpen className="w-3 h-3" />
        Choose repo…
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1 w-[340px] max-h-[420px] z-50 rounded-control border border-edge bg-clear shadow-over flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 px-2 py-1.5 border-b border-line">
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search repos…"
              className="flex-1 bg-transparent text-small text-text focus:outline-none"
            />
            <button type="button" onClick={() => fetchRepos(true)} title="Refresh" className="text-text-3 hover:text-text">
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-text-3 hover:text-text">
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading && <div className="p-3 text-small text-text-3">Loading repos…</div>}
            {error && (
              <div className="p-3 flex gap-2 items-start text-small text-danger">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {!loading && !error && filtered.length === 0 && (
              <div className="p-3 text-small text-text-3">No repos match.</div>
            )}
            {!loading && !error && filtered.map((r) => {
              const [owner, repo] = r.fullName.split('/')
              return (
                <button
                  key={r.fullName}
                  type="button"
                  onClick={() => {
                    onChange({ owner: owner ?? '', repo: repo ?? '', fullName: r.fullName })
                    setOpen(false)
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-small hover:bg-hover border-b border-line"
                >
                  {r.private && <Lock className="w-3 h-3 opacity-60" />}
                  <span className="flex-1 truncate font-mono">{r.fullName}</span>
                  {r.stars > 0 && (
                    <span className="flex items-center gap-0.5 text-small text-text-3">
                      <Star className="w-2.5 h-2.5" />
                      {r.stars}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
