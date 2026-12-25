// ---------------------------------------------------------------------------
// FrostDeck  -  NodePalette  (left drawer for adding nodes)
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback, useEffect, useRef, type KeyboardEvent } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, ChevronDown, ChevronRight, GripVertical, Star } from 'lucide-react'
import * as icons from 'lucide-react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { cn } from '@/lib/utils'
import { transitions, durations, easings } from '@/design-system/animations'
import { getCategoryColor, categoryNames, type CategoryName } from '@/design-system/colors'
import { nodeDefinitions, type NodeDefinition } from '@/constants/node-definitions'
import { ScrollArea } from '@/components/ui'
import { useWorkflowStore } from '@/stores/workflowStore'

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

// ---------------------------------------------------------------------------
// Favorites (localStorage-backed)
// ---------------------------------------------------------------------------

const FAVORITES_KEY = 'frostdeck:palette:favorites'

function getFavoriteTypes(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed as string[]
  } catch {
    // ignore
  }
  return []
}

function saveFavoriteTypes(types: string[]): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(types))
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Category labels
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// System subcategory grouping (display-only split, category stays 'system')
// ---------------------------------------------------------------------------

type SystemSubcategory = 'Process' | 'System' | 'Window' | 'Screen'

const systemSubcategoryMap: Record<string, SystemSubcategory> = {
  // Process control
  'open-program': 'Process',
  'run-script': 'Process',
  'run-cli': 'Process',
  'docker-exec': 'Process',
  'git-command': 'Process',
  'list-processes': 'Process',
  'kill-process': 'Process',
  'start-service': 'Process',
  'run-macro': 'Process',
  // System / timing
  'system-info': 'System',
  'open-url': 'System',
  'clipboard-copy': 'System',
  'clipboard-paste': 'System',
  'pixel-color': 'System',
  // Window management
  'find-window': 'Window',
  'focus-window': 'Window',
  'move-window': 'Window',
  'close-window': 'Window',
  'wait-for-window': 'Window',
  // Screen operations
  'screenshot': 'Screen',
  'find-image': 'Screen',
  'ocr-read': 'Screen',
}

const systemSubcategoryOrder: SystemSubcategory[] = ['Process', 'System', 'Window', 'Screen']

// ---------------------------------------------------------------------------
// Group definitions by category
// ---------------------------------------------------------------------------

const definitionsByCategory = new Map<CategoryName, NodeDefinition[]>()
for (const cat of categoryNames) {
  definitionsByCategory.set(
    cat,
    nodeDefinitions.filter((d) => d.category === cat)
  )
}

// ---------------------------------------------------------------------------
// Recently-used tracking (localStorage-backed)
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

function saveRecentNodeTypes(types: string[]): void {
  try {
    localStorage.setItem(RECENT_NODES_KEY, JSON.stringify(types.slice(0, MAX_RECENT)))
  } catch {
    // ignore
  }
}

/** Call this when a node is added to the canvas to track it as recently used. */
export function addRecentNode(nodeType: string): void {
  const current = getRecentNodeTypes()
  const updated = [nodeType, ...current.filter((t) => t !== nodeType)].slice(0, MAX_RECENT)
  saveRecentNodeTypes(updated)
}

function useRecentNodes(): NodeDefinition[] {
  const types = getRecentNodeTypes()
  return types
    .map((t) => nodeDefinitions.find((d) => d.type === t))
    .filter((d): d is NodeDefinition => d !== undefined)
}

// ---------------------------------------------------------------------------
// Palette Item
// ---------------------------------------------------------------------------

interface PaletteItemProps {
  definition: NodeDefinition
  isFavorite: boolean
  onToggleFavorite: (type: string) => void
}

function PaletteItem({ definition, isFavorite, onToggleFavorite }: PaletteItemProps) {
  const catColor = getCategoryColor(definition.category)
  const Icon = getLucideIcon(definition.icon)
  const addNode = useWorkflowStore((s) => s.addNode)

  const handleDragStart = useCallback(
    (event: React.DragEvent) => {
      event.dataTransfer.setData('application/frostdeck-node-type', definition.type)
      event.dataTransfer.effectAllowed = 'move'
    },
    [definition.type]
  )

  const handleAddToCanvas = useCallback(() => {
    addNode({
      type: definition.type,
      category: definition.category,
      label: definition.label,
      description: definition.description ?? '',
    })
    addRecentNode(definition.type)
  }, [addNode, definition])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        handleAddToCanvas()
      }
    },
    [handleAddToCanvas]
  )

  const categoryLabel = categoryLabels[definition.category as CategoryName] ?? definition.category

  return (
    <div
      role="listitem"
      draggable
      tabIndex={0}
      onDragStart={handleDragStart}
      onClick={handleAddToCanvas}
      onKeyDown={handleKeyDown}
      aria-label={`${definition.label} node, ${categoryLabel}`}
      className={cn(
        'flex items-center gap-2.5 px-2.5 py-2 rounded-small cursor-grab active:cursor-grabbing',
        'hover:bg-hover transition-colors duration-100',
        'group'
      )}
    >
      <div
        className="w-7 h-7 rounded-small flex items-center justify-center shrink-0"
      >
        {Icon && <Icon className="w-3.5 h-3.5" style={{ color: catColor.color }} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-small font-medium text-text truncate">
          {definition.label}
        </p>
        <p className="text-small text-text-3 truncate leading-relaxed">
          {definition.description}
        </p>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onToggleFavorite(definition.type)
        }}
        className={cn(
          'shrink-0 w-5 h-5 flex items-center justify-center rounded-check transition-all duration-100',
          'opacity-0 group-hover:opacity-100',
          isFavorite && 'opacity-100',
          isFavorite
            ? 'text-warn hover:text-warn'
            : 'text-text-3 hover:text-warn'
        )}
        title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
      >
        <Star
          className="w-3 h-3"
          fill={isFavorite ? 'currentColor' : 'none'}
          strokeWidth={isFavorite ? 0 : 1.5}
        />
      </button>
      <GripVertical className="w-3 h-3 text-text-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Category Section (generic collapsible)
