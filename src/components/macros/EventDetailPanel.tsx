// ---------------------------------------------------------------------------
// FrostDeck  -  Event Detail Panel (inline editor for a selected event)
// ---------------------------------------------------------------------------

import { useMemo, useState } from 'react'
import {
  Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Textarea, Button, Badge,
} from '@/components/ui'
import { Image as ImageIcon, Scissors, Copy, Trash2, MapPin, Camera } from 'lucide-react'
import { useMacroEditorStore } from '@/stores/macroEditorStore'
import { useUIStore } from '@/stores/uiStore'
import type { RecorderEvent } from '@/types/recorder-event'

interface Props {
  index: number
}

export function EventDetailPanel({ index }: Props) {
  const event = useMacroEditorStore((s) => s.events[index] as RecorderEvent | undefined)
  const updateEventData = useMacroEditorStore((s) => s.updateEventData)
  const updateEvent = useMacroEditorStore((s) => s.updateEvent)
  const duplicateEvent = useMacroEditorStore((s) => s.duplicateEvent)
  const deleteSelected = useMacroEditorStore((s) => s.deleteSelected)
  const trimBefore = useMacroEditorStore((s) => s.trimBefore)
  const trimAfter = useMacroEditorStore((s) => s.trimAfter)
  const addToast = useUIStore((s) => s.addToast)
  const [capturing, setCapturing] = useState(false)

  const hasAnchor = useMemo(() => Boolean(event?.windowAnchor), [event])
  const hasImage = useMemo(() => Boolean(event?.imageAnchor), [event])

  if (!event) {
    return (
      <div className="p-4 text-text-3 text-small">
        No event selected.
      </div>
    )
  }

  const num = (v: unknown, dflt = 0): number => {
    const n = Number(v)
    return Number.isFinite(n) ? n : dflt
  }

  return (
    <div className="flex flex-col gap-3 p-4 min-h-0 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h3 className="text-note font-semibold text-text">
          Event #{index + 1}
        </h3>
        <div className="flex gap-1">
          {hasAnchor && <Badge variant="info" className="text-small"><MapPin className="w-2.5 h-2.5 mr-0.5" />Window</Badge>}
          {hasImage && <Badge variant="warning" className="text-small"><ImageIcon className="w-2.5 h-2.5 mr-0.5" />Image</Badge>}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-small text-text-3">Type</label>
        <Select
          value={event.type}
          onValueChange={(v) => useMacroEditorStore.getState().updateEvent(index, { type: v as RecorderEvent['type'] })}
        >
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="click">Click</SelectItem>
            <SelectItem value="double-click">Double-click</SelectItem>
            <SelectItem value="right-click">Right-click</SelectItem>
            <SelectItem value="mouse-move">Mouse move</SelectItem>
            <SelectItem value="scroll">Scroll</SelectItem>
            <SelectItem value="type-text">Type text</SelectItem>
            <SelectItem value="key-press">Key press</SelectItem>
            <SelectItem value="run-macro">Run macro</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Coordinates for mouse-ish types */}
      {(['click', 'double-click', 'right-click', 'mouse-move'] as const).includes(event.type as never) && (
        <div className="grid grid-cols-2 gap-2">
          <Input label="X" type="number" value={String(event.data.x ?? 0)}
            onChange={(e) => updateEventData(index, { x: num(e.target.value) })} />
          <Input label="Y" type="number" value={String(event.data.y ?? 0)}
            onChange={(e) => updateEventData(index, { y: num(e.target.value) })} />
        </div>
      )}

      {/* Text for type-text */}
      {event.type === 'type-text' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-small text-text-3">Text (use {'{{column}}'} for CSV binding)</label>
          <Textarea
            value={String(event.data.text ?? '')}
            onChange={(e) => updateEventData(index, { text: e.target.value })}
            className="min-h-[80px] font-mono text-small"
          />
        </div>
      )}

      {/* Key for key-press */}
      {event.type === 'key-press' && (
        <Input
          label="Key combo (e.g. ctrl+shift+a)"
          value={String(event.data.key ?? '')}
          onChange={(e) => updateEventData(index, { key: e.target.value })}
        />
      )}

      {/* Scroll */}
      {event.type === 'scroll' && (
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-small text-text-3">Direction</label>
            <Select value={String(event.data.direction ?? 'down')} onValueChange={(v) => updateEventData(index, { direction: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="up">Up</SelectItem>
                <SelectItem value="down">Down</SelectItem>
                <SelectItem value="left">Left</SelectItem>
                <SelectItem value="right">Right</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Input label="Amount" type="number" value={String(event.data.amount ?? 3)}
            onChange={(e) => updateEventData(index, { amount: num(e.target.value, 3) })} />
        </div>
      )}

      {/* Timestamp */}
      <Input
        label="Timestamp (ms since epoch)"
        type="number"
        value={String(event.timestamp)}
        onChange={(e) => useMacroEditorStore.getState().updateEvent(index, { timestamp: num(e.target.value) })}
      />

      {/* Anchors info */}
      {event.windowAnchor && (
        <div className="rounded-small bg-frost border border-edge p-2 text-small">
          <div className="font-medium text-text-2 mb-1">Window anchor</div>
          <div className="text-text-3">
            <div>Process: <code>{event.windowAnchor.processName}</code></div>
            <div>Title: <code className="truncate inline-block max-w-[180px] align-middle">{event.windowAnchor.title}</code></div>
            <div>Client: ({event.windowAnchor.clientX}, {event.windowAnchor.clientY})</div>
          </div>
        </div>
      )}

      {event.imageAnchor && (
        <div className="rounded-small bg-frost border border-edge p-2 text-small">
          <div className="font-medium text-text-2 mb-1">Image anchor</div>
          <img
            src={`data:image/png;base64,${event.imageAnchor.base64}`}
            alt="anchor"
            width={event.imageAnchor.width}
            height={event.imageAnchor.height}
            style={{ maxWidth: 180, maxHeight: 120, borderRadius: 4 }}
          />
          <div className="text-text-3 mt-1">
            Threshold: {event.imageAnchor.matchThreshold.toFixed(2)} · Offset: ({event.imageAnchor.offsetX}, {event.imageAnchor.offsetY})
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-line">
        {['click', 'double-click', 'right-click'].includes(event.type) && (
          <Button variant="ghost" size="sm" disabled={capturing} onClick={async () => {
            setCapturing(true)
            try {
              const x = Number(event.data.x ?? 0)
              const y = Number(event.data.y ?? 0)
              const size = 100
              const api = (window as Window & { api?: { macros?: { captureRegion?: (x: number, y: number, w: number, h: number) => Promise<{ base64: string; width: number; height: number }> } } }).api
              const capture = await api?.macros?.captureRegion?.(x - size / 2, y - size / 2, size, size)
              if (capture) {
                updateEvent(index, {
                  imageAnchor: {
                    base64: capture.base64,
                    width: capture.width,
                    height: capture.height,
                    offsetX: Math.floor(capture.width / 2),
                    offsetY: Math.floor(capture.height / 2),
                    matchThreshold: 0.9,
                  },
                })
                addToast({ title: 'Image anchor captured', variant: 'success', duration: 2000 })
              }
            } catch (err) {
              addToast({ title: 'Anchor capture failed', description: String((err as Error)?.message ?? err), variant: 'error', duration: 3000 })
            } finally {
              setCapturing(false)
            }
          }}>
            <Camera className="w-3 h-3" /> {capturing ? 'Capturing…' : 'Anchor to image'}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={() => duplicateEvent(index)}>
          <Copy className="w-3 h-3" /> Duplicate
        </Button>
        <Button variant="ghost" size="sm" onClick={() => trimBefore(index)}>
          <Scissors className="w-3 h-3" /> Trim before
        </Button>
        <Button variant="ghost" size="sm" onClick={() => trimAfter(index)}>
          <Scissors className="w-3 h-3" /> Trim after
        </Button>
        <Button variant="danger" size="sm" onClick={() => {
          useMacroEditorStore.getState().select(index, false)
          deleteSelected()
        }}>
          <Trash2 className="w-3 h-3" /> Delete
        </Button>
      </div>
    </div>
  )
}
