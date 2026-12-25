// ---------------------------------------------------------------------------
// FrostDeck  -  Keyboard Shortcuts Overlay
// Full-screen overlay listing all keyboard shortcuts, grouped by category.
// Triggered by pressing the `?` key.
// ---------------------------------------------------------------------------

import { useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog'
import { Kbd } from '@/components/ui/Kbd'

// ---------------------------------------------------------------------------
// Shortcut data
// ---------------------------------------------------------------------------

interface Shortcut {
  keys: string[]
  label: string
}

interface ShortcutGroup {
  title: string
  shortcuts: Shortcut[]
}

const shortcutGroups: ShortcutGroup[] = [
  {
    title: 'Workflow',
    shortcuts: [
      { keys: ['Space'], label: 'Run / Pause / Resume workflow' },
      { keys: ['Ctrl', 'Enter'], label: 'Run workflow' },
      { keys: ['Escape'], label: 'Stop workflow' },
    ],
  },
  {
    title: 'Canvas',
    shortcuts: [
      { keys: ['N'], label: 'Open the list of steps' },
      { keys: ['Delete'], label: 'Delete selected step' },
      { keys: ['Ctrl', 'C'], label: 'Copy selected steps' },
      { keys: ['Ctrl', 'V'], label: 'Paste copied steps' },
      { keys: ['Ctrl', 'D'], label: 'Duplicate selected steps' },
      { keys: ['Ctrl', 'Z'], label: 'Undo' },
      { keys: ['Ctrl', 'Shift', 'Z'], label: 'Redo' },
      { keys: ['Ctrl', 'A'], label: 'Select all steps' },
      { keys: ['F'], label: 'Fit canvas to view' },
    ],
  },
  {
    title: 'Debugging',
    shortcuts: [
      { keys: ['F5'], label: 'Test run selected step' },
      { keys: ['F9'], label: 'Stop at this step, or not' },
      { keys: ['F10'], label: 'Step over (when paused)' },
    ],
  },
  {
    title: 'Navigation',
    shortcuts: [
      { keys: ['Ctrl', 'K'], label: 'Command palette' },
      { keys: ['?'], label: 'Show this help' },
    ],
  },
]

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function KeyboardShortcutsOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  // `?` opens this list, so it closes it as well. Escape is handled by the dialog.
  useEffect(() => {
    if (!open) return

    function handleKey(e: KeyboardEvent) {
      if (e.key !== '?' && e.key !== '/') return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      e.preventDefault()
      onClose()
    }

    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-w-2xl flex-col">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <div className="grid min-h-0 grid-cols-2 gap-x-8 gap-y-5 overflow-y-auto pl-2.5 pr-1">
          {shortcutGroups.map((group) => (
            <section key={group.title}>
              <h3 className="mb-1 text-small font-normal text-text-3">{group.title}</h3>
              <ul className="flex flex-col">
                {group.shortcuts.map((shortcut) => (
                  <li key={shortcut.label} className="flex min-h-8 items-center justify-between gap-3">
                    <span className="text-note">{shortcut.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {shortcut.keys.map((key) => (
                        <Kbd key={key}>{key}</Kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default KeyboardShortcutsOverlay
