// ---------------------------------------------------------------------------
// FrostDeck  -  Macro Timeline (stacked event list editor)
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useMacroEditorStore } from '@/stores/macroEditorStore'
import { useUIStore } from '@/stores/uiStore'
import { cn } from '@/lib/utils'
import {
  MousePointerClick, Keyboard, Timer, Move, Play, ArrowDownToLine,
  Image as ImageIcon, MapPin, GripVertical, Copy, Trash2, Plus, Combine,
} from 'lucide-react'
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator,
} from '@/components/ui'
import type { RecorderEvent } from '@/types/recorder-event'

interface TimelineProps {
  onSelectIndex?: (i: number) => void
}

const ADDABLE_TYPES: { type: RecorderEvent['type']; label: string }[] = [
  { type: 'click', label: 'Click' },
  { type: 'double-click', label: 'Double-click' },
  { type: 'right-click', label: 'Right-click' },
  { type: 'mouse-move', label: 'Mouse move' },
  { type: 'type-text', label: 'Type text' },
  { type: 'key-press', label: 'Key press' },
  { type: 'scroll', label: 'Scroll' },
]

function eventColor(type: RecorderEvent['type']): string {
  switch (type) {
    case 'click':
    case 'double-click':
    case 'right-click':
      return 'var(--fr-text-2)'
    case 'mouse-move': return 'var(--fr-text-2)'
    case 'scroll': return 'var(--fr-text-2)'
    case 'type-text': return 'var(--fr-text-2)'
    case 'key-press': return 'var(--fr-text-2)'
    case 'run-macro': return 'var(--fr-text-2)'
    default: return 'var(--fr-text-3)'
  }
}

function eventIcon(type: RecorderEvent['type']) {
  if (['click', 'double-click', 'right-click'].includes(type)) return MousePointerClick
  if (type === 'mouse-move') return Move
  if (type === 'scroll') return ArrowDownToLine
  if (type === 'type-text' || type === 'key-press') return Keyboard
  if (type === 'run-macro') return Play
  return Timer
}

function eventSummary(evt: RecorderEvent): string {
  switch (evt.type) {
    case 'click':
    case 'double-click':
    case 'right-click':
      return `(${evt.data.x}, ${evt.data.y})`
    case 'mouse-move':
      return `→ (${evt.data.x}, ${evt.data.y})`
    case 'scroll':
      return `${evt.data.direction} × ${evt.data.amount}`
    case 'type-text': {
      const t = String(evt.data.text ?? '')
      return `"${t.length > 80 ? t.slice(0, 80) + '…' : t}"`
    }
    case 'key-press':
      return String(evt.data.key ?? '')
    case 'run-macro':
      return `macro: ${String(evt.data.macroId ?? '')}`
    default:
      return ''
  }
}

function formatGap(ms: number): string {
  if (ms < 1000) return `+${ms}ms`
  if (ms < 60000) return `+${(ms / 1000).toFixed(1)}s`
  return `+${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`
}

