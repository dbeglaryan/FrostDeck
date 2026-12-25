// ---------------------------------------------------------------------------
// FrostDeck — ProcessPicker
// ---------------------------------------------------------------------------
// Button-triggered popover listing running processes (name / PID / CPU% /
// memory). Columns are sortable, with a search filter. Clicking a row fires
// `onChange` with the process name (most workflow nodes key on name, not PID).
//
// Cached via the same module-level TTL pattern as WindowPicker.
// ---------------------------------------------------------------------------

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type JSX,
} from 'react'
import { ChevronDown, ChevronUp, RefreshCw, Search } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import {
  filterProcesses,
  sortProcesses,
  type ProcessEntry,
  type ProcessSortKey,
  type SortDir,
} from './picker-utils'

interface Props {
  value: string
  onChange: (name: string) => void
  placeholder?: string
}

const CACHE_MS = 2_000
let cachedProcs: ProcessEntry[] | null = null
let cachedAt = 0

async function loadProcesses(force: boolean): Promise<ProcessEntry[]> {
  const now = Date.now()
  if (!force && cachedProcs && now - cachedAt < CACHE_MS) {
    return cachedProcs
  }
  const api = typeof window !== 'undefined' ? window.api : undefined
  if (!api?.system?.listProcesses) return []
  try {
    const list = (await api.system.listProcesses()) as ProcessEntry[] | undefined
    cachedProcs = Array.isArray(list) ? list : []
    cachedAt = Date.now()
    return cachedProcs
  } catch {
    cachedProcs = []
    cachedAt = Date.now()
    return cachedProcs
  }
}

function formatMemory(bytes?: number): string {
  if (typeof bytes !== 'number' || bytes <= 0) return '-'
  const mb = bytes / (1024 * 1024)
  if (mb < 1) return `${(bytes / 1024).toFixed(0)} KB`
  if (mb < 1000) return `${mb.toFixed(0)} MB`
  return `${(mb / 1024).toFixed(1)} GB`
}

function formatCpu(cpu?: number): string {
  if (typeof cpu !== 'number') return '-'
  return `${cpu.toFixed(1)}%`
}

export function ProcessPicker(props: Props): JSX.Element {
  const { value, onChange, placeholder } = props
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<ProcessEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<ProcessSortKey>('cpu')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const refresh = useCallback(async (force = false) => {
    setLoading(true)
    try {
      const next = await loadProcesses(force)
      setList(next)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) void refresh(false)
  }, [open, refresh])

  const rows = useMemo(() => {
    return sortProcesses(filterProcesses(list, query), sortKey, sortDir)
  }, [list, query, sortKey, sortDir])

  const toggleSort = (key: ProcessSortKey): void => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  const SortIcon = ({ col }: { col: ProcessSortKey }): JSX.Element | null => {
    if (sortKey !== col) return null
    return sortDir === 'asc' ? (
      <ChevronUp className="h-3 w-3" aria-hidden="true" />
    ) : (
      <ChevronDown className="h-3 w-3" aria-hidden="true" />
    )
  }

  const handleSelect = (entry: ProcessEntry): void => {
    onChange(entry.name)
    setOpen(false)
  }

  return (
    <div className="flex items-center gap-2">
      <Input
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        placeholder={placeholder ?? 'Process name or {{expression}}'}
        aria-label="Process name"
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="secondary" size="sm">
            Choose process…
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[26rem] p-2">
          <div className="flex items-center gap-1.5 mb-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter…"
              prefix={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
              aria-label="Filter processes"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void refresh(true)}
              aria-label="Refresh processes"
              title="Refresh"
            >
              <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            </Button>
          </div>
          <div
            role="grid"
            aria-label="Running processes"
            className="flex flex-col"
          >
            <div className="grid grid-cols-[1fr_4rem_4rem_5rem] gap-2 px-2 py-1 text-small text-text-3 border-b border-line">
              <button
                type="button"
                onClick={() => toggleSort('name')}
                className="flex items-center gap-1 text-left"
              >
                Name <SortIcon col="name" />
              </button>
              <button
                type="button"
                onClick={() => toggleSort('pid')}
                className="flex items-center gap-1 text-right justify-end"
              >
                PID <SortIcon col="pid" />
              </button>
              <button
                type="button"
                onClick={() => toggleSort('cpu')}
                className="flex items-center gap-1 text-right justify-end"
              >
                CPU <SortIcon col="cpu" />
              </button>
              <button
                type="button"
                onClick={() => toggleSort('memory')}
                className="flex items-center gap-1 text-right justify-end"
              >
                Mem <SortIcon col="memory" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto">
              {rows.length === 0 && (
                <div className="text-note text-text-3 px-2 py-3">
                  {loading ? 'Loading…' : 'No processes found.'}
                </div>
              )}
              {rows.map((p) => (
                <button
                  key={p.pid}
                  type="button"
                  role="row"
                  onClick={() => handleSelect(p)}
                  className="grid grid-cols-[1fr_4rem_4rem_5rem] gap-2 px-2 py-1 text-left hover:bg-hover rounded-small outline-none"
                >
                  <span className="truncate text-note">{p.name}</span>
                  <span className="text-right text-small text-text-3">
                    {p.pid}
                  </span>
                  <span className="text-right text-small text-text-3">
                    {formatCpu(p.cpu)}
                  </span>
                  <span className="text-right text-small text-text-3">
                    {formatMemory(p.memory)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
