// ---------------------------------------------------------------------------
// FrostDeck  -  QuickAddMenu  (spotlight/command-palette for adding nodes)
// Appears on canvas double-click. Search, browse, arrow-key navigate, Enter to add.
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search } from 'lucide-react'
import * as icons from 'lucide-react'
import { cn } from '@/lib/utils'
import { durations, easings } from '@/design-system/animations'
import { getCategoryColor, categoryNames, type CategoryName } from '@/design-system/colors'
import { nodeDefinitions, type NodeDefinition } from '@/constants/node-definitions'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface QuickAddMenuProps {
  position: { x: number; y: number }
  onSelect: (nodeType: string, position: { x: number; y: number }) => void
  onClose: () => void
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getLucideIcon(name: string): icons.LucideIcon | null {
  const icon = (icons as Record<string, unknown>)[name]
  if (typeof icon === 'object' && icon !== null) {
    return icon as icons.LucideIcon
  }
  return null
}

// ---------------------------------------------------------------------------
// Fuzzy search
// ---------------------------------------------------------------------------

function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase()
  const t = text.toLowerCase()
  if (t === q) return 100
  if (t.startsWith(q)) return 80
  if (t.includes(q)) return 60
  // Check if all query chars appear in order in text
  let qi = 0
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++
  }
  return qi === q.length ? 30 : 0
}

function scoreNode(query: string, def: NodeDefinition): number {
  const labelScore = fuzzyScore(query, def.label)
  const typeScore = fuzzyScore(query, def.type)
  const descScore = fuzzyScore(query, def.description ?? '')
  return Math.max(labelScore, typeScore, Math.round(descScore * 0.7))
}

const categoryLabels: Record<CategoryName, string> = {
  trigger: 'Triggers',
  mouse: 'Mouse',
  keyboard: 'Keyboard',
  timing: 'Timing',
  'flow-control': 'Flow Control',
  system: 'System',
  data: 'Data',
  network: 'Network',
  file: 'File',
  output: 'Output',
  annotation: 'Annotation',
  integrations: 'Integrations',
}

// Group definitions by category
const definitionsByCategory = new Map<CategoryName, NodeDefinition[]>()
for (const cat of categoryNames) {
  definitionsByCategory.set(
    cat,
    nodeDefinitions.filter((d) => d.category === cat),
  )
}

// ---------------------------------------------------------------------------
// Recently-used tracking (localStorage-backed, shared with NodePalette)
// ---------------------------------------------------------------------------

const RECENT_NODES_KEY = 'frostdeck:recently-used-nodes'
const MAX_RECENT = 5

function getRecentNodeTypes(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_NODES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed.slice(0, MAX_RECENT)
  } catch {
    // ignore
  }
  return []
}

function saveRecentNodeType(nodeType: string): void {
  try {
    const current = getRecentNodeTypes()
    const updated = [nodeType, ...current.filter((t) => t !== nodeType)].slice(0, MAX_RECENT)
    localStorage.setItem(RECENT_NODES_KEY, JSON.stringify(updated))
  } catch {
    // ignore
  }
}

function getRecentDefinitions(): NodeDefinition[] {
  return getRecentNodeTypes()
    .map((t) => nodeDefinitions.find((d) => d.type === t))
    .filter((d): d is NodeDefinition => d !== undefined)
}

// ---------------------------------------------------------------------------
// Build a flat list of items for keyboard navigation
// ---------------------------------------------------------------------------

interface FlatItem {
  kind: 'header'
  label: string
  category?: CategoryName
}

interface FlatNodeItem {
  kind: 'node'
  definition: NodeDefinition
}

type ListItem = FlatItem | FlatNodeItem

function buildDefaultList(): ListItem[] {
  const items: ListItem[] = []
  const recent = getRecentDefinitions()

  if (recent.length > 0) {
    items.push({ kind: 'header', label: 'Recently used' })
    for (const def of recent) {
      items.push({ kind: 'node', definition: def })
    }
  }

  for (const cat of categoryNames) {
    const defs = definitionsByCategory.get(cat)
    if (!defs || defs.length === 0) continue
    items.push({ kind: 'header', label: categoryLabels[cat], category: cat })
    for (const def of defs) {
      items.push({ kind: 'node', definition: def })
    }
  }

  return items
}

