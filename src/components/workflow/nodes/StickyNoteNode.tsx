// ---------------------------------------------------------------------------
// FrostDeck  -  StickyNoteNode  (free-floating canvas annotation)
// ---------------------------------------------------------------------------

import { memo, useState, useCallback, useRef, useEffect, useMemo, type KeyboardEvent } from 'react'
import { type NodeProps, type Node, NodeResizer } from '@xyflow/react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { StickyNoteColor } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface StickyNoteData extends Record<string, unknown> {
  text: string
  noteColor: StickyNoteColor
  noteWidth: number
  noteHeight: number
}

export type StickyNoteRFNode = Node<StickyNoteData>

// ---------------------------------------------------------------------------
// Color palette
// ---------------------------------------------------------------------------

// The person picks one of these for a note. The note itself is a dark tint of it, so
// that notes stay quiet on the black canvas and their text is easy to read.
const colorSwatchMap: Record<StickyNoteColor, string> = {
  yellow: 'hsl(48 96% 70%)',
  blue: 'hsl(210 100% 70%)',
  green: 'hsl(142 60% 65%)',
  pink: 'hsl(330 80% 70%)',
  purple: 'hsl(270 70% 70%)',
}

function noteColors(color: StickyNoteColor): { bg: string; border: string; text: string } {
  const swatch = colorSwatchMap[color] ?? colorSwatchMap.yellow
  return {
    bg: `color-mix(in srgb, ${swatch} 12%, var(--fr-clear))`,
    border: `color-mix(in srgb, ${swatch} 50%, var(--fr-clear))`,
    text: 'var(--fr-text)',
  }
}

const colorOptions: StickyNoteColor[] = ['yellow', 'blue', 'green', 'pink', 'purple']

// ---------------------------------------------------------------------------
// Simple markdown renderer (bold, italic, code, headers)
// ---------------------------------------------------------------------------

