// ---------------------------------------------------------------------------
// FrostDeck  -  Multi-Action Tile Editor
// ---------------------------------------------------------------------------

import { useCallback } from 'react'
import { nanoid } from 'nanoid'
import { Plus, Trash2, GripVertical, ChevronUp, ChevronDown } from 'lucide-react'
import type { TileType } from '@/types'
import {
  Button,
  Input,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MultiActionItem {
  id: string
  type: TileType
  target: string
  delay: number
  errorHandling: 'continue' | 'stop'
  config: Record<string, unknown>
}

const ACTION_TYPES: { value: TileType; label: string }[] = [
  { value: 'web-link', label: 'Web link' },
  { value: 'program', label: 'Program' },
  { value: 'script', label: 'Script' },
  { value: 'folder', label: 'Folder' },
  { value: 'file', label: 'File' },
  { value: 'system-action', label: 'System action' },
  { value: 'cli-command', label: 'CLI command' },
  { value: 'api-endpoint', label: 'API endpoint' },
  { value: 'snippet', label: 'Snippet' },
]

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface MultiActionEditorProps {
  actions: MultiActionItem[]
  onChange: (actions: MultiActionItem[]) => void
}

export function MultiActionEditor({ actions, onChange }: MultiActionEditorProps) {
  const addAction = useCallback(() => {
    onChange([
      ...actions,
      {
        id: nanoid(8),
        type: 'web-link',
        target: '',
        delay: 0,
        errorHandling: 'continue',
        config: {},
      },
    ])
  }, [actions, onChange])

  const removeAction = useCallback(
    (id: string) => {
      onChange(actions.filter((a) => a.id !== id))
    },
    [actions, onChange]
  )

  const updateAction = useCallback(
    (id: string, updates: Partial<MultiActionItem>) => {
      onChange(
        actions.map((a) =>
          a.id === id ? { ...a, ...updates } : a
        )
      )
    },
    [actions, onChange]
  )

  const moveAction = useCallback(
    (index: number, direction: -1 | 1) => {
      const newIndex = index + direction
      if (newIndex < 0 || newIndex >= actions.length) return
      const copy = [...actions]
      const [item] = copy.splice(index, 1)
      copy.splice(newIndex, 0, item)
      onChange(copy)
    },
    [actions, onChange]
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <label className="text-note font-medium text-text-2">
          Action sequence
        </label>
        <span className="text-small text-text-3">
          {actions.length} action{actions.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Action list */}
      <div className="flex flex-col gap-2 max-h-[280px] overflow-y-auto">
        {actions.map((action, index) => (
          <div
            key={action.id}
            className={cn(
              'flex flex-col gap-2 p-3 rounded-control',
              'bg-frost',
              'border border-edge'
            )}
          >
            {/* Header row */}
            <div className="flex items-center gap-2">
              <GripVertical
                size={14}
                className="text-text-3 shrink-0 cursor-grab"
              />
              <span className="text-small font-medium text-text-3 w-5 shrink-0">
                {index + 1}.
              </span>
              <Select
                value={action.type}
                onValueChange={(v) => updateAction(action.id, { type: v as TileType })}
              >
                <SelectTrigger className="flex-1 h-7 text-small">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTION_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => moveAction(index, -1)}
                  disabled={index === 0}
                  className="p-0.5 rounded-check hover:bg-hover disabled:opacity-30"
                >
                  <ChevronUp size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => moveAction(index, 1)}
                  disabled={index === actions.length - 1}
                  className="p-0.5 rounded-check hover:bg-hover disabled:opacity-30"
                >
                  <ChevronDown size={12} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => removeAction(action.id)}
                className="p-1 rounded-check text-danger hover:bg-hover"
              >
                <Trash2 size={12} />
              </button>
            </div>

            {/* Target */}
            <Input
              placeholder={
                action.type === 'web-link'
                  ? 'https://...'
                  : action.type === 'cli-command'
                    ? 'command to run'
                    : 'Target path or URL'
              }
              value={action.target}
              onChange={(e) =>
                updateAction(action.id, {
                  target: e.target.value,
                  config: { ...action.config, target: e.target.value },
                })
              }
              className="h-7 text-small"
            />

            {/* Delay & Error Handling */}
            <div className="flex gap-2">
              <div className="flex-1">
                <Input
                  placeholder="Delay (ms)"
                  type="number"
                  value={action.delay === 0 ? '' : String(action.delay)}
                  onChange={(e) =>
                    updateAction(action.id, { delay: parseInt(e.target.value, 10) || 0 })
                  }
                  className="h-7 text-small"
                />
              </div>
              <Select
                value={action.errorHandling}
                onValueChange={(v) =>
                  updateAction(action.id, { errorHandling: v as 'continue' | 'stop' })
                }
              >
                <SelectTrigger className="w-28 h-7 text-small">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="continue">Continue</SelectItem>
                  <SelectItem value="stop">Stop</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        ))}
      </div>

      {/* Add button */}
      <Button variant="secondary" size="sm" type="button" onClick={addAction} className="w-full">
        <Plus className="w-3.5 h-3.5" />
        Add action
      </Button>

      {/* Preview */}
      {actions.length > 0 && (
        <div className="text-small text-text-3 p-2 rounded-control bg-frost">
          <span className="font-medium">Sequence:</span>{' '}
          {actions.map((a, i) => (
            <span key={a.id}>
              {a.type}
              {a.delay > 0 && ` (+${a.delay}ms)`}
              {i < actions.length - 1 && ' -> '}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
