// ---------------------------------------------------------------------------
// FrostDeck — WindowPicker
// ---------------------------------------------------------------------------
// Button-triggered popover that lists every visible top-level window
// (title + process name + optional icon). Clicking a row fires `onChange`
// with the window's title. Supports raw text / `{{expressions}}` in the
// adjacent input.
//
// Results are cached for CACHE_MS to avoid thrashing the underlying IPC
// while the popover is reopened repeatedly.
// ---------------------------------------------------------------------------

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type JSX,
} from 'react'
import { RefreshCw, Search } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { filterWindows, type WindowEntry } from './picker-utils'

interface Props {
  value: string
  onChange: (title: string) => void
  placeholder?: string
}

const CACHE_MS = 2_000

// Module-scoped cache so repeated mounts don't refetch immediately.
let cachedWindows: WindowEntry[] | null = null
let cachedAt = 0

async function loadWindows(force: boolean): Promise<WindowEntry[]> {
  const now = Date.now()
  if (!force && cachedWindows && now - cachedAt < CACHE_MS) {
    return cachedWindows
  }
  const api = (globalThis as unknown as { window?: { api?: { system?: { listWindows?: () => Promise<WindowEntry[]> } } } }).window?.api
    ?? (typeof window !== 'undefined' ? window.api : undefined)
  if (!api?.system?.listWindows) return []
  try {
    const list = (await api.system.listWindows()) as WindowEntry[] | undefined
    cachedWindows = Array.isArray(list) ? list : []
    cachedAt = Date.now()
    return cachedWindows
  } catch {
    cachedWindows = []
    cachedAt = Date.now()
    return cachedWindows
  }
}

export function WindowPicker(props: Props): JSX.Element {
  const { value, onChange, placeholder } = props
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<WindowEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  const refresh = useCallback(async (force = false) => {
    setLoading(true)
    try {
      const next = await loadWindows(force)
      setList(next)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) void refresh(false)
  }, [open, refresh])

  const filtered = useMemo(() => filterWindows(list, query), [list, query])

  const handleSelect = (entry: WindowEntry): void => {
    onChange(entry.title)
    setOpen(false)
  }

  return (
    <div className="flex items-center gap-2">
      <Input
        ref={inputRef}
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        placeholder={placeholder ?? 'Window title or {{expression}}'}
        aria-label="Window title"
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="secondary" size="sm">
            Choose window…
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[22rem] p-2">
          <div className="flex items-center gap-1.5 mb-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter…"
              prefix={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
              aria-label="Filter windows"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void refresh(true)}
              aria-label="Refresh windows"
              title="Refresh"
            >
              <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            </Button>
          </div>
          <div
            role="listbox"
            aria-label="Open windows"
            className="max-h-64 overflow-y-auto flex flex-col gap-1"
          >
            {filtered.length === 0 && (
              <div className="text-note text-text-3 px-2 py-3">
                {loading ? 'Loading…' : 'No windows found.'}
              </div>
            )}
            {filtered.map((entry, idx) => (
              <button
                key={`${entry.pid ?? idx}-${entry.title}`}
                type="button"
                role="option"
                aria-selected={entry.title === value}
                onClick={() => handleSelect(entry)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-small text-left hover:bg-hover focus:bg-press outline-none"
              >
                {entry.iconDataUri ? (
                  <img
                    src={entry.iconDataUri}
                    alt=""
                    className="h-4 w-4 flex-shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <span className="h-4 w-4 flex-shrink-0 rounded-small bg-press" />
                )}
                <span className="flex-1 truncate text-note text-text">
                  {entry.title}
                </span>
                {entry.processName && (
                  <span className="text-small text-text-3 truncate max-w-[8rem]">
                    {entry.processName}
                  </span>
                )}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
