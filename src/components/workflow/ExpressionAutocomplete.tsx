import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEventHandler,
  type KeyboardEventHandler,
  type RefObject,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/utils'
import { nodeDefinitions, type NodeDefinition } from '@/constants/node-definitions'
import { builtInVariables, useVariableStore } from '@/stores/variableStore'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { WorkflowVariable } from '@/types/workflow.types'

export interface ExpressionSuggestion {
  insert: string
  label: string
  description: string
  kind: 'built-in' | 'workflow-variable' | 'global-variable' | 'node-output'
}

type ExpressionFieldElement = HTMLInputElement | HTMLTextAreaElement

const definitionMap = new Map<string, NodeDefinition>(
  nodeDefinitions.map((definition) => [definition.type, definition])
)

const kindColors: Record<ExpressionSuggestion['kind'], string> = {
  'built-in': 'text-text-2',
  'workflow-variable': 'text-text-2',
  'global-variable': 'text-text-2',
  'node-output': 'text-text-2',
}

const kindLabels: Record<ExpressionSuggestion['kind'], string> = {
  'built-in': 'text-text-2',
  'workflow-variable': 'workflow',
  'global-variable': 'global',
  'node-output': 'node',
}

function highlightMatch(text: string, query: string): ReactNode {
  if (!query) return text

  const lowerText = text.toLowerCase()
  const lowerQuery = query.toLowerCase()
  const matchIndex = lowerText.indexOf(lowerQuery)

  if (matchIndex === -1) return text

  return (
    <>
      {text.slice(0, matchIndex)}
      <span className="text-accent font-semibold">
        {text.slice(matchIndex, matchIndex + query.length)}
      </span>
      {text.slice(matchIndex + query.length)}
    </>
  )
}

function setNativeFieldValue(field: ExpressionFieldElement, value: string) {
  const prototype =
    field instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype

  const nativeSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set

  if (nativeSetter) {
    nativeSetter.call(field, value)
    return
  }

  field.value = value
}

function rankSuggestion(suggestion: ExpressionSuggestion, query: string): number {
  if (!query) {
    const priority = {
      'built-in': 0,
      'workflow-variable': 1,
      'node-output': 2,
      'global-variable': 3,
    }[suggestion.kind]

    return priority * 1000 + suggestion.label.localeCompare(suggestion.insert)
  }

  const normalized = query.toLowerCase().trim()
  const label = suggestion.label.toLowerCase()
  const insert = suggestion.insert.toLowerCase()
  const description = suggestion.description.toLowerCase()

  let score = 50
  if (label.startsWith(normalized)) score = 0
  else if (insert.startsWith(normalized)) score = 1
  else if (label.includes(normalized)) score = 2
  else if (insert.includes(normalized)) score = 3
  else if (description.includes(normalized)) score = 4

  const priority = {
    'built-in': 0,
    'workflow-variable': 1,
    'node-output': 2,
    'global-variable': 3,
  }[suggestion.kind]

  return score * 10 + priority
}

interface UseExpressionAutocompleteOptions<T extends ExpressionFieldElement> {
  fieldRef: RefObject<T | null>
  onChange?: ChangeEventHandler<T>
  onKeyDown?: KeyboardEventHandler<T>
  onValueChange?: (value: string) => void
}

