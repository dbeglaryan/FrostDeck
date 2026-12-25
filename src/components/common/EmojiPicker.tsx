// ---------------------------------------------------------------------------
// FrostDeck  -  Emoji Picker
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  ScrollArea,
} from '@/components/ui'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Emoji data organised by category
// ---------------------------------------------------------------------------

const EMOJI_CATEGORIES: { name: string; emojis: string[] }[] = [
  {
    name: 'Smileys',
    emojis: [
      '\u{1F600}', '\u{1F603}', '\u{1F604}', '\u{1F601}', '\u{1F606}', '\u{1F605}', '\u{1F602}', '\u{1F923}',
      '\u{1F60A}', '\u{1F607}', '\u{1F642}', '\u{1F643}', '\u{1F609}', '\u{1F60C}', '\u{1F60D}', '\u{1F970}',
      '\u{1F618}', '\u{1F617}', '\u{1F619}', '\u{1F61A}', '\u{1F60B}', '\u{1F61B}', '\u{1F61C}', '\u{1F92A}',
      '\u{1F61D}', '\u{1F911}', '\u{1F917}', '\u{1F92D}', '\u{1F92B}', '\u{1F914}', '\u{1F910}', '\u{1F928}',
    ],
  },
  {
    name: 'People',
    emojis: [
      '\u{1F44D}', '\u{1F44E}', '\u{1F44A}', '\u270A', '\u{1F91B}', '\u{1F91C}', '\u{1F44F}', '\u{1F64C}',
      '\u{1F450}', '\u{1F932}', '\u{1F91D}', '\u{1F64F}', '\u270D\uFE0F', '\u{1F485}', '\u{1F933}', '\u{1F4AA}',
      '\u{1F9B5}', '\u{1F9B6}', '\u{1F442}', '\u{1F443}', '\u{1F9E0}', '\u{1F9B7}', '\u{1F9B4}', '\u{1F440}',
      '\u{1F441}\uFE0F', '\u{1F445}', '\u{1F444}', '\u{1F476}', '\u{1F9D2}', '\u{1F466}', '\u{1F467}', '\u{1F9D1}',
    ],
  },
  {
    name: 'Animals',
    emojis: [
      '\u{1F436}', '\u{1F431}', '\u{1F42D}', '\u{1F439}', '\u{1F430}', '\u{1F98A}', '\u{1F43B}', '\u{1F43C}',
      '\u{1F428}', '\u{1F42F}', '\u{1F981}', '\u{1F42E}', '\u{1F437}', '\u{1F438}', '\u{1F435}', '\u{1F412}',
      '\u{1F414}', '\u{1F427}', '\u{1F426}', '\u{1F985}', '\u{1F987}', '\u{1F43A}', '\u{1F417}', '\u{1F434}',
      '\u{1F984}', '\u{1F41D}', '\u{1F41B}', '\u{1F98B}', '\u{1F40C}', '\u{1F41A}', '\u{1F41E}', '\u{1F422}',
    ],
  },
  {
    name: 'Food',
    emojis: [
      '\u{1F34E}', '\u{1F34F}', '\u{1F350}', '\u{1F34A}', '\u{1F34B}', '\u{1F34C}', '\u{1F349}', '\u{1F347}',
      '\u{1F353}', '\u{1F348}', '\u{1F352}', '\u{1F351}', '\u{1F34D}', '\u{1F965}', '\u{1F951}', '\u{1F346}',
      '\u{1F955}', '\u{1F33D}', '\u{1F336}\uFE0F', '\u{1F952}', '\u{1F96C}', '\u{1F966}', '\u{1F344}', '\u{1F95C}',
      '\u{1F35E}', '\u{1F950}', '\u{1F956}', '\u{1F968}', '\u{1F96F}', '\u{1F9C0}', '\u{1F354}', '\u{1F355}',
    ],
  },
  {
    name: 'Activities',
    emojis: [
      '\u26BD', '\u{1F3C0}', '\u{1F3C8}', '\u26BE', '\u{1F94E}', '\u{1F3BE}', '\u{1F3D0}', '\u{1F3C9}',
      '\u{1F94F}', '\u{1F3B1}', '\u{1F3D3}', '\u{1F3F8}', '\u{1F3D2}', '\u{1F3D1}', '\u{1F3CF}', '\u{1F945}',
      '\u26F3', '\u{1F3A3}', '\u{1F93A}', '\u{1F3C7}', '\u26F7\uFE0F', '\u{1F3C2}', '\u{1F3CB}\uFE0F', '\u{1F93C}',
      '\u{1F938}', '\u{1F93D}', '\u{1F93E}', '\u{1F3AE}', '\u{1F3AF}', '\u{1F3B3}', '\u{1F3B2}', '\u{1F9E9}',
    ],
  },
  {
    name: 'Objects',
    emojis: [
      '\u{1F4BB}', '\u{1F5A5}\uFE0F', '\u{1F4F1}', '\u{1F4F7}', '\u{1F4F9}', '\u{1F3A5}', '\u{1F4FA}', '\u{1F4FB}',
      '\u{1F50A}', '\u{1F3B5}', '\u{1F3B6}', '\u{1F399}\uFE0F', '\u{1F39A}\uFE0F', '\u{1F39B}\uFE0F', '\u23F0', '\u{1F4E7}',
      '\u{1F4E6}', '\u{1F4C1}', '\u{1F4C2}', '\u{1F4CB}', '\u{1F4CC}', '\u{1F4CE}', '\u{1F4DC}', '\u{1F4DD}',
      '\u{1F4D6}', '\u{1F4DA}', '\u{1F516}', '\u{1F517}', '\u{1F50D}', '\u{1F512}', '\u{1F513}', '\u{1F527}',
    ],
  },
  {
    name: 'Symbols',
    emojis: [
      '\u2764\uFE0F', '\u{1F9E1}', '\u{1F49B}', '\u{1F49A}', '\u{1F499}', '\u{1F49C}', '\u{1F5A4}', '\u{1F90D}',
      '\u{1F90E}', '\u{1F49D}', '\u{1F49E}', '\u{1F493}', '\u{1F497}', '\u{1F496}', '\u{1F498}', '\u{1F49F}',
      '\u2728', '\u{1F31F}', '\u{1F4A5}', '\u{1F525}', '\u26A1', '\u{1F308}', '\u2600\uFE0F', '\u{1F319}',
      '\u2B50', '\u{1F680}', '\u2705', '\u274C', '\u2757', '\u2753', '\u{1F4AF}', '\u267B\uFE0F',
    ],
  },
]

