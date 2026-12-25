// ---------------------------------------------------------------------------
// FrostDeck  -  Macros Page (pro edition)
// Record, edit on a timeline, bind CSV data, trigger via hotkey, replay.
// ---------------------------------------------------------------------------

import { buildRecorderOverlay } from '@/lib/recorder-overlay'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import {
  Plus, Play, Pencil, Trash2, Search, Copy, Clock, MousePointerClick,
  Keyboard, FileSpreadsheet, Upload, Variable, Repeat, Loader2, Square,
  Zap, AlertTriangle, Download, Save, Undo2, Redo2,
} from 'lucide-react'
import { nanoid } from 'nanoid'
import {
  pageTransition, listItemVariants,
} from '@/design-system/animations'
import {
  GlassPanel, Button, Input, Badge, Dialog, DialogContent, DialogHeader,
  DialogTitle, DialogFooter, DialogClose, Slider, Switch, Textarea,
} from '@/components/ui'
import { MacroTimeline } from '@/components/macros/MacroTimeline'
import { EventDetailPanel } from '@/components/macros/EventDetailPanel'
import { useMacroEditorStore } from '@/stores/macroEditorStore'
import { useMacroPlaybackStore } from '@/stores/macroPlaybackStore'
import { useUIStore } from '@/stores/uiStore'
import type { RecorderEvent } from '@/types/recorder-event'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Macro {
  id: string
  name: string
  description: string
  eventsJson: string
  eventCount: number
  duration: number
  tags: string
  hotkey?: string | null
  useWindowAnchors?: boolean
  dangerousConfirmed?: boolean
  createdAt: string
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '-'
  if (ms < 1000) return `${ms}ms`
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`
}

function parseCsvClient(text: string): { headers: string[]; rows: Record<string, string>[] } {
  // Minimal RFC-4180-ish parser: handles quoted fields, commas in quotes, CRLF.
  const rows: string[][] = []
  let cur: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ }
        else inQuotes = false
      } else field += c
    } else {
      if (c === '"') inQuotes = true
      else if (c === ',') { cur.push(field); field = '' }
      else if (c === '\n') { cur.push(field); rows.push(cur); cur = []; field = '' }
      else if (c === '\r') { /* swallow */ }
      else field += c
    }
  }
  if (field.length > 0 || cur.length > 0) { cur.push(field); rows.push(cur) }

  const headers = (rows[0] ?? []).map((h) => h.trim())
  const dataRows: Record<string, string>[] = []
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    if (r.length === 0 || (r.length === 1 && r[0] === '')) continue
    const obj: Record<string, string> = {}
    headers.forEach((h, j) => { obj[h] = (r[j] ?? '').trim() })
    dataRows.push(obj)
  }
  return { headers, rows: dataRows }
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function substituteTextClient(text: string, row: Record<string, string>, index: number): string {
  let out = text
  out = out.replace(/\{\{row\.index\}\}|\{\{_index\}\}/g, String(index))
  out = out.replace(/\{\{_timestamp\}\}/g, String(Date.now()))
  out = out.replace(/\{\{_date\}\}/g, new Date().toISOString().slice(0, 10))
  for (const [k, v] of Object.entries(row)) {
    const escaped = escapeRegex(k)
    out = out.replace(new RegExp(`\\{\\{(?:row\\.)?${escaped}\\}\\}`, 'g'), v)
  }
  return out
}

function collectPlaceholders(events: RecorderEvent[]): string[] {
  const set = new Set<string>()
  for (const e of events) {
    if (e.type === 'type-text' && typeof e.data.text === 'string') {
      const m = e.data.text.matchAll(/\{\{([^}]+)\}\}/g)
      for (const match of m) set.add(match[1].trim())
    }
  }
  return [...set]
}

const DANGEROUS_KEYS = ['win+r', 'ctrl+alt+del', 'win+l', 'ctrl+shift+esc', 'alt+f4']
function isDangerousMacro(events: RecorderEvent[]): boolean {
  for (const e of events) {
    if (e.type === 'key-press' && typeof e.data.key === 'string') {
      const k = e.data.key.toLowerCase()
      if (DANGEROUS_KEYS.some((d) => k.includes(d))) return true
    }
  }
  return false
}

// ---------------------------------------------------------------------------
// Hotkey Capture Input
// ---------------------------------------------------------------------------

function HotkeyCapture({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [capturing, setCapturing] = useState(false)

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!capturing) return
    e.preventDefault()
    const parts: string[] = []
    if (e.ctrlKey) parts.push('CommandOrControl')
    if (e.shiftKey) parts.push('Shift')
    if (e.altKey) parts.push('Alt')
    if (e.metaKey && !e.ctrlKey) parts.push('Super')
    const k = e.key
    if (k.length === 1) parts.push(k.toUpperCase())
    else if (!['Control', 'Shift', 'Alt', 'Meta'].includes(k)) parts.push(k)
    if (parts.length > 0 && !['Control', 'Shift', 'Alt', 'Meta'].includes(k)) {
      onChange(parts.join('+'))
      setCapturing(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input
        readOnly
        value={capturing ? 'Press keys…' : (value || 'None')}
        onFocus={() => setCapturing(true)}
        onBlur={() => setCapturing(false)}
        onKeyDown={handleKeyDown}
        className="flex-1 px-2 py-1 rounded-small text-small border border-edge bg-over"
      />
      {value && (
        <Button variant="ghost" size="sm" onClick={() => onChange('')}>Clear</Button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Play Dialog
// ---------------------------------------------------------------------------

function PlayDialog({ open, onOpenChange, macro, onPlay }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  macro: Macro | null
  onPlay: (macroId: string, opts: { speed: number; repeatCount: number; delay: number; csvRows?: Record<string, string>[]; dryRun: boolean; useWindowAnchors: boolean }) => Promise<void>
}) {
  const [speed, setSpeed] = useState(1)
  const [repeatCount, setRepeatCount] = useState(1)
  const [delay, setDelay] = useState(0)
  const [useCsv, setUseCsv] = useState(false)
  const [csvText, setCsvText] = useState('')
  const [dryRun, setDryRun] = useState(false)
  const [useWindowAnchors, setUseWindowAnchors] = useState(true)
  const [playing, setPlaying] = useState(false)

  const csvParsed = useMemo(() => useCsv ? parseCsvClient(csvText) : null, [useCsv, csvText])

  const events = useMemo<RecorderEvent[]>(() => {
    if (!macro) return []
    try { return JSON.parse(macro.eventsJson) } catch { return [] }
  }, [macro])

  const placeholders = useMemo(() => collectPlaceholders(events), [events])
  const missingColumns = useMemo(() => {
    if (!useCsv || !csvParsed) return []
    const headers = new Set(csvParsed.headers)
    return placeholders.filter((p) => {
      if (p.startsWith('_') || p.startsWith('row.index') || p.startsWith('secrets.')) return false
      const name = p.startsWith('row.') ? p.slice(4) : p
      return !headers.has(name)
    })
  }, [useCsv, csvParsed, placeholders])

  const preview = useMemo(() => {
    if (!useCsv || !csvParsed || csvParsed.rows.length === 0) return []
    return csvParsed.rows.slice(0, 3).map((row, i) =>
      events
        .filter((e) => e.type === 'type-text')
        .map((e) => substituteTextClient(String(e.data.text ?? ''), row, i + 1))
    )
  }, [useCsv, csvParsed, events])

  if (!macro) return null

  const effectiveRepeatCount = useCsv && csvParsed?.rows.length ? csvParsed.rows.length : repeatCount
  const isDangerous = isDangerousMacro(events) && !macro.dangerousConfirmed

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Play: {macro.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-4 flex-1 overflow-y-auto">
          {isDangerous && (
            <div className="rounded-small border border-edge p-3 flex gap-2">
              <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
              <div className="text-small">
                <strong className="text-warn">Dangerous shortcuts detected.</strong>
                <div className="text-text-3 mt-0.5">
                  This macro uses Win+R, Ctrl+Alt+Del, Alt+F4, or similar system-level shortcuts.
                  Double-check the steps before running.
                </div>
              </div>
            </div>
          )}

          {/* Speed */}
          <div className="flex flex-col gap-1.5">
            <label className="text-note font-medium text-text-2">Speed</label>
            <div className="flex gap-2">
              {[0.5, 1, 2, 5, 10].map(s => (
                <button key={s} type="button" onClick={() => setSpeed(s)}
                  className={`flex-1 px-2 py-1.5 rounded-small text-small font-medium border transition-all cursor-pointer ${
                    speed === s ? 'bg-clear text-accent border-control'
                    : 'text-text-3 border-edge'
                  }`}>{s}x</button>
              ))}
            </div>
          </div>

          {/* CSV Data Binding */}
          <div className="flex items-center justify-between px-3 py-2 rounded-small bg-frost border border-edge">
            <div className="flex flex-col">
              <span className="text-note font-medium text-text-2">CSV data binding</span>
              <span className="text-small text-text-3">Run macro for each row, replacing {'{{col}}'} placeholders</span>
            </div>
            <Switch checked={useCsv} onCheckedChange={setUseCsv} />
          </div>

          {useCsv ? (
            <>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-note font-medium text-text-2">CSV data</label>
                  <Button variant="ghost" size="sm" className="h-6 text-small" onClick={async () => {
                    const winApi = (window as Window & { api?: { dialog?: { openFile?: (opts?: { title?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<string | null>; readFile?: (p: string) => Promise<string | null> } } }).api
                    const path = await winApi?.dialog?.openFile?.({ title: 'Select CSV', filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }] })
                    if (path) {
                      const content = await winApi?.dialog?.readFile?.(path)
                      if (content) setCsvText(content)
                    }
                  }}>
                    <Upload className="w-3 h-3" /> Load file
                  </Button>
                </div>
                <Textarea
                  value={csvText}
                  onChange={e => setCsvText(e.target.value)}
                  placeholder={'name,email\nAlice,alice@example.com\n"Bob, Jr",bob@example.com'}
                  className="min-h-[100px] font-mono text-small"
                />
              </div>

              {csvParsed && csvParsed.rows.length > 0 && (
                <div className="rounded-small bg-frost border border-edge p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-accent" />
                    <span className="text-small font-medium text-text-2">
                      {csvParsed.rows.length} rows, {csvParsed.headers.length} columns
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {csvParsed.headers.map(h => (
                      <Badge key={h} variant="info" className="text-small">
                        <Variable className="w-2.5 h-2.5 mr-0.5" />{'{{'}{h}{'}}'}
                      </Badge>
                    ))}
                  </div>
                  {missingColumns.length > 0 && (
                    <div className="flex items-center gap-1.5 text-small text-danger">
                      <AlertTriangle className="w-3 h-3" />
                      Missing columns for: {missingColumns.map(m => `{{${m}}}`).join(', ')}
                    </div>
                  )}
                  {preview.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-line">
                      <div className="text-small text-text-3 mb-1">Preview (first 3 rows):</div>
                      {preview.map((texts, i) => (
                        <div key={i} className="text-small text-text-2 truncate font-mono">
                          {i + 1}. {texts.join(' · ')}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <Slider label="Repeat count" showValue min={1} max={100} step={1}
                value={[repeatCount]} onValueChange={([v]) => setRepeatCount(v)} />
              {repeatCount > 1 && (
                <Input label="Delay between repeats (ms)" type="number" min={0}
                  value={String(delay)} onChange={e => setDelay(Number(e.target.value) || 0)} />
              )}
            </>
          )}

          {/* Safety toggles */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between px-2.5 py-2 rounded-small bg-frost border border-edge">
              <span className="text-small text-text-2">Window anchors</span>
              <Switch checked={useWindowAnchors} onCheckedChange={setUseWindowAnchors} />
            </div>
            <div className="flex items-center justify-between px-2.5 py-2 rounded-small bg-frost border border-edge">
              <span className="text-small text-text-2">Dry run</span>
              <Switch checked={dryRun} onCheckedChange={setDryRun} />
            </div>
          </div>

          <div className="rounded-small bg-frost border border-edge px-3 py-2 text-small text-text-3">
            <Repeat className="w-3.5 h-3.5 inline mr-1.5" />
            {dryRun ? 'Simulate' : 'Run'} "{macro.name}" ({macro.eventCount} steps){useCsv ? ` for ${effectiveRepeatCount} CSV rows` : repeatCount > 1 ? ` ${repeatCount}x` : ''} at {speed}x
            <div className="mt-1 text-small">Press <kbd className="px-1 rounded-check bg-press">Esc</kbd> during playback to abort.</div>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost" size="sm">Cancel</Button></DialogClose>
          <Button size="sm"
            disabled={playing || (useCsv && (!csvParsed || csvParsed.rows.length === 0 || missingColumns.length > 0))}
            onClick={async () => {
              setPlaying(true)
              try {
                await onPlay(macro.id, {
                  speed, repeatCount, delay,
                  csvRows: useCsv ? csvParsed?.rows : undefined,
                  dryRun, useWindowAnchors,
                })
              } finally {
                setPlaying(false)
                onOpenChange(false)
              }
            }}>
            {playing ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Running...</> : <><Play className="w-3.5 h-3.5" /> Play</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Editor Dialog with Timeline
// ---------------------------------------------------------------------------

function TimelineEditorDialog({ open, onOpenChange, macro, onSave }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  macro: Macro | null
  onSave: (id: string, name: string, description: string, events: RecorderEvent[], hotkey: string | null, useWindowAnchors: boolean) => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [hotkey, setHotkey] = useState('')
  const [useWindowAnchors, setUseWindowAnchors] = useState(true)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)

  const events = useMacroEditorStore((s) => s.events)
  const undo = useMacroEditorStore((s) => s.undo)
  const redo = useMacroEditorStore((s) => s.redo)
  const load = useMacroEditorStore((s) => s.load)
  const reset = useMacroEditorStore((s) => s.reset)
  const dirty = useMacroEditorStore((s) => s.dirty)

  useEffect(() => {
    if (macro && open) {
      setName(macro.name)
      setDescription(macro.description)
      setHotkey(macro.hotkey ?? '')
      setUseWindowAnchors(macro.useWindowAnchors !== false)
      try {
        const evts = JSON.parse(macro.eventsJson) as RecorderEvent[]
        load(macro.id, evts)
      } catch { load(macro.id, []) }
      setSelectedIndex(null)
    }
    if (!open) reset()
  }, [macro, open, load, reset])

  if (!macro) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="p-0 flex flex-col overflow-hidden"
        style={{ width: '94vw', maxWidth: 1300, height: '90vh' }}
      >
        {/* ── Header bar ── */}
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line shrink-0 pr-12">
          <DialogTitle className="text-note font-semibold shrink-0">Edit macro</DialogTitle>
          <span className="text-small text-text-3 shrink-0 ml-1">
            {events.length} events · {dirty ? 'Unsaved changes' : 'Saved'}
          </span>
          <div className="flex-1" />
          <Button variant="ghost" size="sm" onClick={undo} title="Undo (Ctrl+Z)"><Undo2 className="w-3.5 h-3.5" /></Button>
          <Button variant="ghost" size="sm" onClick={redo} title="Redo (Ctrl+Shift+Z)"><Redo2 className="w-3.5 h-3.5" /></Button>
          <div className="w-px h-4 bg-press" />
          <DialogClose asChild><Button variant="ghost" size="sm">Cancel</Button></DialogClose>
          <Button size="sm" onClick={() => {
            onSave(macro.id, name, description, events, hotkey || null, useWindowAnchors)
            onOpenChange(false)
          }}>
            <Save className="w-3.5 h-3.5" /> Save
          </Button>
        </div>

        {/* ── Settings strip ── */}
        <div className="flex items-end gap-3 px-4 py-2.5 border-b border-line bg-hover shrink-0">
          <div style={{ flex: '2 1 0', minWidth: 0 }}>
            <Input label="Name" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div style={{ flex: '2 1 0', minWidth: 0 }}>
            <Input label="Description" value={description} onChange={e => setDescription(e.target.value)} />
          </div>
          <div style={{ flex: '1 0 150px' }}>
            <label className="text-small text-text-3 block mb-1.5">Hotkey</label>
            <HotkeyCapture value={hotkey} onChange={setHotkey} />
          </div>
          <div className="flex items-center gap-2 shrink-0 pb-0.5 whitespace-nowrap">
            <span className="text-small text-text-2">Window-anchored</span>
            <Switch checked={useWindowAnchors} onCheckedChange={setUseWindowAnchors} />
          </div>
        </div>

        {/* ── Main: timeline + detail panel ── */}
        <div className="flex-1 flex min-h-0">
          {/* Timeline – takes all remaining width */}
          <div className="flex-1 min-w-0 bg-over">
            <MacroTimeline onSelectIndex={setSelectedIndex} />
          </div>

          {/* Detail panel – fixed width sidebar */}
          <div className="w-72 shrink-0 border-l border-line flex flex-col min-h-0 overflow-hidden">
            {selectedIndex !== null
              ? <EventDetailPanel index={selectedIndex} />
              : (
                <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-7">
                  <MousePointerClick className="w-6 h-6 text-text-3 opacity-40" />
                  <p className="text-small text-text-3">Click an event on the timeline to edit its details.</p>
                </div>
              )
            }
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// MacrosPage
// ---------------------------------------------------------------------------

export default function MacrosPage() {
  const [macros, setMacros] = useState<Macro[]>([])
  const [search, setSearch] = useState('')
  const [playTarget, setPlayTarget] = useState<Macro | null>(null)
  const [editTarget, setEditTarget] = useState<Macro | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Macro | null>(null)
  const [recording, setRecording] = useState(false)
  const [recordName, setRecordName] = useState('')
  const [showRecordDialog, setShowRecordDialog] = useState(false)
  const [recordMode, setRecordMode] = useState<'precise' | 'minimal' | 'text-only' | 'no-moves'>('precise')
  const [recordWindowAnchors, setRecordWindowAnchors] = useState(true)

  const addToast = useUIStore((s) => s.addToast)
  const activeSession = useMacroPlaybackStore((s) => s.activeSession)
  const setActiveSession = useMacroPlaybackStore((s) => s.setActiveSession)

  const loadMacros = useCallback(async () => {
    try {
      const api = (window as Window & { api?: { macros?: { getAll?: () => Promise<unknown> } } }).api
      const data = await api?.macros?.getAll?.()
      if (Array.isArray(data)) setMacros(data as Macro[])
    } catch { /* ignore */ }
  }, [])

  useEffect(() => { loadMacros() }, [loadMacros])

  // Subscribe to session changes from main
  useEffect(() => {
    const api = (window as Window & {
      api?: { macros?: { onSessionChange?: (cb: (session: unknown) => void) => (() => void) } }
    }).api
    if (!api?.macros?.onSessionChange) return
    const unsub = api.macros.onSessionChange((session) => {
      setActiveSession(session as Parameters<typeof setActiveSession>[0])
    })
    return unsub
  }, [setActiveSession])

  // Subscribe to hotkey-play-macro events
  useEffect(() => {
    const api = (window as Window & {
      api?: { hotkey?: { onMacroPlay?: (cb: (macroId: string) => void) => (() => void) } }
    }).api
    if (!api?.hotkey?.onMacroPlay) return
    const unsub = api.hotkey.onMacroPlay((macroId) => {
      const macro = macros.find((m) => m.id === macroId)
      if (!macro) return
      void replayMacro(macro, { speed: 1, repeatCount: 1, delay: 0, dryRun: false, useWindowAnchors: macro.useWindowAnchors !== false })
    })
    return unsub
  }, [macros])

  const filtered = useMemo(() => {
    if (!search.trim()) return macros
    const q = search.toLowerCase()
    return macros.filter(m => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q))
  }, [macros, search])

  // --- Recording ---
  const recordStopRef = useRef<(() => void) | null>(null)
  const handleStartRecord = useCallback(async () => {
    if (!recordName.trim()) return
    const macroName = recordName.trim()
    const macroMode = recordMode
    const captureAnchors = recordWindowAnchors
    setShowRecordDialog(false)
    setRecording(true)

    try {
      const api = (window as Window & {
        api?: {
          recorder?: {
            start?: (opts?: { mode?: string; captureWindowAnchors?: boolean }) => Promise<void>
            stop?: () => Promise<unknown>
            showOverlay?: (html: string) => Promise<void>
            closeOverlay?: () => Promise<void>
            minimizeMain?: () => Promise<void>
            restoreMain?: () => Promise<void>
            onOverlayStop?: (cb: () => void) => () => void
          }
          macros?: { create?: (m: unknown) => Promise<void>; refreshHotkeys?: () => Promise<void> }
        }
      }).api

      await api?.recorder?.start?.({ mode: macroMode, captureWindowAnchors: captureAnchors })
      const startAt = Date.now()

      await api?.recorder?.minimizeMain?.()
      await api?.recorder?.showOverlay?.(buildRecorderOverlay())

      const finishRecording = async () => {
        recordStopRef.current?.()
        recordStopRef.current = null
        try {
          const result = await api?.recorder?.stop?.()
          await api?.recorder?.closeOverlay?.()
          await api?.recorder?.restoreMain?.()
          setRecording(false)

          const events = (result as unknown as Record<string, unknown>)?.rawEvents as RecorderEvent[] | undefined
          if (Array.isArray(events) && events.length > 0) {
            const now = new Date().toISOString()
            const duration = Date.now() - startAt
            const macro: Macro = {
              id: nanoid(10),
              name: macroName,
              description: '',
              eventsJson: JSON.stringify(events),
              eventCount: events.length,
              duration: Number.isFinite(duration) ? duration : 0,
              tags: '',
              hotkey: null,
              useWindowAnchors: captureAnchors,
              dangerousConfirmed: false,
              createdAt: now,
              updatedAt: now,
            }
            await api?.macros?.create?.(macro)
            await api?.macros?.refreshHotkeys?.()
            loadMacros()
            addToast({ title: 'Macro saved', description: `${events.length} events captured`, variant: 'success', duration: 3000 })
          } else {
            setRecording(false)
            addToast({ title: 'No events captured', variant: 'warning', duration: 3000 })
          }
        } catch (err) {
          console.error('Failed to save macro:', err)
          setRecording(false)
          addToast({ title: 'Recording failed', description: String((err as Error)?.message ?? err), variant: 'error', duration: 4000 })
        }
      }

      recordStopRef.current = api?.recorder?.onOverlayStop?.(() => { finishRecording() }) ?? null
    } catch (err) {
      console.error('Failed to start recording:', err)
      setRecording(false)
    }
  }, [recordName, recordMode, recordWindowAnchors, loadMacros, addToast])

  // --- Playback ---
  const replayMacro = useCallback(async (
    macro: Macro,
    opts: { speed: number; repeatCount: number; delay: number; csvRows?: Record<string, string>[]; dryRun: boolean; useWindowAnchors: boolean },
  ) => {
    let events: RecorderEvent[]
    try { events = JSON.parse(macro.eventsJson) } catch { return }
    if (!events.length) return

    const api = (window as Window & {
      api?: {
        recorder?: {
          replayEvent?: (evt: unknown, opts?: { useWindowAnchors?: boolean }) => Promise<void>
        }
        macros?: {
          startPlaybackSession?: (label: string) => Promise<void>
          endPlaybackSession?: () => Promise<void>
          isAborted?: () => Promise<boolean>
        }
      }
    }).api

    // Open a playback session so the StatusBar stop button + ESC panic work
    setActiveSession({ kind: 'playback', startedAt: Date.now(), label: macro.name })

    const replayOnce = async (evts: RecorderEvent[], row?: Record<string, string>, rowIndex?: number) => {
      let lastTs = evts[0].timestamp
      for (const evt of evts) {
        if ((await api?.macros?.isAborted?.()) === true) throw new Error('Aborted')
        const wait = Math.max(0, (evt.timestamp - lastTs) / opts.speed)
        if (wait > 0) await new Promise(r => setTimeout(r, wait))
        lastTs = evt.timestamp

        let bound: RecorderEvent = evt
        if (row && evt.type === 'type-text' && typeof evt.data.text === 'string') {
          bound = { ...evt, data: { ...evt.data, text: substituteTextClient(evt.data.text, row, rowIndex ?? 1) } }
        }

        if (!opts.dryRun) {
          try {
            await api?.recorder?.replayEvent?.(bound, { useWindowAnchors: opts.useWindowAnchors })
          } catch (err) {
            console.warn('Replay event failed:', evt.type, err)
          }
        }
      }
    }

    try {
      if (opts.csvRows && opts.csvRows.length > 0) {
        for (let i = 0; i < opts.csvRows.length; i++) {
          await replayOnce(events, opts.csvRows[i], i + 1)
          if (i < opts.csvRows.length - 1 && opts.delay > 0) {
            await new Promise(r => setTimeout(r, opts.delay))
          }
        }
      } else {
        for (let i = 0; i < opts.repeatCount; i++) {
          await replayOnce(events)
          if (i < opts.repeatCount - 1 && opts.delay > 0) {
            await new Promise(r => setTimeout(r, opts.delay))
          }
        }
      }
      addToast({ title: 'Macro complete', variant: 'success', duration: 2000 })
    } catch (err) {
      if ((err as Error).message === 'Aborted') {
        addToast({ title: 'Macro aborted', variant: 'warning', duration: 2000 })
      } else {
        addToast({ title: 'Macro failed', description: String((err as Error)?.message ?? err), variant: 'error', duration: 4000 })
      }
    } finally {
      setActiveSession(null)
    }
  }, [setActiveSession, addToast])

  const handlePlay = useCallback(async (
    macroId: string,
    opts: { speed: number; repeatCount: number; delay: number; csvRows?: Record<string, string>[]; dryRun: boolean; useWindowAnchors: boolean },
  ) => {
    const macro = macros.find(m => m.id === macroId)
    if (!macro) return
    await replayMacro(macro, opts)
  }, [macros, replayMacro])

  const handleSaveEdit = useCallback(async (id: string, name: string, description: string, events: RecorderEvent[], hotkey: string | null, useWindowAnchors: boolean) => {
    try {
      const api = (window as Window & {
        api?: { macros?: {
          update?: (id: string, updates: unknown) => Promise<void>
          refreshHotkeys?: () => Promise<void>
        } }
      }).api
      await api?.macros?.update?.(id, {
        name, description,
        eventsJson: JSON.stringify(events),
        eventCount: events.length,
        duration: events.length > 1 ? events[events.length - 1].timestamp - events[0].timestamp : 0,
        hotkey, useWindowAnchors,
        updatedAt: new Date().toISOString(),
      })
      await api?.macros?.refreshHotkeys?.()
      loadMacros()
      addToast({ title: 'Macro saved', variant: 'success', duration: 2000 })
    } catch (err) {
      addToast({ title: 'Save failed', description: String((err as Error)?.message ?? err), variant: 'error', duration: 4000 })
    }
  }, [loadMacros, addToast])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return
    try {
      const api = (window as Window & {
        api?: { macros?: { delete?: (id: string) => Promise<void>; refreshHotkeys?: () => Promise<void> } }
      }).api
      await api?.macros?.delete?.(deleteTarget.id)
      await api?.macros?.refreshHotkeys?.()
      setDeleteTarget(null)
      loadMacros()
    } catch { /* ignore */ }
  }, [deleteTarget, loadMacros])

  const handleDuplicate = useCallback(async (macro: Macro) => {
    const now = new Date().toISOString()
    const dup: Macro = { ...macro, id: nanoid(10), name: `${macro.name} (Copy)`, hotkey: null, createdAt: now, updatedAt: now }
    const api = (window as Window & { api?: { macros?: { create?: (m: unknown) => Promise<void> } } }).api
    await api?.macros?.create?.(dup)
    loadMacros()
  }, [loadMacros])

  const handleExport = useCallback(async (macro: Macro) => {
    try {
      const api = (window as Window & {
        api?: { dialog?: { saveFile?: (opts?: unknown) => Promise<string | null> }; fs?: { writeFile?: (p: string, c: string) => Promise<void> } }
      }).api
      const path = await api?.dialog?.saveFile?.({
        title: 'Export macro',
        defaultPath: `${macro.name.replace(/[^a-z0-9]/gi, '-')}.frostdeck-macro`,
        filters: [{ name: 'FrostDeck Macro', extensions: ['frostdeck-macro', 'launchdeck-macro', 'json'] }],
      })
      if (!path) return
      const payload = { format: 'frostdeck-macro', version: 1, macro: { ...macro } }
      await api?.fs?.writeFile?.(path, JSON.stringify(payload, null, 2))
      addToast({ title: 'Macro exported', description: path, variant: 'success', duration: 3000 })
    } catch (err) {
      addToast({ title: 'Export failed', description: String((err as Error)?.message ?? err), variant: 'error', duration: 4000 })
    }
  }, [addToast])

  return (
    <motion.div variants={pageTransition} initial="initial" animate="animate" exit="exit" className="flex flex-col h-full">
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex items-center justify-between">
        <div>
          <h1 className="text-hero">Macros</h1>
          <p className="text-note text-text-3 mt-0.5">
            Record, edit on a timeline, bind CSV data, trigger via hotkey
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeSession && (
            <Button variant="danger" size="sm" onClick={() => useMacroPlaybackStore.getState().abort()}>
              <Square className="w-3 h-3" /> Stop
            </Button>
          )}
          <Button size="sm" onClick={() => { setRecordName(''); setShowRecordDialog(true) }} disabled={recording || !!activeSession}>
            {recording
              ? <><Loader2 className="h-4 w-4 animate-spin" /> Recording...</>
              : <><Plus className="h-4 w-4" /> Record macro</>
            }
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-7 pb-6">
        {macros.length > 0 && (
          <div className="mb-4 max-w-sm">
            <Input placeholder="Search macros..." prefix={<Search className="h-4 w-4" />} value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        )}

        {filtered.length > 0 ? (
          <motion.div initial="initial" animate="animate" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map(macro => (
              <motion.div key={macro.id} variants={listItemVariants}>
                <GlassPanel variant="tile" className="rounded-control p-4 flex flex-col gap-3 h-full">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-note font-semibold text-text truncate">{macro.name}</h3>
                      {macro.description && <p className="text-small text-text-3 truncate">{macro.description}</p>}
                    </div>
                    <MousePointerClick className="w-4 h-4 text-accent shrink-0" />
                  </div>
                  <div className="flex items-center gap-3 text-small text-text-3 flex-wrap">
                    <span className="flex items-center gap-1"><Keyboard className="w-3 h-3" /> {macro.eventCount} steps</span>
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {formatDuration(macro.duration)}</span>
                    {macro.hotkey && (
                      <span className="flex items-center gap-1 text-accent">
                        <Zap className="w-3 h-3" /> {macro.hotkey}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 pt-1 border-t border-line flex-wrap">
                    <Button variant="ghost" size="icon-sm" onClick={() => setPlayTarget(macro)} title="Play">
                      <Play className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => setEditTarget(macro)} title="Edit">
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => handleDuplicate(macro)} title="Duplicate">
                      <Copy className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => handleExport(macro)} title="Export">
                      <Download className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => setDeleteTarget(macro)} title="Delete">
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </GlassPanel>
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <GlassPanel variant="tile" className="rounded-panel p-10 flex flex-col items-center justify-center text-center">
            <MousePointerClick className="fr-icon mb-3 text-text-2" />
            <h3 className="text-body font-semibold text-text mb-1">No macros yet</h3>
            <p className="text-note text-text-3 mb-4 max-w-md">
              Record mouse clicks, keyboard input, and screen actions. Edit on a scrubbable timeline,
              bind CSV data, trigger with a global hotkey, and replay at lightning speed.
            </p>
            <Button size="sm" onClick={() => { setRecordName(''); setShowRecordDialog(true) }}>
              <Plus className="h-4 w-4" /> Record your first macro
            </Button>
          </GlassPanel>
        )}
      </div>

      {/* Record dialog */}
      <Dialog open={showRecordDialog} onOpenChange={setShowRecordDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Record new macro</DialogTitle></DialogHeader>
          <div className="py-4 flex flex-col gap-3">
            <Input label="Macro name" placeholder="e.g. Login Flow, Form Fill" value={recordName} onChange={e => setRecordName(e.target.value)} autoFocus />

            <div className="flex flex-col gap-1.5">
              <label className="text-small text-text-3">Recording mode</label>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  ['precise', 'Precise', 'Everything'],
                  ['minimal', 'Minimal', 'No micro-moves'],
                  ['no-moves', 'No moves', 'Clicks + keys only'],
                  ['text-only', 'Text only', 'Keyboard only'],
                ] as const).map(([val, title, sub]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setRecordMode(val)}
                    className={`text-left px-2 py-1.5 rounded-small border transition-all ${
                      recordMode === val
                        ? 'bg-clear border-control'
                        : 'bg-hover border-edge'
                    }`}
                  >
                    <div className="text-small font-medium text-text">{title}</div>
                    <div className="text-small text-text-3">{sub}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-small bg-frost border border-edge">
              <div className="flex flex-col">
                <span className="text-small font-medium text-text-2">Capture window anchors</span>
                <span className="text-small text-text-3">Makes macro survive window moves / resizes</span>
              </div>
              <Switch checked={recordWindowAnchors} onCheckedChange={setRecordWindowAnchors} />
            </div>

            <div className="rounded-small border border-edge px-3 py-2">
              <p className="text-small text-text-2">
                Tip: Use {'{{name}}'}, {'{{email}}'} etc. in type-text steps to bind CSV data on playback.
                Press <kbd className="px-1 rounded-check bg-press">Esc</kbd> at any time during recording or playback to abort.
              </p>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost" size="sm">Cancel</Button></DialogClose>
            <Button size="sm" onClick={handleStartRecord} disabled={!recordName.trim()}>
              <Play className="w-3.5 h-3.5" /> Start recording
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete macro</DialogTitle></DialogHeader>
          <p className="text-note text-text-2 py-2">
            Delete <strong className="text-text">{deleteTarget?.name}</strong>? This cannot be undone.
          </p>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost" size="sm">Cancel</Button></DialogClose>
            <Button variant="danger-final" size="sm" onClick={handleDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PlayDialog open={!!playTarget} onOpenChange={open => { if (!open) setPlayTarget(null) }} macro={playTarget} onPlay={handlePlay} />
      <TimelineEditorDialog open={!!editTarget} onOpenChange={open => { if (!open) setEditTarget(null) }} macro={editTarget} onSave={handleSaveEdit} />
    </motion.div>
  )
}