export function useExpressionAutocomplete<T extends ExpressionFieldElement>({
  fieldRef,
  onChange,
  onKeyDown,
  onValueChange,
}: UseExpressionAutocompleteOptions<T>) {
  const dropdownRef = useRef<HTMLDivElement>(null)
  const triggerPosRef = useRef(-1)

  const [showDropdown, setShowDropdown] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [filterText, setFilterText] = useState('')

  const globalVariables = useVariableStore((state) => state.variables)
  const workflowVariables = useWorkflowStore((state) => state.workflow?.variables ?? [])
  const workflowNodes = useWorkflowStore((state) => state.workflow?.nodes ?? [])

  const suggestions = useMemo<ExpressionSuggestion[]>(() => {
    const nextSuggestions: ExpressionSuggestion[] = []

    for (const variable of builtInVariables) {
      nextSuggestions.push({
        insert: variable.name,
        label: variable.name.replace(/^\{\{|\}\}$/g, ''),
        description: variable.description,
        kind: 'built-in',
      })
    }

    for (const variable of globalVariables) {
      nextSuggestions.push({
        insert: `{{${variable.name}}}`,
        label: variable.name,
        description: variable.description || `${variable.type} variable`,
        kind: 'global-variable',
      })
    }

    for (const variable of workflowVariables) {
      const workflowVariable = variable as WorkflowVariable
      nextSuggestions.push({
        insert: `{{${workflowVariable.name}}}`,
        label: workflowVariable.name,
        description: workflowVariable.description || `${workflowVariable.type} variable`,
        kind: 'workflow-variable',
      })
    }

    for (const node of workflowNodes) {
      const definition = definitionMap.get(node.type)
      if (!definition?.outputSchema) continue

      for (const outputField of definition.outputSchema) {
        nextSuggestions.push({
          insert: `{{${node.id}.${outputField.key}}}`,
          label: `${node.label}.${outputField.key}`,
          description: outputField.description,
          kind: 'node-output',
        })
      }
    }

    return nextSuggestions
  }, [globalVariables, workflowVariables, workflowNodes])

  const filteredSuggestions = useMemo(() => {
    const query = filterText.trim().toLowerCase()
    const ranked = suggestions
      .filter((suggestion) => {
        if (!query) return true
        return (
          suggestion.label.toLowerCase().includes(query) ||
          suggestion.description.toLowerCase().includes(query) ||
          suggestion.insert.toLowerCase().includes(query)
        )
      })
      .sort((a, b) => rankSuggestion(a, query) - rankSuggestion(b, query))

    return ranked
  }, [filterText, suggestions])

  useEffect(() => {
    setActiveIndex((currentIndex) =>
      Math.min(currentIndex, Math.max(filteredSuggestions.length - 1, 0))
    )
  }, [filteredSuggestions.length])

  useEffect(() => {
    if (!showDropdown || !dropdownRef.current) return

    const activeSuggestion = dropdownRef.current.querySelector('[data-active="true"]')
    if (activeSuggestion instanceof HTMLElement) {
      activeSuggestion.scrollIntoView({ block: 'nearest' })
    }
  }, [activeIndex, showDropdown])

  const handleChange = useCallback<ChangeEventHandler<T>>(
    (event) => {
      const value = event.target.value
      const cursorPosition = event.target.selectionStart ?? value.length

      onChange?.(event)
      onValueChange?.(value)

      const textBeforeCursor = value.slice(0, cursorPosition)
      const lastOpen = textBeforeCursor.lastIndexOf('{{')

      if (lastOpen !== -1) {
        const between = textBeforeCursor.slice(lastOpen + 2)
        if (!between.includes('}}')) {
          triggerPosRef.current = lastOpen
          setFilterText(between)
          setShowDropdown(true)
          setActiveIndex(0)
          return
        }
      }

      triggerPosRef.current = -1
      setFilterText('')
      setShowDropdown(false)
    },
    [onChange, onValueChange]
  )

  const insertSuggestion = useCallback(
    (suggestion: ExpressionSuggestion) => {
      const field = fieldRef.current
      if (!field) return

      const start = triggerPosRef.current
      if (start === -1) return

      const value = field.value
      const cursorPosition = field.selectionStart ?? value.length
      const nextValue =
        value.slice(0, start) + suggestion.insert + value.slice(cursorPosition)

      setNativeFieldValue(field, nextValue)
      field.dispatchEvent(new Event('input', { bubbles: true }))

      const nextCursorPosition = start + suggestion.insert.length
      requestAnimationFrame(() => {
        field.setSelectionRange(nextCursorPosition, nextCursorPosition)
        field.focus()
      })

      triggerPosRef.current = -1
      setFilterText('')
      setShowDropdown(false)
    },
    [fieldRef]
  )

  const handleKeyDown = useCallback<KeyboardEventHandler<T>>(
    (event) => {
      if (!showDropdown || filteredSuggestions.length === 0) {
        onKeyDown?.(event)
        return
      }

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault()
          setActiveIndex(
            (currentIndex) => (currentIndex + 1) % filteredSuggestions.length
          )
          return
        case 'ArrowUp':
          event.preventDefault()
          setActiveIndex(
            (currentIndex) =>
              (currentIndex - 1 + filteredSuggestions.length) %
              filteredSuggestions.length
          )
          return
        case 'Enter':
        case 'Tab':
          event.preventDefault()
          insertSuggestion(filteredSuggestions[activeIndex])
          return
        case 'Escape':
          event.preventDefault()
          setShowDropdown(false)
          return
        default:
          onKeyDown?.(event)
      }
    },
    [
      activeIndex,
      filteredSuggestions,
      insertSuggestion,
      onKeyDown,
      showDropdown,
    ]
  )

  useEffect(() => {
    if (!showDropdown) return

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node

      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        fieldRef.current &&
        !fieldRef.current.contains(target)
      ) {
        setShowDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [fieldRef, showDropdown])

  return {
    activeIndex,
    dropdownRef,
    filterText,
    filteredSuggestions,
    handleChange,
    handleKeyDown,
    insertSuggestion,
    setActiveIndex,
    showDropdown,
  }
}