// All emojis flattened for search (with category tag)
const ALL_EMOJIS = EMOJI_CATEGORIES.flatMap((cat) =>
  cat.emojis.map((e) => ({ emoji: e, category: cat.name })),
)

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface EmojiPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentEmoji?: string
  onSelect: (emoji: string) => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function EmojiPicker({ open, onOpenChange, currentEmoji, onSelect }: EmojiPickerProps) {
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  const filtered = useMemo(() => {
    if (!search.trim()) return null // show categories view
    const q = search.toLowerCase()
    // Simple filter: search by category name (a rough heuristic)
    return ALL_EMOJIS.filter((e) => e.category.toLowerCase().includes(q))
  }, [search])

  const handleSelect = useCallback(
    (emoji: string) => {
      onSelect(emoji)
      onOpenChange(false)
    },
    [onSelect, onOpenChange],
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Pick an emoji</DialogTitle>
          <DialogDescription>Select an emoji for your tile icon.</DialogDescription>
        </DialogHeader>

        <Input
          placeholder="Search by category..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="mb-2"
        />

        {/* Category tabs */}
        {!filtered && (
          <div className="flex flex-wrap gap-1 mb-2">
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.name}
                type="button"
                onClick={() => setActiveCategory(activeCategory === cat.name ? null : cat.name)}
                className={cn(
                  'px-2 py-0.5 rounded-full text-small transition-colors',
                  activeCategory === cat.name
                    ? 'bg-clear text-text ring-1 ring-control'
                    : 'bg-frost text-text-2 hover:bg-hover',
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        <ScrollArea className="h-64">
          {filtered ? (
            // Search results
            <div className="grid grid-cols-8 gap-1">
              {filtered.map((e, i) => (
                <button
                  key={`${e.emoji}-${i}`}
                  type="button"
                  onClick={() => handleSelect(e.emoji)}
                  className={cn(
                    'flex items-center justify-center h-9 w-9 rounded-small text-large hover:bg-hover transition-colors',
                    currentEmoji === e.emoji && 'bg-clear ring-1 ring-control',
                  )}
                >
                  {e.emoji}
                </button>
              ))}
              {filtered.length === 0 && (
                <p className="col-span-8 text-center text-note text-text-3 py-8">
                  No emojis found
                </p>
              )}
            </div>
          ) : (
            // Categories view
            <div className="flex flex-col gap-3">
              {EMOJI_CATEGORIES.filter(
                (cat) => !activeCategory || cat.name === activeCategory,
              ).map((cat) => (
                <div key={cat.name}>
                  <p className="text-small font-semibold text-text-3 mb-1">
                    {cat.name}
                  </p>
                  <div className="grid grid-cols-8 gap-1">
                    {cat.emojis.map((emoji, i) => (
                      <button
                        key={`${emoji}-${i}`}
                        type="button"
                        onClick={() => handleSelect(emoji)}
                        className={cn(
                          'flex items-center justify-center h-9 w-9 rounded-small text-large hover:bg-hover transition-colors',
                          currentEmoji === emoji && 'bg-clear ring-1 ring-control',
                        )}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