function buildSearchList(query: string): ListItem[] {
  const results = nodeDefinitions
    .map((def) => ({ def, score: scoreNode(query, def) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.def)
  return results.map((def) => ({ kind: 'node' as const, definition: def }))
}

// ---------------------------------------------------------------------------
// QuickAddMenu
// ---------------------------------------------------------------------------

export function QuickAddMenu({ position, onSelect, onClose }: QuickAddMenuProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Build item list
  const items = useMemo(() => {
    if (searchQuery.trim()) {
      return buildSearchList(searchQuery)
    }
    return buildDefaultList()
  }, [searchQuery])

  // Compute only-node indices for keyboard navigation
  const nodeIndices = useMemo(
    () => items.reduce<number[]>((acc, item, i) => {
      if (item.kind === 'node') acc.push(i)
      return acc
    }, []),
    [items],
  )

  // Reset active index when list changes
  useEffect(() => {
    setActiveIndex(0)
  }, [searchQuery])

  // Auto-focus input
  useEffect(() => {
    // Small delay to let the animation start so focus isn't lost
    const timer = setTimeout(() => inputRef.current?.focus(), 30)
    return () => clearTimeout(timer)
  }, [])

  // Close on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  // Close on Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [onClose])

  // Select a node
  const handleSelect = useCallback(
    (definition: NodeDefinition) => {
      saveRecentNodeType(definition.type)
      onSelect(definition.type, position)
    },
    [onSelect, position],
  )

  // Keyboard navigation inside the input
  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((prev) => {
          const currentNodePos = nodeIndices.indexOf(items[prev]?.kind === 'node' ? getNodeItemIndex(prev) : -1)
          const nextPos = currentNodePos < nodeIndices.length - 1 ? currentNodePos + 1 : 0
          return nodeIndices[nextPos] ?? 0
        })
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((prev) => {
          const currentNodePos = nodeIndices.indexOf(items[prev]?.kind === 'node' ? getNodeItemIndex(prev) : -1)
          const prevPos = currentNodePos > 0 ? currentNodePos - 1 : nodeIndices.length - 1
          return nodeIndices[prevPos] ?? 0
        })
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const item = items[activeIndex]
        if (item?.kind === 'node') {
          handleSelect(item.definition)
        }
      }
    },
    [items, activeIndex, nodeIndices, handleSelect],
  )

  // Helper to find the actual index in nodeIndices for keyboard nav
  function getNodeItemIndex(idx: number): number {
    return idx
  }

  // Scroll active item into view
  useEffect(() => {
    const activeEl = listRef.current?.querySelector('[data-active="true"]')
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' })
    }
  }, [activeIndex])

  // Clamp position so menu doesn't overflow viewport
  const menuWidth = 280
  const menuMaxHeight = 380
  const clampedX = Math.min(position.x, window.innerWidth - menuWidth - 16)
  const clampedY = Math.min(position.y, window.innerHeight - menuMaxHeight - 16)

  return (
    <AnimatePresence>
      <motion.div
        ref={containerRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: durations.fast, ease: easings.easeOut }}
        className="fixed z-50"
        style={{
          left: clampedX,
          top: clampedY,
          width: menuWidth,
        }}
      >
        <div
          className="rounded-panel overflow-hidden flex flex-col"
          style={{
            background: 'var(--fr-over)',
            border: '1px solid color-mix(in srgb, var(--fr-text) 10%, transparent)',
            boxShadow:
              '0 8px 32px rgba(0,0,0,0.45), 0 2px 8px rgba(0,0,0,0.3), 0 0 0 1px rgba(255,255,255,0.04) inset',
            maxHeight: menuMaxHeight,
          }}
        >
          {/* Search input */}
          <div className="px-3 pt-3 pb-2 shrink-0">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-3" />
              <input
                ref={inputRef}
                type="text"
                placeholder="Find a step"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                className={cn(
                  'w-full h-8 pl-8 pr-3 rounded-small',
                  'bg-frost border border-edge',
                  'text-small text-text',
                  'placeholder:text-text-3',
                  'focus:border-accent',
                  'transition-colors duration-150',
                )}
              />
            </div>
          </div>

          {/* Results list */}
          <div ref={listRef} className="overflow-y-auto px-1.5 pb-2" style={{ maxHeight: menuMaxHeight - 56 }}>
            {items.length === 0 && searchQuery.trim() && (
              <div className="px-2.5 py-6 text-center">
                <p className="text-small text-text-3">No nodes found</p>
              </div>
            )}

            {items.map((item, i) => {
              if (item.kind === 'header') {
                return (
                  <div
                    key={`header-${item.label}`}
                    className="flex items-center gap-2 px-2.5 py-1.5 mt-1 first:mt-0"
                  >
                    {item.category && (
                      <div
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: getCategoryColor(item.category).color }}
                      />
                    )}
                    <span className="text-small font-semibold text-text-3">
                      {item.label}
                    </span>
                  </div>
                )
              }

              const isActive = i === activeIndex
              const catColor = getCategoryColor(item.definition.category)
              const Icon = getLucideIcon(item.definition.icon)

              return (
                <div
                  key={`node-${item.definition.type}-${i}`}
                  data-active={isActive}
                  onClick={() => handleSelect(item.definition)}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={cn(
                    'flex items-center gap-2.5 px-2.5 py-1.5 rounded-small cursor-pointer',
                    'transition-colors duration-75',
                    isActive
                      ? 'bg-hover'
                      : 'hover:bg-hover',
                  )}
                >
                  <div
                    className="w-6 h-6 rounded-small flex items-center justify-center shrink-0"
                  >
                    {Icon && <Icon className="w-3 h-3" style={{ color: catColor.color }} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-small font-medium text-text truncate">
                      {item.definition.label}
                    </p>
                    <p className="text-small text-text-3 truncate leading-relaxed">
                      {item.definition.description}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Footer hint */}
          <div
            className="px-3 py-1.5 shrink-0 flex items-center gap-3 border-t"
            style={{ borderColor: 'color-mix(in srgb, var(--fr-text) 6%, transparent)' }}
          >
            <span className="text-small text-text-3">
              <kbd className="px-1 py-0.5 rounded-check bg-hover text-small font-mono">
                ↑↓
              </kbd>{' '}
              navigate
            </span>
            <span className="text-small text-text-3">
              <kbd className="px-1 py-0.5 rounded-check bg-hover text-small font-mono">
                ↵
              </kbd>{' '}
              select
            </span>
            <span className="text-small text-text-3">
              <kbd className="px-1 py-0.5 rounded-check bg-hover text-small font-mono">
                esc
              </kbd>{' '}
              close
            </span>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