interface ExpressionAutocompleteMenuProps {
  activeIndex: number
  dropdownRef: RefObject<HTMLDivElement>
  filterText: string
  onSelect: (suggestion: ExpressionSuggestion) => void
  setActiveIndex: (index: number) => void
  showDropdown: boolean
  suggestions: ExpressionSuggestion[]
}

export function ExpressionAutocompleteMenu({
  activeIndex,
  dropdownRef,
  filterText,
  onSelect,
  setActiveIndex,
  showDropdown,
  suggestions,
}: ExpressionAutocompleteMenuProps) {
  if (!showDropdown) return null

  if (suggestions.length === 0) {
    return (
      <div
        ref={dropdownRef}
        className="absolute left-0 right-0 top-full z-50 mt-1 rounded-control border border-edge bg-over px-3 py-4 text-center"
      >
        <span className="text-note text-text-3">
          No matching suggestions
        </span>
      </div>
    )
  }

  return (
    <div
      ref={dropdownRef}
      className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-control border border-edge bg-over"
      role="listbox"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <span className="text-small font-semibold text-text-3">
          Suggestions
        </span>
        <span className="text-small text-text-3">
          {filterText ? `Filtered by "${filterText}"` : 'Type to refine'}
        </span>
      </div>
      {suggestions.map((suggestion, index) => (
        <div
          key={`${suggestion.kind}:${suggestion.insert}`}
          aria-selected={index === activeIndex}
          className={cn(
            'flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors duration-120',
            index === activeIndex
              ? 'bg-clear'
              : 'hover:bg-hover'
          )}
          data-active={index === activeIndex}
          role="option"
          onMouseDown={(event) => {
            event.preventDefault()
            onSelect(suggestion)
          }}
          onMouseEnter={() => setActiveIndex(index)}
        >
          <span
            className={cn(
              'shrink-0 rounded-small px-1.5 py-0.5 text-small font-medium',
              kindColors[suggestion.kind]
            )}
          >
            {kindLabels[suggestion.kind]}
          </span>

          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-note text-text">
              {highlightMatch(suggestion.label, filterText)}
            </span>
            <span className="truncate text-small text-text-3">
              {suggestion.description}
            </span>
          </div>

          <span className="shrink-0 font-mono text-small text-text-3">
            {suggestion.insert}
          </span>
        </div>
      ))}
    </div>
  )
}