export function MacroTimeline({ onSelectIndex }: TimelineProps) {
  const events = useMacroEditorStore((s) => s.events)
  const selection = useMacroEditorStore((s) => s.selection)
  const select = useMacroEditorStore((s) => s.select)
  const selectRange = useMacroEditorStore((s) => s.selectRange)
  const pushSnapshot = useMacroEditorStore((s) => s.pushSnapshot)
  const moveEvent = useMacroEditorStore((s) => s.moveEvent)
  const duplicateEvent = useMacroEditorStore((s) => s.duplicateEvent)
  const deleteSelected = useMacroEditorStore((s) => s.deleteSelected)
  const addEventAfter = useMacroEditorStore((s) => s.addEventAfter)
  const mergeSelected = useMacroEditorStore((s) => s.mergeSelected)
  const undo = useMacroEditorStore((s) => s.undo)
  const redo = useMacroEditorStore((s) => s.redo)
  const addToast = useUIStore((s) => s.addToast)

  const lastClickedIndex = useRef<number | null>(null)

  const selectedCount = selection.size
  const canMerge = selectedCount >= 2

  const handleAdd = useCallback((type: RecorderEvent['type']) => {
    // Insert after the highest-index selected row, or at end
    let afterIdx: number | null = null
    if (selection.size > 0) afterIdx = Math.max(...selection)
    const newIdx = addEventAfter(afterIdx, type)
    onSelectIndex?.(newIdx)
  }, [selection, addEventAfter, onSelectIndex])

  const handleMerge = useCallback(() => {
    const result = mergeSelected()
    if (!result.ok) {
      addToast({ title: 'Cannot merge', description: result.reason, variant: 'warning', duration: 3000 })
    } else {
      addToast({ title: 'Events merged', variant: 'success', duration: 2000 })
    }
  }, [mergeSelected, addToast])

  const totalDuration = useMemo(() => {
    if (events.length < 2) return 0
    return events[events.length - 1].timestamp - events[0].timestamp
  }, [events])

  // Ctrl+Z / Ctrl+Shift+Z for undo/redo at the list level
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const meta = e.metaKey || e.ctrlKey
      if (!meta) return
      if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
      else if ((e.key === 'z' && e.shiftKey) || e.key === 'y') { e.preventDefault(); redo() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [undo, redo])

  const handleRowClick = useCallback((e: React.MouseEvent, index: number) => {
    if (e.shiftKey && lastClickedIndex.current !== null) {
      selectRange(lastClickedIndex.current, index)
    } else {
      select(index, e.ctrlKey || e.metaKey)
      lastClickedIndex.current = index
    }
    onSelectIndex?.(index)
  }, [select, selectRange, onSelectIndex])

  const handleDelete = useCallback((index: number) => {
    // select only this row, then delete
    select(index, false)
    deleteSelected()
  }, [select, deleteSelected])

  // Drag-to-reorder
  const dragIndex = useRef<number | null>(null)
  const dragOverIndex = useRef<number | null>(null)

  const onDragStart = useCallback((e: React.DragEvent, index: number) => {
    dragIndex.current = index
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(index))
  }, [])

  const onDragOver = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    dragOverIndex.current = index
  }, [])

  const onDrop = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault()
    const from = dragIndex.current
    if (from === null || from === index) return
    pushSnapshot()
    moveEvent(from, index)
    dragIndex.current = null
    dragOverIndex.current = null
  }, [moveEvent, pushSnapshot])

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-line shrink-0">
        <span className="text-small text-text-3">
          {events.length} events · {Math.round(totalDuration)}ms
        </span>
        {selectedCount > 0 && (
          <span className="text-small text-accent font-medium">
            · {selectedCount} selected
          </span>
        )}
        <div className="flex-1" />

        {/* Merge selected */}
        <button
          type="button"
          disabled={!canMerge}
          onClick={handleMerge}
          className={cn(
            'flex items-center gap-1 px-2 py-1 rounded-check text-small font-medium',
            canMerge
              ? 'bg-hover hover:bg-hover text-text'
              : 'text-text-3 opacity-40 cursor-not-allowed',
          )}
          title={canMerge ? 'Merge selected text / key events' : 'Select 2+ adjacent text events to merge'}
        >
          <Combine className="w-3 h-3" />
          Merge
        </button>

        {/* Add event */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-1 px-2 py-1 rounded-check text-small font-medium bg-accent hover:bg-accent-hover text-on-accent"
              title="Insert a new event after the selection"
            >
              <Plus className="w-3 h-3" />
              Add step
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuLabel>Insert event</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {ADDABLE_TYPES.map(({ type, label }) => {
              const Icon = eventIcon(type)
              return (
                <DropdownMenuItem key={type} onSelect={() => handleAdd(type)}>
                  <Icon className="size-[15px] shrink-0" style={{ color: eventColor(type) }} />
                  {label}
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Empty state */}
      {events.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 text-small text-text-3">
          <span>No events yet. Click <b>+ Add step</b> to begin.</span>
        </div>
      ) : (
      /* Scrollable list */
      <div
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: 'thin', scrollbarColor: 'color-mix(in srgb, var(--fr-text) 20%, transparent) transparent' }}
      >
        {events.map((evt, i) => {
          const Icon = eventIcon(evt.type)
          const isSelected = selection.has(i)
          const color = eventColor(evt.type)
          const gap = i > 0 ? evt.timestamp - events[i - 1].timestamp : 0
          return (
            <div
              key={i}
              className={cn(
                'group relative flex items-center gap-2 pl-2 pr-3 py-2 border-b border-line cursor-pointer select-none transition-colors',
                isSelected
                  ? 'bg-clear'
                  : 'hover:bg-hover',
              )}
              onClick={(e) => handleRowClick(e, i)}
              onDragOver={(e) => onDragOver(e, i)}
              onDrop={(e) => onDrop(e, i)}
            >
              {/* Drag handle */}
              <div
                draggable
                onDragStart={(e) => onDragStart(e, i)}
                className="opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing text-text-3 pl-1"
                title="Drag to reorder"
                onClick={(e) => e.stopPropagation()}
              >
                <GripVertical className="w-3.5 h-3.5" />
              </div>

              {/* Index */}
              <span className="text-small text-text-3 tabular-nums font-medium w-7 shrink-0">
                #{i + 1}
              </span>

              {/* Icon + type */}
              <div className="flex items-center gap-1.5 shrink-0 w-[100px]">
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color }} />
                <span className="text-small font-medium text-text-2 truncate">
                  {evt.type}
                </span>
              </div>

              {/* Summary (takes remaining space) */}
              <div className="flex-1 min-w-0 text-small text-text-2 truncate font-mono">
                {eventSummary(evt)}
              </div>

              {/* Anchor badges */}
              <div className="flex items-center gap-1 shrink-0">
                {evt.windowAnchor && (
                  <span title={`Window: ${evt.windowAnchor.processName}`}>
                    <MapPin className="w-3 h-3 text-text-2" />
                  </span>
                )}
                {evt.imageAnchor && (
                  <span title="Image-anchored">
                    <ImageIcon className="w-3 h-3 text-warn" />
                  </span>
                )}
              </div>

              {/* Delay */}
              <span className="text-small text-text-3 tabular-nums shrink-0 min-w-[56px] text-right">
                {i === 0 ? '-' : formatGap(gap)}
              </span>

              {/* Quick actions (visible on hover) */}
              <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  className="p-1 rounded-check hover:bg-hover text-text-3 hover:text-text"
                  onClick={(e) => { e.stopPropagation(); duplicateEvent(i) }}
                  title="Duplicate"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  className="p-1 rounded-check hover:bg-hover text-text-3 hover:text-danger"
                  onClick={(e) => { e.stopPropagation(); handleDelete(i) }}
                  title="Delete"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          )
        })}
      </div>
      )}
    </div>
  )
}