function renderSimpleMarkdown(text: string): React.ReactNode[] {
  const lines = text.split('\n')
  return lines.map((line, lineIdx) => {
    // Headers
    const h3Match = line.match(/^### (.+)$/)
    if (h3Match) {
      return (
        <div key={lineIdx} className="text-note font-semibold mb-1 leading-tight">
          {renderInline(h3Match[1])}
        </div>
      )
    }
    const h2Match = line.match(/^## (.+)$/)
    if (h2Match) {
      return (
        <div key={lineIdx} className="text-body font-semibold mb-1 leading-tight">
          {renderInline(h2Match[1])}
        </div>
      )
    }
    const h1Match = line.match(/^# (.+)$/)
    if (h1Match) {
      return (
        <div key={lineIdx} className="text-title font-semibold mb-1 leading-tight">
          {renderInline(h1Match[1])}
        </div>
      )
    }

    // Empty line → line break
    if (line.trim() === '') {
      return <div key={lineIdx} className="h-2" />
    }

    return (
      <div key={lineIdx} className="leading-relaxed">
        {renderInline(line)}
      </div>
    )
  })
}

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = []
  // Match **bold**, *italic*, `code`
  const regex = /(\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    // Add text before this match
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    if (match[2]) {
      // Bold
      parts.push(<strong key={match.index}>{match[2]}</strong>)
    } else if (match[3]) {
      // Italic
      parts.push(<em key={match.index}>{match[3]}</em>)
    } else if (match[4]) {
      // Code
      parts.push(
        <code
          key={match.index}
          className="px-1 py-0.5 rounded-check text-[0.9em] bg-clear font-mono"
        >
          {match[4]}
        </code>
      )
    }
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts.length > 0 ? parts : [text]
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const MIN_WIDTH = 150
const MIN_HEIGHT = 100

function StickyNoteNodeInner({ id, data, selected }: NodeProps<StickyNoteRFNode>) {
  const [isEditing, setIsEditing] = useState(false)
  const [showColorPicker, setShowColorPicker] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const updateNode = useWorkflowStore((s) => s.updateNode)
  const deleteNode = useWorkflowStore((s) => s.deleteNode)

  const noteColor = (data.noteColor as StickyNoteColor) || 'yellow'
  const colors = noteColors(noteColor)
  const text = (data.text as string) || ''
  const noteWidth = (data.noteWidth as number) || 200
  const noteHeight = (data.noteHeight as number) || 150

  // Focus textarea when entering edit mode
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus()
      textareaRef.current.selectionStart = textareaRef.current.value.length
    }
  }, [isEditing])

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      setIsEditing(true)
    },
    [],
  )

  const handleBlur = useCallback(() => {
    setIsEditing(false)
  }, [])

  const handleTextChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      updateNode(id, {
        config: { text: e.target.value, noteColor, noteWidth, noteHeight },
      } as Record<string, unknown>)
    },
    [id, updateNode, noteColor, noteWidth, noteHeight],
  )

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      // Escape exits editing
      if (e.key === 'Escape') {
        setIsEditing(false)
      }
      // Stop propagation to prevent ReactFlow shortcuts
      e.stopPropagation()
    },
    [],
  )

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      deleteNode(id)
    },
    [id, deleteNode],
  )

  const handleColorChange = useCallback(
    (color: StickyNoteColor) => {
      updateNode(id, {
        config: { text, noteColor: color, noteWidth, noteHeight },
      } as Record<string, unknown>)
      setShowColorPicker(false)
    },
    [id, updateNode, text, noteWidth, noteHeight],
  )

  const toggleColorPicker = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      setShowColorPicker((prev) => !prev)
    },
    [],
  )

  // Handle resize via NodeResizer
  const handleResize = useCallback(
    (_event: unknown, params: { width: number; height: number }) => {
      updateNode(id, {
        config: { text, noteColor, noteWidth: params.width, noteHeight: params.height },
      } as Record<string, unknown>)
    },
    [id, updateNode, text, noteColor],
  )

  const renderedText = useMemo(() => renderSimpleMarkdown(text || 'Double-click to edit...'), [text])

  return (
    <div
      className={cn(
        'relative rounded-small overflow-visible transition-shadow duration-150',
        selected && 'ring-2 ring-control',
      )}
      style={{
        width: noteWidth,
        height: noteHeight,
        minWidth: MIN_WIDTH,
        minHeight: MIN_HEIGHT,
        backgroundColor: colors.bg,
        border: `1px solid ${colors.border}`,
        color: colors.text,
      }}
      onDoubleClick={handleDoubleClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false)
        setShowColorPicker(false)
      }}
    >
      {/* Node resizer (built-in ReactFlow) */}
      <NodeResizer
        minWidth={MIN_WIDTH}
        minHeight={MIN_HEIGHT}
        isVisible={selected || false}
        lineStyle={{ borderColor: colors.border }}
        handleStyle={{
          width: 8,
          height: 8,
          borderRadius: 2,
          backgroundColor: colors.border,
          borderColor: colors.border,
        }}
        onResize={handleResize}
      />

      {/* Delete button (top-right, visible on hover) */}
      {(isHovered || selected) && !isEditing && (
        <button
          className="absolute -top-2 -right-2 size-6 rounded-full flex items-center justify-center z-10 transition-colors"
          style={{
            backgroundColor: 'var(--fr-over)',
            border: `1px solid ${colors.border}`,
          }}
          onClick={handleDelete}
          onMouseDown={(e) => e.stopPropagation()}
          title="Delete sticky note"
        >
          <X className="w-3 h-3" style={{ color: colors.text }} />
        </button>
      )}

      {/* Color picker button (top-left, visible on hover) */}
      {(isHovered || selected) && !isEditing && (
        <div className="absolute -top-2 -left-2 z-10">
          <button
            className="size-6 rounded-full border-2 border-clear"
            style={{ backgroundColor: colorSwatchMap[noteColor] }}
            onClick={toggleColorPicker}
            onMouseDown={(e) => e.stopPropagation()}
            title="Change color"
          />
          {showColorPicker && (
            <div
              className="absolute top-6 left-0 flex gap-1 p-1.5 rounded-control border border-edge bg-over shadow-over z-20"

              onMouseDown={(e) => e.stopPropagation()}
            >
              {colorOptions.map((c) => (
                <button
                  key={c}
                  className={cn(
                    'w-5 h-5 rounded-full border-2 transition-transform',
                    c === noteColor ? 'border-control scale-110' : 'border-edge',
                  )}
                  style={{ backgroundColor: colorSwatchMap[c] }}
                  onClick={() => handleColorChange(c)}
                  title={c}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Content area */}
      <div className="w-full h-full p-3 overflow-auto">
        {isEditing ? (
          <textarea
            ref={textareaRef}
            className="w-full h-full bg-transparent border-none outline-none resize-none text-small font-sans"
            style={{ color: colors.text }}
            value={text}
            onChange={handleTextChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            onMouseDown={(e) => e.stopPropagation()}
            placeholder="Type your note here...

Supports **bold**, *italic*, `code`, and # headers"
          />
        ) : (
          <div
            className={cn(
              'text-small font-sans select-none',
              !text && 'opacity-50 italic',
            )}
          >
            {renderedText}
          </div>
        )}
      </div>
    </div>
  )
}

export const StickyNoteNode = memo(StickyNoteNodeInner)