// ---------------------------------------------------------------------------

interface CategorySectionProps {
  label: string
  count: number
  defaultOpen?: boolean
  children: React.ReactNode
  indent?: boolean
}

function CategorySection({ label, count, defaultOpen = false, children, indent = false }: CategorySectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen)

  return (
    <div>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'flex items-center gap-2 w-full rounded-small',
          'hover:bg-hover transition-colors duration-100',
          'text-left',
          indent ? 'px-3 py-1' : 'px-2.5 py-1.5'
        )}
      >
        {isOpen ? (
          <ChevronDown className="w-3 h-3 text-text-3" />
        ) : (
          <ChevronRight className="w-3 h-3 text-text-3" />
        )}
        <span className={cn(
          'font-semibold text-text-2 flex-1',
          indent ? 'text-small' : 'text-small'
        )}>
          {label}
        </span>
        <span className="text-small text-text-3">
          {count}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: durations.fast, ease: easings.easeOut }}
            className="overflow-hidden"
          >
            <div className={cn('pb-1', indent ? 'pl-4' : 'pl-2')}>
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------------------
// System Category — split into subcategories
// ---------------------------------------------------------------------------

interface SystemCategorySectionProps {
  definitions: NodeDefinition[]
  favoriteTypes: string[]
  onToggleFavorite: (type: string) => void
}

function SystemCategorySection({ definitions, favoriteTypes, onToggleFavorite }: SystemCategorySectionProps) {

  // Group into subcategories
  const groups = useMemo(() => {
    const map = new Map<SystemSubcategory, NodeDefinition[]>()
    for (const sub of systemSubcategoryOrder) {
      map.set(sub, [])
    }
    const fallback: NodeDefinition[] = []
    for (const def of definitions) {
      const sub = systemSubcategoryMap[def.type]
      if (sub) {
        map.get(sub)!.push(def)
      } else {
        fallback.push(def)
      }
    }
    return { map, fallback }
  }, [definitions])

  return (
    <CategorySection
      label={categoryLabels['system']}
      count={definitions.length}
      defaultOpen={false}
    >
      {systemSubcategoryOrder.map((sub) => {
        const defs = groups.map.get(sub)
        if (!defs || defs.length === 0) return null
        return (
          <CategorySection
            key={sub}
            label={sub}
            count={defs.length}
            defaultOpen={false}
            indent
          >
            {defs.map((def) => (
              <PaletteItem
                key={def.type}
                definition={def}
                isFavorite={favoriteTypes.includes(def.type)}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </CategorySection>
        )
      })}
      {/* Ungrouped fallback items */}
      {groups.fallback.map((def) => (
        <PaletteItem
          key={def.type}
          definition={def}
          isFavorite={favoriteTypes.includes(def.type)}
          onToggleFavorite={onToggleFavorite}
        />
      ))}
    </CategorySection>
  )
}

// ---------------------------------------------------------------------------
// NodePalette
// ---------------------------------------------------------------------------

export function NodePalette() {
  const isPaletteOpen = useWorkflowStore((s) => s.isPaletteOpen)
  const [searchQuery, setSearchQuery] = useState('')
  // Debounced shadow of `searchQuery` — fuzzy-scoring runs against this so
  // typing feels instant but CPU-heavy scoring (100+ nodes × regex) only
  // fires 120ms after the user pauses.
  const [debouncedSearch, setDebouncedSearch] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 120)
    return () => clearTimeout(t)
  }, [searchQuery])

  const [favoriteTypes, setFavoriteTypes] = useState<string[]>(() => getFavoriteTypes())

  const recentNodes = useRecentNodes()

  // Ref for the virtual scroll container (search results list)
  const searchScrollRef = useRef<HTMLDivElement>(null)

  // Fuzzy search results
  const searchResults = useMemo(() => {
    const q = debouncedSearch.trim()
    if (!q) return null
    const scored = nodeDefinitions
      .map((def) => ({ def, score: scoreNode(q, def) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
    return scored.map((x) => x.def)
  }, [debouncedSearch])

  // Virtualizer for the flat search results list
  const searchVirtualizer = useVirtualizer({
    count: searchResults?.length ?? 0,
    getScrollElement: () => searchScrollRef.current,
    estimateSize: () => 40,
    overscan: 5,
  })

  const handleToggleFavorite = useCallback((type: string) => {
    setFavoriteTypes((prev) => {
      const next = prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
      saveFavoriteTypes(next)
      return next
    })
  }, [])

  const favoriteDefinitions = useMemo(
    () => favoriteTypes
      .map((t) => nodeDefinitions.find((d) => d.type === t))
      .filter((d): d is NodeDefinition => d !== undefined),
    [favoriteTypes]
  )

  if (!isPaletteOpen) return null

  return (
    <motion.div
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 260, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={transitions.fast}
      className={cn(
        'h-full flex flex-col shrink-0 overflow-hidden',
        'bg-frost',
        'border-r border-line'
      )}
    >
      {/* Header */}
      <div className="px-3 pt-3 pb-2 shrink-0">
        <p className="text-small font-semibold text-text-2 mb-2">
          Steps
        </p>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-3" />
          <input
            type="text"
            placeholder="Find a step"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Find a step"
            autoFocus
            className={cn(
              'w-full h-8 pl-8 pr-3 rounded-small',
              'bg-frost border border-edge',
              'text-small text-text',
              'placeholder:text-text-3',
              'focus:border-accent',
              'transition-colors duration-150'
            )}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-3 hover:text-text transition-colors"
            >
              <icons.X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable content */}
      {searchResults ? (
        // Search results — virtualized flat list
        searchResults.length > 0 ? (
          <>
            <p className="px-4 py-1.5 text-small text-text-3 font-medium shrink-0">
              {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
            </p>
            <div
              ref={searchScrollRef}
              role="list"
              aria-label="Search results"
              style={{ flex: 1, overflowY: 'auto' }}
            >
              <div
                style={{
                  height: searchVirtualizer.getTotalSize(),
                  position: 'relative',
                }}
              >
                {searchVirtualizer.getVirtualItems().map((virtualItem) => {
                  const def = searchResults[virtualItem.index]
                  return (
                    <div
                      key={virtualItem.key}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(${virtualItem.start}px)`,
                      }}
                    >
                      <PaletteItem
                        definition={def}
                        isFavorite={favoriteTypes.includes(def.type)}
                        onToggleFavorite={handleToggleFavorite}
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center px-2.5 py-8 text-center">
            <p className="text-small text-text-3">
              No nodes found
            </p>
          </div>
        )
      ) : (
        // Category tree — uses ScrollArea (non-virtualized, tree is not a flat list)
        <ScrollArea className="flex-1">
          <div role="list" aria-label="Available nodes" className="px-1.5 pb-3 space-y-0.5">
            {/* Favorites — shown at the top when any exist */}
            {favoriteDefinitions.length > 0 && (
              <>
                <div className="mb-1">
                  <div className="flex items-center gap-2 px-2.5 py-1.5">
                    <Star
                      className="w-3 h-3 text-warn"
                      fill="currentColor"
                      strokeWidth={0}
                    />
                    <p className="text-small font-semibold text-warn">
                      Favorites
                    </p>
                  </div>
                  {favoriteDefinitions.map((def) => (
                    <PaletteItem
                      key={`fav-${def.type}`}
                      definition={def}
                      isFavorite
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </div>
                <div className="h-px bg-line mx-2.5 my-1" />
              </>
            )}

            {/* Recently used */}
            {recentNodes.length > 0 && (
              <>
                <div className="mb-1">
                  <p className="px-2.5 py-1.5 text-small font-semibold text-text-3">
                    Recently used
                  </p>
                  {recentNodes.map((def) => (
                    <PaletteItem
                      key={`recent-${def.type}`}
                      definition={def}
                      isFavorite={favoriteTypes.includes(def.type)}
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </div>
                <div className="h-px bg-line mx-2.5 my-1" />
              </>
            )}

            {/* Categories */}
            {categoryNames.map((cat) => {
              if (cat === 'annotation') return null // internal-only category

              const defs = definitionsByCategory.get(cat)
              if (!defs || defs.length === 0) return null

              if (cat === 'system') {
                return (
                  <SystemCategorySection
                    key={cat}
                    definitions={defs}
                    favoriteTypes={favoriteTypes}
                    onToggleFavorite={handleToggleFavorite}
                  />
                )
              }

              return (
                <CategorySection
                  key={cat}
                  label={categoryLabels[cat]}
                  count={defs.length}
                  defaultOpen={cat === 'trigger'}
                >
                  {defs.map((def) => (
                    <PaletteItem
                      key={def.type}
                      definition={def}
                      isFavorite={favoriteTypes.includes(def.type)}
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </CategorySection>
              )
            })}
          </div>
        </ScrollArea>
      )}
    </motion.div>
  )
}
